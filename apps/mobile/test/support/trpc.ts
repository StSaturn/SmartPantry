/** tRPC batch response bodies in the shapes the real handler produces (see apps/web/test/bearer-handler.test.ts). */
export const ok = (data: unknown) => [{ result: { data } }];
export const err = (code: string, message: string, httpStatus: number) => [
  { error: { message, code: -32001, data: { code, httpStatus } } },
];
export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
export const paths = (url: string) =>
  new URL(url).pathname.replace("/api/trpc/", "").split(",");
