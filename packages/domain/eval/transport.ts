// Loopback-only Ollama transport for the Task 015 evaluation (ADR 0003). It can reach nothing but a literal
// loopback address, refuses redirects, honors no proxy variable (no dispatcher is passed), allows one model name,
// and never puts a request or reply into an error message.

export const AI_MODEL = "qwen2.5-coder:14b";

export interface Loopback {
  host: "127.0.0.1" | "[::1]";
  port: number;
}

/** Accepts only `127.0.0.1:PORT` or `[::1]:PORT`. A hostname such as `localhost` is refused on purpose. */
export function parseLoopback(addr: string): Loopback | null {
  const m = /^(127\.0\.0\.1|\[::1\]):(\d{1,5})$/.exec(addr);
  if (m === null) return null;
  const port = Number(m[2]);
  return port >= 1 && port <= 65535 ? { host: m[1] as Loopback["host"], port } : null;
}

/** A fixed reason code only; never request or reply text. */
export class EvalTransportError extends Error {
  constructor(readonly code: "http-status" | "malformed") {
    super(code);
  }
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface OllamaTransport {
  generate(prompt: string, seed: number, temperature: number, signal: AbortSignal): Promise<string>;
  get(path: "/api/version" | "/api/tags", signal: AbortSignal): Promise<unknown>;
  /** Number of requests sent, per destination (counts only). */
  destinations: Map<string, number>;
}

export function createOllamaTransport(
  addr: string,
  fetchImpl: FetchLike = fetch,
): OllamaTransport | null {
  const lb = parseLoopback(addr);
  if (lb === null) return null;
  const origin = `http://${lb.host}:${lb.port}`;
  const destinations = new Map<string, number>();
  const call = async (path: string, init: RequestInit): Promise<unknown> => {
    destinations.set(`${lb.host}:${lb.port}`, (destinations.get(`${lb.host}:${lb.port}`) ?? 0) + 1);
    const res = await fetchImpl(`${origin}${path}`, { ...init, redirect: "error" });
    if (!res.ok) throw new EvalTransportError("http-status");
    return res.json().catch(() => {
      throw new EvalTransportError("malformed");
    });
  };
  return {
    destinations,
    get: (path, signal) => call(path, { method: "GET", signal }),
    async generate(prompt, seed, temperature, signal) {
      const body = {
        model: AI_MODEL,
        prompt,
        stream: false,
        format: "json",
        options: { temperature, seed, num_ctx: 8192 },
      };
      const out = (await call("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal,
      })) as { response?: unknown };
      if (typeof out.response !== "string") throw new EvalTransportError("malformed");
      return out.response;
    },
  };
}
