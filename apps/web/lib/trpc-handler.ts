import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter, type Context } from "@smartpantry/api";

/** The tRPC HTTP framing with its error logging, parameterized by context so tests can drive it. */
export function makeTrpcHandler(createContext: (opts: { req: Request }) => Promise<Context>) {
  return function handler(req: Request): Promise<Response> {
    return fetchRequestHandler({
      endpoint: "/api/trpc",
      req,
      router: appRouter,
      createContext: ({ req }) => createContext({ req }),
      // Log only the procedure path and error code: never input, email, or tokens.
      onError: ({ path, error }) => {
        if (error.code === "INTERNAL_SERVER_ERROR") {
          console.error(`trpc error path=${path ?? "unknown"} code=${error.code}`);
        }
      },
    });
  };
}
