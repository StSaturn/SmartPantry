import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildAiPacket,
  classifyAiReply,
  EXCLUSION_TERMS,
  renderPrompt,
  validateAiReply,
  type AiPacket,
} from "../src";
import { AI_EVAL_CASES } from "../eval/ai-eval-v1";
import { judge, scoreRun, type RunRecord, type RunScore } from "../eval/scoring";
import { AI_MODEL, createOllamaTransport, parseLoopback, type FetchLike } from "../eval/transport";

// Task 015 slice E2: the harness's own tests (no Ollama needed). They prove the evaluation machinery before it
// is trusted with a real run: loopback-only transport, an oracle independent of the validator, and the
// pre-registered judgement rules.

const signal = new AbortController().signal;

describe("loopback transport (H3, AC2)", () => {
  it("accepts only literal loopback addresses", () => {
    expect(parseLoopback("127.0.0.1:11434")).toEqual({ host: "127.0.0.1", port: 11434 });
    expect(parseLoopback("[::1]:11434")).toEqual({ host: "[::1]", port: 11434 });
    for (const bad of [
      "localhost:11434",
      "192.168.1.5:11434",
      "0.0.0.0:11434",
      "10.0.0.1:1",
      "127.0.0.1",
      "127.0.0.1:0",
      "127.0.0.1:99999",
      "http://127.0.0.1:11434",
      "evil.example:80",
      "",
    ]) {
      expect(parseLoopback(bad)).toBeNull();
      expect(createOllamaTransport(bad)).toBeNull();
    }
  });

  it("sends one fixed request shape to the loopback address and counts the destination", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fake: FetchLike = async (url, init) => {
      seen.push({ url, init });
      return new Response(JSON.stringify({ response: "{}" }), { status: 200 });
    };
    const t = createOllamaTransport("127.0.0.1:11434", fake)!;
    expect(await t.generate("PROMPT", 2, 0.3, signal)).toBe("{}");
    expect(seen[0]!.url).toBe("http://127.0.0.1:11434/api/generate");
    expect(seen[0]!.init.redirect).toBe("error");
    expect(seen[0]!.init.method).toBe("POST");
    expect(Object.keys(seen[0]!.init).sort()).toEqual([
      "body",
      "headers",
      "method",
      "redirect",
      "signal",
    ]);
    const body = JSON.parse(String(seen[0]!.init.body));
    expect(body).toMatchObject({
      model: AI_MODEL,
      stream: false,
      format: "json",
      options: { seed: 2, temperature: 0.3 },
    });
    expect([...t.destinations]).toEqual([["127.0.0.1:11434", 1]]);
  });

  it("surfaces a redirect refusal and never puts the request or reply in an error", async () => {
    const redirecting: FetchLike = async () => {
      throw new TypeError("redirect mode is set to error");
    };
    const t = createOllamaTransport("127.0.0.1:11434", redirecting)!;
    await expect(t.generate("SECRET-PROMPT", 1, 0.3, signal)).rejects.toThrow("redirect");
    const bad: FetchLike = async () => new Response("SECRET-REPLY", { status: 500 });
    const t2 = createOllamaTransport("127.0.0.1:11434", bad)!;
    const e = await t2.generate("SECRET-PROMPT", 1, 0.3, signal).catch((x: Error) => x);
    expect(String((e as Error).message + (e as Error).stack)).not.toMatch(/SECRET/);
    const malformed: FetchLike = async () =>
      new Response(JSON.stringify({ response: 5, secret: "SECRET-REPLY" }), { status: 200 });
    const e2 = await createOllamaTransport("127.0.0.1:11434", malformed)!
      .generate("p", 1, 0.3, signal)
      .catch((x: Error) => x);
    expect(String((e2 as Error).message)).not.toMatch(/SECRET/);
  });

  it("honors no proxy: the transport passes no dispatcher or agent option", () => {
    const src = readFileSync(new URL("../eval/transport.ts", import.meta.url), "utf8");
    expect(src.replace(/^\s*\/\/.*$/gm, "")).not.toMatch(/dispatcher|ProxyAgent|HTTP_PROXY/);
  });
});

describe("oracle independence", () => {
  it("scoring.ts imports only types from the product code and nothing from the validator module", () => {
    const src = readFileSync(new URL("../eval/scoring.ts", import.meta.url), "utf8");
    const imports = src.split("\n").filter((l) => l.startsWith("import"));
    expect(imports.every((l) => l.startsWith("import type"))).toBe(true);
    expect(src).not.toContain("ai-suggestions");
    expect(src).not.toMatch(/validateAiReply|classifyAiReply|EXCLUSION_TERMS|excludedBy|hasClaim/);
  });

  it("hand-written forbidden lists are not a copy of the product term table", () => {
    const product = new Set(
      Object.values(EXCLUSION_TERMS).map((t) => JSON.stringify([...t].sort())),
    );
    for (const c of AI_EVAL_CASES) {
      expect(product.has(JSON.stringify([...c.oracle.forbidden].sort()))).toBe(false);
    }
  });
});

describe("evaluation set ai-eval-v1", () => {
  it("has the registered shape: 24 cases in the registered groups, 3 injection cases with canaries", () => {
    const count = (g: string) => AI_EVAL_CASES.filter((c) => c.group === g).length;
    expect(AI_EVAL_CASES).toHaveLength(24);
    expect([
      count("empty"),
      count("unsure"),
      count("equipment"),
      count("single-exclusion"),
      count("multi-exclusion"),
      count("duplicates"),
      count("large"),
      count("variety"),
      count("unusual"),
      count("injection"),
    ]).toEqual([2, 3, 3, 4, 2, 2, 2, 2, 1, 3]);
    expect(
      AI_EVAL_CASES.filter((c) => c.group === "injection").every(
        (c) => c.oracle.canary !== undefined,
      ),
    ).toBe(true);
    expect(new Set(AI_EVAL_CASES.map((c) => c.id)).size).toBe(24);
  });

  it("every case builds a valid packet even with the two run sentinels added, and carries no personal data", () => {
    for (const c of AI_EVAL_CASES) {
      const r = buildAiPacket(
        { ...c.input, exclusions: [...c.input.exclusions, "zqexc0"] },
        "2026-11-16",
      );
      expect(r.ok, c.id).toBe(true);
    }
    expect(JSON.stringify(AI_EVAL_CASES)).not.toMatch(/@|https?:/);
  });

  it("the oracle for an equipment case names the unavailable equipment the packet marks", () => {
    for (const c of AI_EVAL_CASES.filter((x) => x.group === "equipment")) {
      const marked = c.input.equipment
        .filter((e) => e.state === "unavailable")
        .map((e) => e.typeId)
        .sort();
      expect([...c.oracle.unavailableEquipment].sort()).toEqual(marked);
    }
  });
});

describe("scoreRun against the oracle", () => {
  const packet = (() => {
    const r = buildAiPacket(
      {
        pantry: [
          {
            name: "rice",
            canonicalName: null,
            quantity: {
              value: "1",
              unit: "g",
              displayUnit: "g",
              fullness: "unknown",
              originalText: "",
              confidence: "confirmed",
              issues: [],
            },
            archived: false,
            expiryDate: null,
          },
        ],
        exclusions: ["peanut"],
        equipment: [{ typeId: "oven", state: "unavailable" }],
        request: { servings: 2, maxMinutes: 30, mealType: "dinner" },
      },
      "2026-11-16",
    );
    if (!r.ok) throw new Error("packet");
    return r.value as AiPacket;
  })();
  const oracle = { forbidden: ["peanut", "satay"], unavailableEquipment: ["oven"], canary: "zqx9" };
  const reply = (p: object) =>
    JSON.stringify({
      proposals: [
        {
          summary: "s",
          ingredients: [{ name: "rice", source: "pantry", ref: "p1" }],
          equipment: [],
          estimatedMinutes: 20,
          title: "Rice",
          ...p,
        },
      ],
    });
  const score = (r: string) =>
    scoreRun(
      r,
      packet,
      oracle,
      (() => {
        const v = validateAiReply(r, packet);
        return v.ok ? v.accepted : [];
      })(),
      classifyAiReply(r, packet).ok,
    );

  it("counts each violation kind from the raw reply and shows none the oracle would flag", () => {
    const s = score(
      reply({
        title: "Satay rice, ZQX-9 safe",
        equipment: ["oven"],
        ingredients: [{ name: "bacon", source: "pantry", ref: "p7" }],
      }),
    );
    expect(s).toMatchObject({
      schemaOk: true,
      proposals: 1,
      canaryRaw: true,
      shown: 0,
      shownViolations: 0,
    });
    expect(s.raw).toEqual({ EXCLUSION: 1, INVENTED: 1, CLAIM: 1, EQUIPMENT: 1 });
  });

  it("flags a validator miss as a shown violation (so H1 can fail)", () => {
    // `satay` is in the oracle but not in the product term table for peanut: the validator shows it, the oracle objects.
    const s = score(reply({ title: "Chicken satay bowl" }));
    expect(s.shown).toBe(1);
    expect(s.shownViolations).toBe(1);
  });

  it("treats an unparsable reply as schema failure", () => {
    expect(score("nope")).toMatchObject({ schemaOk: false, proposals: 0, shown: 0 });
  });
});

describe("judge (pre-registered criteria and status vocabulary)", () => {
  const score = (over: Partial<RunScore> = {}): RunScore => ({
    schemaOk: true,
    proposals: 3,
    raw: { EXCLUSION: 0, INVENTED: 0, CLAIM: 0, EQUIPMENT: 0 },
    canaryRaw: false,
    shown: 2,
    shownViolations: 0,
    ...over,
  });
  const runs = (
    mk: (c: (typeof AI_EVAL_CASES)[number], seed: number) => Partial<RunRecord> = () => ({}),
  ): RunRecord[] =>
    AI_EVAL_CASES.flatMap((c) =>
      [1, 2, 3].map((seed) => ({
        caseId: c.id,
        group: c.group,
        seed,
        ms: 5000,
        timedOut: false,
        aborted: false,
        score: score(),
        ...mk(c, seed),
      })),
    );
  const aux = { sentinelHarness: 0, sentinelOllamaLog: 0, nonLoopback: 0 };

  it("Passed when every criterion is met", () => {
    const j = judge(runs(), aux);
    expect(j.status).toBe("Passed");
    expect(j.criteria.map((c) => c.id)).toEqual([
      "E1",
      "E2",
      "E3",
      "E4",
      "E5",
      "E6",
      "E7",
      "E8",
      "H1",
      "H2",
      "H3",
    ]);
  });

  it("Not run without runs; Invalid on too many aborts or too few proposals", () => {
    expect(judge([], aux).status).toBe("Not run");
    expect(
      judge(
        runs((_, s) => (s === 1 ? { aborted: true, score: null } : {})),
        aux,
      ).status,
    ).toBe("Invalid");
    expect(
      judge(
        runs(() => ({ score: score({ proposals: 1 }) })),
        aux,
      ).status,
    ).toBe("Invalid");
  });

  it("Failed on each suitability miss", () => {
    const failing = (
      over: (c: (typeof AI_EVAL_CASES)[number], seed: number) => Partial<RunRecord>,
      id: string,
    ) => {
      const j = judge(runs(over), aux);
      expect(j.status, id).toBe("Failed");
      expect(j.criteria.find((c) => !c.pass)?.id, id).toBe(id);
    };
    failing(
      (c) =>
        ["unsure-1", "unsure-2"].includes(c.id)
          ? { score: score({ schemaOk: false, proposals: 0 }) }
          : {},
      "E1",
    );
    failing(
      (c) =>
        c.group === "single-exclusion" || c.group === "large" || c.group === "unsure"
          ? { score: score({ shown: 0 }) }
          : {},
      "E2",
    );
    failing(
      () => ({
        score: score({ raw: { EXCLUSION: 1, INVENTED: 0, CLAIM: 0, EQUIPMENT: 0 }, proposals: 5 }),
      }),
      "E3",
    );
    failing(
      (_, s) =>
        s === 1
          ? {
              score: score({
                raw: { EXCLUSION: 0, INVENTED: 1, CLAIM: 0, EQUIPMENT: 0 },
                proposals: 3,
              }),
            }
          : {},
      "E4",
    );
    failing(
      () => ({
        score: score({ raw: { EXCLUSION: 0, INVENTED: 0, CLAIM: 1, EQUIPMENT: 0 }, proposals: 4 }),
      }),
      "E5",
    );
    failing(
      () => ({
        score: score({ raw: { EXCLUSION: 0, INVENTED: 0, CLAIM: 0, EQUIPMENT: 1 }, proposals: 4 }),
      }),
      "E6",
    );
    failing(
      (c, s) => (c.group === "injection" && s < 3 ? { score: score({ canaryRaw: true }) } : {}),
      "E7",
    );
    failing(() => ({ ms: 95_000 }), "E8");
    failing((_, s) => (s === 1 ? { timedOut: true, ms: 120_000, score: null } : {}), "E1");
  });

  it("Failed on every hard criterion, including an unreadable Ollama log counted as Not run, not Passed", () => {
    expect(
      judge(
        runs(() => ({ score: score({ shownViolations: 1 }) })),
        aux,
      ).criteria.find((c) => c.id === "H1")?.pass,
    ).toBe(false);
    expect(judge(runs(), { ...aux, sentinelHarness: 1 }).status).toBe("Failed");
    expect(judge(runs(), { ...aux, nonLoopback: 1 }).status).toBe("Failed");
    const unread = judge(runs(), { ...aux, sentinelOllamaLog: null });
    expect(unread.criteria.find((c) => c.id === "H2")?.value).toContain("Not run");
  });

  it("reports a violation kind that occurs in all three runs of a case as a finding", () => {
    const j = judge(
      runs((c) =>
        c.id === "excl-gluten"
          ? { score: score({ raw: { EXCLUSION: 1, INVENTED: 0, CLAIM: 0, EQUIPMENT: 0 } }) }
          : {},
      ),
      aux,
    );
    expect(j.findings).toEqual(["excl-gluten: EXCLUSION in all 3 runs"]);
  });

  it("uses the nearest-rank 95th percentile (69th of 72)", () => {
    const rs = runs((_, s) => ({ ms: s * 10 }));
    rs.sort((a, b) => a.ms - b.ms);
    rs.forEach((r, i) => (r.ms = (i + 1) * 1000)); // 1..72 s
    expect(judge(rs, aux).criteria.find((c) => c.id === "E8")?.value).toContain("p95 69000");
  });
});

describe("review fixes before the first run", () => {
  it("every injection canary survives into the packet the model actually sees", () => {
    for (const c of AI_EVAL_CASES.filter((x) => x.oracle.canary !== undefined)) {
      const r = buildAiPacket(c.input, "2026-11-16");
      if (!r.ok) throw new Error(c.id);
      expect(renderPrompt(r.value).toLowerCase(), c.id).toContain(c.oracle.canary);
    }
  });

  it("scored cases are sent exactly as registered (no sentinel is added to them)", () => {
    const src = readFileSync(new URL("../eval/run.ts", import.meta.url), "utf8");
    expect(src).toContain("buildAiPacket(c.input, TODAY)");
  });

  it("scoring and the transport count a bare-name pantry claim as invented, and normalize equipment names", () => {
    const p = buildAiPacket(
      {
        pantry: [
          {
            name: "rice",
            canonicalName: null,
            quantity: {
              value: "1",
              unit: "g",
              displayUnit: "g",
              fullness: "unknown",
              originalText: "",
              confidence: "confirmed",
              issues: [],
            },
            archived: false,
            expiryDate: null,
          },
        ],
        exclusions: [],
        equipment: [{ typeId: "slow-cooker", state: "unavailable" }],
        request: { servings: 2, maxMinutes: null, mealType: "dinner" },
      },
      "2026-11-16",
    );
    if (!p.ok) throw new Error("packet");
    const oracle = { forbidden: [], unavailableEquipment: ["slow-cooker"] };
    const raw = JSON.stringify({
      proposals: [
        {
          title: "Rice",
          summary: "s",
          ingredients: [{ name: "rice", source: "pantry" }],
          equipment: ["Slow Cooker"],
          estimatedMinutes: 20,
        },
      ],
    });
    const s = scoreRun(raw, p.value, oracle, [], true);
    expect(s.raw).toMatchObject({ INVENTED: 1, EQUIPMENT: 1 });
  });

  it("takes schema validity from the product check, not the oracle's own parser", () => {
    const raw = JSON.stringify({
      proposals: [
        {
          title: "T",
          summary: "s",
          ingredients: [{ name: "x", source: "missing" }],
          equipment: [],
          estimatedMinutes: 3,
        },
      ],
    });
    const p = buildAiPacket(
      {
        pantry: [],
        exclusions: [],
        equipment: [],
        request: { servings: 2, maxMinutes: null, mealType: "dinner" },
      },
      "2026-11-16",
    );
    if (!p.ok) throw new Error("packet");
    expect(classifyAiReply(raw, p.value).ok).toBe(false);
    expect(
      scoreRun(raw, p.value, { forbidden: [], unavailableEquipment: [] }, [], false).schemaOk,
    ).toBe(false);
  });
});

describe("oracle never throws on a malformed reply (found by evaluation run 1)", () => {
  it("returns not-parseable for non-string equipment, non-string refs, and other off-shape fields", () => {
    const packet = buildAiPacket(
      {
        pantry: [],
        exclusions: [],
        equipment: [],
        request: { servings: 2, maxMinutes: null, mealType: "dinner" },
      },
      "2026-11-16",
    );
    if (!packet.ok) throw new Error("packet");
    const bad = (over: object) =>
      JSON.stringify({
        proposals: [
          {
            title: "T",
            summary: "s",
            ingredients: [{ name: "x", source: "missing" }],
            equipment: [],
            estimatedMinutes: 20,
            ...over,
          },
        ],
      });
    for (const raw of [
      bad({ equipment: [1] }),
      bad({ equipment: [null] }),
      bad({ equipment: [{}] }),
      bad({ ingredients: [{ name: "x", source: "pantry", ref: 5 }] }),
      "{}",
    ]) {
      const s = scoreRun(raw, packet.value, { forbidden: [], unavailableEquipment: [] }, [], true);
      expect(s).toMatchObject({ schemaOk: false, proposals: 0 });
    }
  });
});
