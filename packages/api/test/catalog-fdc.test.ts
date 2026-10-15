import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFdcAdapter } from "../src";

// Task 011 adapter contract tests. CI never calls the provider: recorded fixtures (a public-demo-key
// recording trimmed to the fields the adapter reads) plus synthetic variants, an injected fetch, and
// loopback HTTP servers for the wire behavior (M8).

const fixture = (name: string) =>
  JSON.parse(readFileSync(new URL(`./fixtures/fdc/${name}`, import.meta.url), "utf8")) as {
    foods: Record<string, unknown>[];
  };
const hit = fixture("hit-recorded.json");
const miss = fixture("miss-recorded.json");

const KEY = "test-key-sentinel-0000000000000000000000";
const GTIN = "00016000275287";
const NOW = new Date("2026-10-15T10:30:00Z");

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const make = (fetchImpl: typeof fetch, extra: Record<string, unknown> = {}) =>
  createFdcAdapter({
    apiKey: KEY,
    fetch: fetchImpl,
    now: () => NOW,
    userAgent: "SmartPantry/test",
    ...extra,
  });
const okFetch = (body: unknown) => (async () => jsonResponse(body)) as typeof fetch;

describe("FDC adapter: mapping", () => {
  it("maps the recorded hit to a provider-neutral product", async () => {
    const r = await make(okFetch(hit)).lookup(GTIN, { timeoutMs: 1000 });
    expect(r).toEqual({
      kind: "found",
      product: {
        gtin14: GTIN,
        name: "Cheerios Cereal",
        brand: "General Mills",
        packageSize: { text: "18 ONZ", value: "510.29141625", unit: "g" },
        source: {
          provider: "usda_fdc",
          sourceId: "2517161",
          observedAt: NOW,
          sourceModifiedOn: "2019-04-24",
        },
      },
    });
  });

  it("maps the recorded miss to not_found", async () => {
    expect(await make(okFetch(miss)).lookup(GTIN, { timeoutMs: 1000 })).toEqual({
      kind: "not_found",
    });
  });

  it("accepts only an exact GTIN-14 match, left-padded; fuzzy neighbours are ignored", async () => {
    const other = { ...hit.foods[0], gtinUpc: "00016000275294", fdcId: 9 };
    const unpadded = { ...hit.foods[0], gtinUpc: "16000275287", fdcId: 10 };
    const r = await make(okFetch({ foods: [other] })).lookup(GTIN, { timeoutMs: 1000 });
    expect(r).toEqual({ kind: "not_found" });
    const p = await make(okFetch({ foods: [other, unpadded] })).lookup(GTIN, { timeoutMs: 1000 });
    expect(p.kind === "found" && p.product.source.sourceId).toBe("10");
  });

  it("never matches a blank, non-numeric, or all-zero provider GTIN (found in a real-key run)", async () => {
    for (const gtinUpc of ["", "   ", "00000000000000", "abc", "0000000000000x"]) {
      const food = { ...hit.foods[0], gtinUpc, fdcId: 77 };
      const r = await make(okFetch({ foods: [food] })).lookup("00000000000000", {
        timeoutMs: 1000,
      });
      expect(r, JSON.stringify(gtinUpc)).toEqual({ kind: "not_found" });
    }
  });

  it("still matches valid provider GTINs of 8, 12, 13, and 14 digits (and trimmed ones) after left-padding", async () => {
    const cases: [string, string][] = [
      ["96385074", "00000096385074"],
      ["036000291452", "00036000291452"],
      ["4006381333931", "04006381333931"],
      ["10016000275284", "10016000275284"],
      [" 036000291452 ", "00036000291452"],
    ];
    for (const [provider, query] of cases) {
      const r = await make(okFetch({ foods: [{ ...hit.foods[0], gtinUpc: provider }] })).lookup(
        query,
        { timeoutMs: 1000 },
      );
      expect(r.kind, provider).toBe("found");
    }
    // 15 digits and hyphenated or spaced inner separators are not matched (fail closed).
    for (const provider of ["000036000291452", "0-36000-29145-2", "036000 291452"]) {
      const r = await make(okFetch({ foods: [{ ...hit.foods[0], gtinUpc: provider }] })).lookup(
        "00036000291452",
        { timeoutMs: 1000 },
      );
      expect(r, provider).toEqual({ kind: "not_found" });
    }
  });

  it("picks the latest modified record among exact matches", async () => {
    const old = { ...hit.foods[0], fdcId: 1, modifiedDate: "2018-01-01" };
    const recent = { ...hit.foods[0], fdcId: 2, modifiedDate: "2026-02-03" };
    const r = await make(okFetch({ foods: [old, recent] })).lookup(GTIN, { timeoutMs: 1000 });
    expect(r.kind === "found" && r.product.source.sourceId).toBe("2");
  });

  it("leaves the package size out when it is not in the closed grammar, and never guesses", async () => {
    for (const weight of ["16 oz/454 g", "about 1 lb", "", null, "12 EACH"]) {
      const r = await make(okFetch({ foods: [{ ...hit.foods[0], packageWeight: weight }] })).lookup(
        GTIN,
        { timeoutMs: 1000 },
      );
      expect(r.kind === "found" && r.product.packageSize, String(weight)).toBeNull();
    }
  });

  it("trims names and strips control characters but keeps case and inner spacing", async () => {
    const r = await make(
      okFetch({ foods: [{ ...hit.foods[0], description: "  CHEERIOS\u0007  Cereal \n" }] }),
    ).lookup(GTIN, { timeoutMs: 1000 });
    expect(r.kind === "found" && r.product.name).toBe("CHEERIOS  Cereal");
  });

  it("treats a missing name, id, or an over-long name as malformed", async () => {
    for (const bad of [
      { ...hit.foods[0], description: "" },
      { ...hit.foods[0], description: undefined },
      { ...hit.foods[0], fdcId: undefined },
      { ...hit.foods[0], description: "x".repeat(121) },
      { ...hit.foods[0], fdcId: "bad id!" },
    ]) {
      expect(await make(okFetch({ foods: [bad] })).lookup(GTIN, { timeoutMs: 1000 })).toEqual({
        kind: "unavailable",
        reason: "malformed",
      });
    }
  });

  it("drops an unusable modified date and an over-long brand instead of failing", async () => {
    const r = await make(
      okFetch({
        foods: [{ ...hit.foods[0], modifiedDate: "yesterday", brandOwner: "b".repeat(121) }],
      }),
    ).lookup(GTIN, { timeoutMs: 1000 });
    expect(r.kind === "found" && [r.product.source.sourceModifiedOn, r.product.brand]).toEqual([
      null,
      null,
    ]);
  });
});

describe("FDC adapter: failures never carry detail", () => {
  it.each([
    ["429", async () => new Response("slow down", { status: 429 }), { kind: "rate_limited" }],
    [
      "500",
      async () => new Response("boom", { status: 500 }),
      { kind: "unavailable", reason: "http" },
    ],
    ["403", async () => new Response("", { status: 403 }), { kind: "unavailable", reason: "http" }],
    [
      "invalid JSON",
      async () => new Response("not json", { status: 200 }),
      { kind: "unavailable", reason: "malformed" },
    ],
    [
      "wrong shape",
      async () => jsonResponse({ nope: 1 }),
      { kind: "unavailable", reason: "malformed" },
    ],
    [
      "foods not an array",
      async () => jsonResponse({ foods: "x" }),
      { kind: "unavailable", reason: "malformed" },
    ],
    [
      "network error",
      async () => {
        throw new TypeError("fetch failed");
      },
      { kind: "unavailable", reason: "network" },
    ],
  ])("%s", async (_name, impl, expected) => {
    const r = await make(impl as unknown as typeof fetch).lookup(GTIN, { timeoutMs: 1000 });
    expect(r).toEqual(expected);
    expect(JSON.stringify(r)).not.toContain(KEY);
  });

  it("times out at timeoutMs", async () => {
    const slow = ((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      })) as unknown as typeof fetch;
    const started = Date.now();
    expect(await make(slow).lookup(GTIN, { timeoutMs: 40 })).toEqual({
      kind: "unavailable",
      reason: "timeout",
    });
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("FDC adapter: what leaves the server (AC10)", () => {
  it("sends only the GTIN-14, the key header, and the server's own identification", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const spy = (async (url: string, init: RequestInit) => {
      seen.push({ url, init });
      return jsonResponse(miss);
    }) as unknown as typeof fetch;
    await make(spy).lookup(GTIN, { timeoutMs: 1000 });
    expect(seen).toHaveLength(1);
    const { url, init } = seen[0]!;
    expect(url).toBe("https://api.nal.usda.gov/fdc/v1/foods/search");
    expect(url).not.toContain(GTIN);
    expect(url).not.toContain(KEY);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      query: GTIN,
      dataType: ["Branded"],
      pageSize: 5,
    });
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Api-Key": KEY,
      "User-Agent": "SmartPantry/test",
    });
    expect(init).toMatchObject({
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
    });
  });
});

describe("FDC adapter: the wire (real fetch against loopback servers)", () => {
  let server: Server;
  let other: Server;
  let base: string;
  let requests: {
    method?: string | undefined;
    url?: string | undefined;
    headers: IncomingMessage["headers"];
    body: string;
  }[] = [];
  let otherHits = 0;
  let mode: "hit" | "redirect" | "hang" | "429" = "hit";

  beforeAll(async () => {
    other = createServer((_req, res) => {
      otherHits += 1;
      res.end("{}");
    });
    await new Promise<void>((r) => other.listen(0, "127.0.0.1", r));
    const otherPort = (other.address() as AddressInfo).port;
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        requests.push({ method: req.method, url: req.url, headers: req.headers, body });
        if (mode === "redirect") {
          res.writeHead(302, { location: `http://127.0.0.1:${otherPort}/steal` });
          res.end();
        } else if (mode === "hang") {
          // never answer
        } else if (mode === "429") {
          res.writeHead(429).end("");
        } else {
          res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(hit));
        }
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    server.closeAllConnections();
    await Promise.all([new Promise((r) => server.close(r)), new Promise((r) => other.close(r))]);
  });

  it("sends exactly the allow-listed headers and body, with the key only in X-Api-Key", async () => {
    mode = "hit";
    requests = [];
    const r = await createFdcAdapter({
      apiKey: KEY,
      baseUrl: base,
      userAgent: "SmartPantry/test",
    }).lookup(GTIN, { timeoutMs: 2000 });
    expect(r.kind).toBe("found");
    const req = requests[0]!;
    expect(req.method).toBe("POST");
    expect(req.url).toBe("/fdc/v1/foods/search");
    expect(JSON.parse(req.body)).toEqual({ query: GTIN, dataType: ["Branded"], pageSize: 5 });
    expect(req.headers["x-api-key"]).toBe(KEY);
    expect(req.headers["user-agent"]).toBe("SmartPantry/test");
    const allowed = new Set([
      "host",
      "connection",
      "content-type",
      "accept",
      "x-api-key",
      "user-agent",
      "content-length",
      "accept-language",
      "accept-encoding",
      "sec-fetch-mode",
      "pragma",
      "cache-control",
    ]);
    for (const name of Object.keys(req.headers)) expect(allowed.has(name), name).toBe(true);
    for (const name of ["cookie", "authorization", "referer", "origin", "x-forwarded-for"])
      expect(req.headers[name]).toBeUndefined();
    expect(req.url).not.toContain(KEY);
  });

  it("does not follow a redirect: the second host gets zero requests and the result has no detail", async () => {
    mode = "redirect";
    requests = [];
    otherHits = 0;
    const r = await createFdcAdapter({ apiKey: KEY, baseUrl: base }).lookup(GTIN, {
      timeoutMs: 2000,
    });
    expect(r).toEqual({ kind: "unavailable", reason: "http" });
    expect(requests).toHaveLength(1);
    expect(otherHits).toBe(0);
  });

  it("times out against a server that never answers", async () => {
    mode = "hang";
    const r = await createFdcAdapter({ apiKey: KEY, baseUrl: base }).lookup(GTIN, {
      timeoutMs: 80,
    });
    expect(r).toEqual({ kind: "unavailable", reason: "timeout" });
  });

  it("maps a real 429 to rate_limited", async () => {
    mode = "429";
    expect(
      await createFdcAdapter({ apiKey: KEY, baseUrl: base }).lookup(GTIN, { timeoutMs: 2000 }),
    ).toEqual({ kind: "rate_limited" });
  });
});
