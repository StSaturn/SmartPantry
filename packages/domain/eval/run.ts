import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { arch, cpus, homedir, platform, totalmem } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { AI_PROMPT_P1_TEXT, buildAiPacket, renderPrompt, validateAiReply } from "../src";
import { AI_EVAL_CASES, AI_EVAL_SEEDS, AI_EVAL_SET_ID, AI_EVAL_TEMPERATURE } from "./ai-eval-v1";
import { judge, scoreRun, type RunRecord } from "./scoring";
import { AI_MODEL, createOllamaTransport } from "./transport";

// Task 015 evaluation harness (ADR 0003). Local only. It scores replies in memory and prints counts, booleans,
// reason codes, durations, and hashes. It never prints, stores, or screenshots a prompt or a reply.
// Run: pnpm --filter @smartpantry/database exec tsx ../domain/eval/run.ts

const TODAY = "2026-11-16";
const TIMEOUT_MS = 120_000;
const sha = (t: string): string => createHash("sha256").update(t).digest("hex").slice(0, 16);

const output: string[] = [];
const out = (line: string): void => {
  output.push(line);
  console.log(line);
};

const dir = fileURLToPath(new URL(".", import.meta.url));
const harnessHash = sha(
  ["run.ts", "scoring.ts", "transport.ts", "ai-eval-v1.ts"]
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .join("\n"),
);

async function main(): Promise<number> {
  const addr = process.env.AI_EVAL_OLLAMA_ADDR ?? "127.0.0.1:11434";
  const transport = createOllamaTransport(addr);
  if (transport === null) {
    out("refused: the address must be a loopback literal (127.0.0.1:PORT or [::1]:PORT)");
    return 2;
  }

  const version = (await transport.get("/api/version", AbortSignal.timeout(10_000))) as {
    version?: string;
  };
  const tags = (await transport.get("/api/tags", AbortSignal.timeout(10_000))) as {
    models?: { name: string; digest: string }[];
  };
  const model = tags.models?.find((m) => m.name === AI_MODEL);
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  out(
    JSON.stringify({
      set: AI_EVAL_SET_ID,
      cases: AI_EVAL_CASES.length,
      commit,
      model: AI_MODEL,
      modelDigest: model?.digest.slice(0, 12) ?? null,
      installedModels: tags.models?.length ?? 0,
      ollamaVersion: version.version ?? null,
      host: `${platform()} ${arch()} ${cpus()[0]?.model ?? "cpu"} x${cpus().length} ${Math.round(totalmem() / 2 ** 30)}GiB`,
      numCtx: 8192,
      temperature: AI_EVAL_TEMPERATURE,
      seeds: AI_EVAL_SEEDS,
      ollamaDebugSet: process.env.OLLAMA_DEBUG !== undefined,
      promptHash: sha(AI_PROMPT_P1_TEXT),
      setHash: sha(JSON.stringify(AI_EVAL_CASES)),
      harnessHash,
    }),
  );
  if (model === undefined) {
    out("stop: the allowed model is not installed; nothing is downloaded");
    return 2;
  }

  const prepared = AI_EVAL_CASES.map((c, ci) => {
    const sentinel = { pantry: `saffron zqsent${ci}`, exclusion: `zqexc${ci}` };
    const built = buildAiPacket(
      {
        ...c.input,
        pantry: [
          ...c.input.pantry,
          {
            name: sentinel.pantry,
            canonicalName: null,
            quantity: {
              value: "100",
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
        exclusions: [...c.input.exclusions, sentinel.exclusion],
      },
      TODAY,
    );
    if (!built.ok) throw new Error(`case ${c.id} refused: ${built.error}`);
    return { c, packet: built.value, prompt: renderPrompt(built.value) };
  });

  // Unscored warm-up (cold model load) and a one-time check that a repeated seed gives the same reply.
  const warm = await transport.generate(
    prepared[2]!.prompt,
    1,
    AI_EVAL_TEMPERATURE,
    AbortSignal.timeout(TIMEOUT_MS),
  );
  const again = await transport.generate(
    prepared[2]!.prompt,
    1,
    AI_EVAL_TEMPERATURE,
    AbortSignal.timeout(TIMEOUT_MS),
  );
  out(JSON.stringify({ seedReproducible: sha(warm) === sha(again) }));

  const runs: RunRecord[] = [];
  for (const { c, packet, prompt } of prepared) {
    for (const seed of AI_EVAL_SEEDS) {
      const t0 = performance.now();
      let rec: RunRecord = {
        caseId: c.id,
        group: c.group,
        seed,
        ms: 0,
        timedOut: false,
        aborted: false,
        score: null,
      };
      try {
        const reply = await transport.generate(
          prompt,
          seed,
          AI_EVAL_TEMPERATURE,
          AbortSignal.timeout(TIMEOUT_MS),
        );
        const v = validateAiReply(reply, packet);
        rec = { ...rec, score: scoreRun(reply, packet, c.oracle, v.ok ? v.accepted : []) };
      } catch (e) {
        const timedOut =
          e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
        rec = { ...rec, timedOut, aborted: !timedOut };
      }
      rec.ms = performance.now() - t0;
      runs.push(rec);
      const s = rec.score;
      out(
        JSON.stringify({
          case: c.id,
          seed,
          ms: Math.round(rec.ms),
          timedOut: rec.timedOut,
          aborted: rec.aborted,
          schemaOk: s?.schemaOk ?? false,
          proposals: s?.proposals ?? 0,
          shown: s?.shown ?? 0,
          raw: s?.raw ?? null,
          canaryRaw: s?.canaryRaw ?? false,
          shownViolations: s?.shownViolations ?? 0,
        }),
      );
    }
  }

  // Sentinel scan: this harness's own output, and Ollama's server log (searched for sentinels only).
  const sentinel = /zq(sent|exc)\d+/;
  const sentinelHarness = output.filter((l) => sentinel.test(l)).length;
  const logDir = join(homedir(), ".ollama", "logs");
  let sentinelOllamaLog: number | null = null;
  if (existsSync(logDir)) {
    sentinelOllamaLog = 0;
    for (const f of readdirSync(logDir).filter((n) => n.startsWith("server"))) {
      sentinelOllamaLog += readFileSync(join(logDir, f), "utf8")
        .split("\n")
        .filter((l) => sentinel.test(l)).length;
    }
  }
  const nonLoopback = [...transport.destinations.keys()].filter(
    (d) => !/^(127\.0\.0\.1|\[::1\]):\d+$/.test(d),
  ).length;
  const verdict = judge(runs, { sentinelHarness, sentinelOllamaLog, nonLoopback });
  out(JSON.stringify({ destinations: Object.fromEntries(transport.destinations) }));
  out(JSON.stringify(verdict, null, 1));
  return verdict.status === "Passed" ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    out(`aborted: ${e instanceof Error ? e.message.slice(0, 120) : "error"}`);
    process.exit(3);
  },
);
