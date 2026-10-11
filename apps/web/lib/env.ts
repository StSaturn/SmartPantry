import { z } from "zod";

// Read lazily so builds and tests do not need real values. Never log these.
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.url(),
});

/** NEXT_PUBLIC_* must be referenced literally so Next inlines them for the browser. */
export function publicEnv() {
  return publicSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  });
}

/** Server-only. A direct Postgres URL held in a host secret store, never the client. */
export function databaseUrl(): string {
  return z.string().min(1).parse(process.env.DATABASE_URL);
}
