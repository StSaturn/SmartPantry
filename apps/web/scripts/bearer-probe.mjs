#!/usr/bin/env node
// Task 012 hosted bearer-token probe (Gate 6, Release Manager only; plan section 7.2, design note 8.1 Q10).
//
// Runs HTTP probes against a LOCAL `apps/web` server (next start) that is connected to the hosted
// development project, using Q-TESTACCT ephemeral identities. Nothing is written to disk. No token,
// link, id, email, or key is ever printed: the log carries step names, PASS/FAIL, status codes, and
// counts only. Required environment (all kept in the Release Manager's own secret store):
//   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY,
//   DATABASE_URL (for before/after counts), API_BASE_URL (for example http://localhost:3000)
// Optional: PROBE_SKIP_H6B=1 skips the roughly one hour wait for the natural-expiry step H6(b).
//
// Usage: node apps/web/scripts/bearer-probe.mjs [--list]
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { randomBytes } from "node:crypto";

const REQUIRED = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "DATABASE_URL",
  "API_BASE_URL",
];
if (process.argv.includes("--list")) {
  console.log("H13 H1 H2 H3 H4 H5 H6a H7 H8 H10 H9 H12 H6b H11");
  process.exit(0);
}
// H12 only (no users are created): PROBE_H12_USER_ID=<auth user id> PROBE_H12_PROVIDER=google|apple prints the KEY NAMES
// the auth service stored for a real sign-in identity and diffs them against the expected sets (design note 8.1, Q10).
const H12_EXPECTED = {
  google: [
    "iss",
    "sub",
    "name",
    "full_name",
    "picture",
    "avatar_url",
    "provider_id",
    "email",
    "email_verified",
  ],
  apple: [
    "iss",
    "sub",
    "provider_id",
    "email",
    "email_verified",
    "is_private_email",
    "auth_time",
    "transfer_sub",
  ],
};
if (process.env.PROBE_H12_USER_ID) {
  const need = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"].filter((k) => !process.env[k]);
  const expected = H12_EXPECTED[process.env.PROBE_H12_PROVIDER ?? ""];
  if (need.length || !expected) {
    console.error(`H12 needs ${need.join(", ")} and PROBE_H12_PROVIDER=google|apple`);
    process.exit(2);
  }
  const admin12 = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const got = await admin12.auth.admin.getUserById(process.env.PROBE_H12_USER_ID);
  if (got.error || !got.data?.user) {
    console.error("H12: user not found");
    process.exit(2);
  }
  const names = new Set([
    ...Object.keys(got.data.user.user_metadata ?? {}),
    ...(got.data.user.identities ?? []).flatMap((i) => Object.keys(i.identity_data ?? {})),
  ]);
  const extras = [...names].filter((k) => !expected.includes(k)).sort();
  console.log(`INFO H12 keys: [${[...names].sort().join(", ")}]`);
  console.log(
    extras.length
      ? `FAIL H12 extra keys (report to the founder): [${extras.join(", ")}]`
      : "PASS H12 no keys beyond the expected set",
  );
  process.exit(extras.length ? 1 : 0);
}
const missing = REQUIRED.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing environment: ${missing.join(", ")}`);
  process.exit(2);
}
const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: pub } = process.env;
const api = process.env.API_BASE_URL.replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(api)) {
  console.error("API_BASE_URL must be a loopback http address: no token may cross a LAN or tunnel");
  process.exit(2);
}
const RUN = `qa-012-${new Date().toISOString().slice(0, 10)}-${randomBytes(3).toString("hex")}`;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });

const results = [];
let skipped = 0;
const step = (id, ok, note = "") => {
  results.push({ id, ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${id}${note ? ` ${note}` : ""}`);
};
const info = (id, note) => console.log(`INFO ${id} ${note}`);

const TABLES = [
  "auth.users",
  "auth.identities",
  "auth.sessions",
  "public.user_profiles",
  "public.households",
  "public.household_members",
  "public.preference_profiles",
  "public.storage_locations",
  "public.pantry_items",
  "public.shopping_lists",
  "public.shopping_list_items",
  "public.inventory_events",
  "public.recipes",
  "public.recipe_versions",
  "public.household_equipment",
  "public.dietary_restrictions",
];
async function counts() {
  const out = {};
  for (const t of TABLES) out[t] = (await sql.unsafe(`select count(*)::int as n from ${t}`))[0].n;
  return out;
}

async function call(path, { token, method = "GET", input, raw } = {}) {
  const q =
    method === "GET" && input !== undefined
      ? `?input=${encodeURIComponent(JSON.stringify(input))}`
      : "";
  const headers = { "content-type": "application/json" };
  if (raw !== undefined) headers.authorization = raw;
  else if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${api}/api/trpc/${path}${q}`, {
    method,
    headers,
    ...(method === "POST" ? { body: JSON.stringify(input ?? {}) } : {}),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    // non-JSON body: leave null
  }
  return { status: res.status, message: body?.error?.message, data: body?.result?.data };
}

const users = {};
async function makeUser(tag) {
  const email = `${RUN}-${tag}@example.test`;
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error) throw new Error(`createUser ${tag} failed`);
  users[tag] = { id: created.data.user.id, email };
}
async function signIn(tag) {
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: users[tag].email });
  if (link.error) throw new Error(`generateLink ${tag} failed`);
  const client = createClient(url, pub, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.verifyOtp({
    token_hash: link.data.properties.hashed_token,
    type: "magiclink",
  });
  if (error || !data.session) throw new Error(`verifyOtp ${tag} failed`);
  users[tag].client = client;
  users[tag].token = data.session.access_token;
  users[tag].refresh = data.session.refresh_token;
}
const claims = (jwt) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));

let cleaned = false;
async function cleanup() {
  if (cleaned) return;
  cleaned = true;
  // H11: cleanup. Households first (households.created_by has no cascade), then the auth users.
  const ids = Object.values(users).map((u) => u.id);
  try {
    await sql`delete from public.households where created_by in (select id from public.user_profiles where auth_user_id = any(${ids}))`;
  } catch {
    console.log("WARN cleanup: household delete failed; delete by run label manually");
  }
  for (const u of Object.values(users)) {
    if (u.deleted) continue;
    const r = await admin.auth.admin.deleteUser(u.id).catch(() => ({ error: true }));
    if (r.error)
      console.log("WARN cleanup: a user delete failed; list by run label and delete manually");
  }
}
// Ctrl-C during the long H6(b) wait must not leave users, households or rows behind.
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    console.log(`WARN ${sig}: cleaning up before exit`);
    void cleanup().finally(() => process.exit(130));
  });
}

let before;
try {
  // H13: anonymous sign-ins must be disabled in the hosted development project.
  const anon = createClient(url, pub, { auth: { persistSession: false, autoRefreshToken: false } });
  const a13 = await anon.auth.signInAnonymously();
  if (a13.data?.user) {
    await admin.auth.admin.deleteUser(a13.data.user.id);
    step("H13 anonymous sign-ins disabled", false, "(enabled; the created user was deleted)");
  } else {
    step("H13 anonymous sign-ins disabled", true);
  }

  before = await counts();
  info("H1", `recorded ${Object.keys(before).length} table counts; run label ${RUN}`);

  for (const tag of ["a", "b", "c", "d"]) await makeUser(tag);
  for (const tag of ["a", "b", "c", "d"]) await signIn(tag);

  // H6(b): the held token. Start it first; finish after the other probes and before H11.
  await makeUser("h"); // a separate user, so deleting C does not disturb the held token
  await signIn("h");
  const hc = claims(users.h.token);
  info(
    "H6b",
    `held token minted; lifetime exp-iat = ${hc.exp - hc.iat}s; expires at ${new Date(hc.exp * 1000).toISOString()}`,
  );

  // H2: two households through the bearer path; second bootstrap is idempotent.
  const b1 = await call("account.bootstrap", { token: users.a.token, method: "POST" });
  const b2 = await call("account.bootstrap", { token: users.a.token, method: "POST" });
  const bb = await call("account.bootstrap", { token: users.b.token, method: "POST" });
  step(
    "H2 bootstrap A, B, idempotent",
    b1.status === 200 &&
      b2.status === 200 &&
      bb.status === 200 &&
      b1.data?.householdId === b2.data?.householdId &&
      b1.data?.householdId !== bb.data?.householdId,
  );

  // H3: seed labelled rows through the same API (equipment-gated recipe seeding is added by the Release Manager).
  for (const tag of ["a", "b"]) {
    const locs = await call("storage.list", { token: users[tag].token });
    const loc = locs.data?.[0]?.id;
    const made = await call("pantry.create", {
      token: users[tag].token,
      method: "POST",
      input: { name: `${RUN} ${tag} flour`, amount: "2 lb", locationId: loc },
    });
    const shop = await call("shopping.addManual", {
      token: users[tag].token,
      method: "POST",
      input: { name: `${RUN} ${tag} napkins`, amount: "1" },
    });
    step(`H3 seed ${tag}`, made.status === 200 && shop.status === 200);
  }

  // H3 (AC15a): household A gets an equipment-gated recipe (oven unavailable, recipe requires it) and a dietary
  // exclusion matching a second recipe, so equipmentHiddenCount, exclusionCount and hiddenCount are non-zero.
  const a3 = [
    await call("equipment.set", {
      token: users.a.token,
      method: "POST",
      input: { typeId: "oven", state: "unavailable" },
    }),
    await call("recipes.create", {
      token: users.a.token,
      method: "POST",
      input: {
        title: `${RUN} a baked dish`,
        baseServings: 2,
        ingredients: [{ amount: "1 cup", name: "stuff" }],
        steps: ["Cook {i1}."],
        equipment: [{ typeId: "oven", requirement: "required" }],
      },
    }),
    await call("preferences.addRestriction", {
      token: users.a.token,
      method: "POST",
      input: { kind: "allergy", label: "Sesame" },
    }),
    await call("recipes.create", {
      token: users.a.token,
      method: "POST",
      input: {
        title: `${RUN} a sesame dish`,
        baseServings: 2,
        ingredients: [{ amount: "1 tbsp", name: "sesame oil" }],
        steps: ["Use {i1}."],
      },
    }),
  ];
  const sug = await call("suggestions.list", { token: users.a.token, input: {} });
  step(
    "H3 AC15a counts are non-zero",
    a3.every((r) => r.status === 200) &&
      sug.data?.equipmentHiddenCount > 0 &&
      sug.data?.exclusionCount > 0 &&
      sug.data?.hiddenCount > 0,
  );

  // H4: each user sees only their own rows; same shape as the cookie path.
  for (const [mine, theirs] of [
    ["a", "b"],
    ["b", "a"],
  ]) {
    const p = await call("pantry.list", { token: users[mine].token, input: {} });
    const s = await call("shopping.get", { token: users[mine].token });
    const g = await call("suggestions.list", { token: users[mine].token, input: {} });
    const text = JSON.stringify([p.data, s.data]);
    step(
      `H4 ${mine} reads only own data`,
      p.status === 200 &&
        s.status === 200 &&
        g.status === 200 &&
        text.includes(`${RUN} ${mine} `) &&
        !text.includes(`${RUN} ${theirs} `),
    );
  }

  // H5: no token, malformed token, and the deleted-user token (C is deleted after minting).
  const reads = [
    ["pantry.list", {}],
    ["shopping.get", undefined],
    ["suggestions.list", {}],
  ];
  const none = [];
  for (const [p, input] of reads) none.push((await call(p, { input })).status);
  const junk = [];
  for (const [p, input] of reads) junk.push((await call(p, { token: "junk", input })).status);
  const bootNone = await call("account.bootstrap", { method: "POST" });
  const bootJunk = await call("account.bootstrap", { token: "junk", method: "POST" });
  step(
    "H5 no token and malformed token denied",
    [...none, ...junk, bootNone.status, bootJunk.status].every((s) => s === 401) &&
      bootNone.message === "SIGNED_OUT" &&
      bootJunk.message === "SIGNED_OUT",
  );
  const delBefore = await counts();
  const del = await admin.auth.admin.deleteUser(users.c.id); // C never bootstrapped, so no household blocks the delete
  const cRead = await call("pantry.list", { token: users.c.token, input: {} });
  const cBoot = await call("account.bootstrap", { token: users.c.token, method: "POST" });
  const delAfter = await counts();
  step(
    "H5 deleted user's token rejected at once (ADR 0004)",
    !del.error &&
      cRead.status === 401 &&
      cRead.message === "SESSION_EXPIRED" &&
      cBoot.status === 401 &&
      delAfter["public.households"] === delBefore["public.households"],
    `read=${cRead.status} bootstrap=${cBoot.status}`,
  );
  if (!del.error) users.c.deleted = true;

  // H7: A against B's data. The mobile allow-list has no by-id reads, so confirm A never sees B.
  const aAll = JSON.stringify([
    (await call("pantry.list", { token: users.a.token, input: {} })).data,
    (await call("shopping.get", { token: users.a.token })).data,
  ]);
  step("H7 no cross-household data", !aAll.includes(`${RUN} b `));

  // H8: signed in but never bootstrapped.
  const d = [];
  for (const [p, input] of reads) d.push(await call(p, { token: users.d.token, input }));
  step(
    "H8 unprovisioned user forbidden",
    d.every((r) => r.status === 403 && r.message === "NO_HOUSEHOLD" && r.data === undefined),
  );

  // H10 (before H9 ends A's session): the cookie path is unchanged. A cookie-less, token-less call is denied.
  // The signed-in cookie half runs in the web Playwright regression plus the Release Manager's Chrome check.
  const noCreds = await call("pantry.list", { input: {} });
  step(
    "H10 no credentials still denied",
    noCreds.status === 401 && noCreds.message === "SIGNED_OUT",
  );

  // H6(a) and H9: sign A out of this device's session, then reuse the old tokens.
  const oldAccess = users.a.token;
  const out = await users.a.client.auth.signOut({ scope: "local" });
  const reuseAccess = await call("pantry.list", { token: oldAccess, input: {} });
  const refreshed = await createClient(url, pub, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.refreshSession({ refresh_token: users.a.refresh });
  step(
    "H6a/H9 ended session's access token refused at once",
    !out.error && reuseAccess.status === 401 && reuseAccess.message === "SESSION_EXPIRED",
    `status=${reuseAccess.status}`,
  );
  step("H9 old refresh token refused", Boolean(refreshed.error) && !refreshed.data?.session);
  info(
    "H9",
    "offline variant is observational (run the app with the network blocked; see the Q5 adapter test)",
  );

  // H12: key names (never values) the auth service stored for a test identity.
  const got = await admin.auth.admin.getUserById(users.b.id);
  const meta = Object.keys(got.data?.user?.user_metadata ?? {}).sort();
  const ident = Object.keys(got.data?.user?.identities?.[0]?.identity_data ?? {}).sort();
  info(
    "H12",
    `user_metadata keys: [${meta.join(", ")}]; identity_data keys: [${ident.join(", ")}] (test identity: email provider only; real Google and Apple runs repeat this)`,
  );

  // H6(b): finish the held token by waiting for its natural expiry (about an hour), unless skipped.
  if (process.env.PROBE_SKIP_H6B === "1") {
    skipped += 1;
    console.log("SKIP H6b (PROBE_SKIP_H6B): this step must still be recorded before Closure");
  } else {
    const wait = hc.exp * 1000 - Date.now() + 5000;
    if (wait > 0) {
      info("H6b", `waiting ${Math.ceil(wait / 1000)}s for the held token to expire`);
      await new Promise((r) => setTimeout(r, wait));
    }
    const r = await call("pantry.list", { token: users.h.token, input: {} });
    step(
      "H6b naturally expired token refused",
      r.status === 401 && r.message === "SESSION_EXPIRED",
    );
  }
} finally {
  await cleanup();
  if (before) {
    const after = await counts();
    const diff = Object.keys(before).filter((k) => before[k] !== after[k]);
    step(
      "H11 cleanup counts equal H1",
      diff.length === 0,
      diff.length ? `differs: ${diff.join(", ")}` : "",
    );
  }
  await sql.end();
}
const failed = results.filter((r) => !r.ok);
console.log(`${results.length - failed.length}/${results.length} passed, ${skipped} skipped`);
process.exit(failed.length || skipped ? 1 : 0);
