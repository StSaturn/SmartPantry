import { createContext } from "@/lib/trpc-context";
import { makeTrpcHandler } from "@/lib/trpc-handler";

export const dynamic = "force-dynamic";

// A request with an Authorization: Bearer header is resolved by the mobile token path
// (ADR 0004); every other request uses the cookie session, as before.
const handler = makeTrpcHandler(({ req }) => createContext({ req }));

export { handler as GET, handler as POST };
