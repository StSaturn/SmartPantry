import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "@smartpantry/api";
import { createContext } from "@/lib/trpc-context";

export const dynamic = "force-dynamic";

function handler(req: Request) {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext,
    // Log only the procedure path and error code: never input, email, or tokens.
    onError: ({ path, error }) => {
      if (error.code === "INTERNAL_SERVER_ERROR") {
        console.error(`trpc error path=${path ?? "unknown"} code=${error.code}`);
      }
    },
  });
}

export { handler as GET, handler as POST };
