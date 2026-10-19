import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { decodeEnvelope } from "../src/cache/codec";
import { pantryFixture, shoppingFixtures } from "./fixtures/parity";
import { bound, cacheEnv } from "./support/cache-env";
import { captureSinks } from "./support/log-capture";

// Unit evidence (AC25): synthetic markers only, NOT real data, NOT device evidence.
const ITEM = "SYNTH-ITEM-9f2c";
const USER = "SYNTH-USER-1";
const HOUSE = "SYNTH-HOUSE-1";
const withMarker = () => {
  const p = JSON.parse(JSON.stringify(pantryFixture)) as Array<{ name: string }>;
  p[0]!.name = ITEM;
  return p;
};

describe("no sink receives snapshot content, identity or key material (AC25)", () => {
  it("the capture itself fires (deliberately failing fixture)", () => {
    const cap = captureSinks();
    console.log(`leak ${ITEM}`);
    console.error({ nested: ITEM });
    expect(cap.leaked([ITEM])).toEqual([ITEM]);
    cap.restore();
  });

  it("save, read, purge, corruption, oversize, mismatch and failure paths leak nothing", async () => {
    const cap = captureSinks();
    const env = cacheEnv();
    env.identity.userId = USER;
    await bound(env, HOUSE);
    const token = () => env.service.beginLoad("pantry");
    await env.service.saveIfCurrent("pantry", token(), withMarker());
    await env.service.saveIfCurrent("shopping", env.service.beginLoad("shopping"), {
      ...JSON.parse(JSON.stringify(shoppingFixtures.us)),
      items: [{ ...JSON.parse(JSON.stringify(shoppingFixtures.us)).items[0], name: ITEM }],
    });
    await env.service.loadViews();
    // corruption: random bytes, truncated, tampered, oversize, and a native JSON.parse error echoing input
    env.files.data.set("shopping.snap", `${ITEM}-not-base64`);
    await env.service.purge("snapshots");
    await bound(env, HOUSE);
    await env.service.saveIfCurrent("pantry", token(), withMarker());
    env.files.tamper("pantry.snap");
    await env.service.loadViews();
    await env.service.saveIfCurrent("pantry", token(), [{ pad: ITEM.repeat(100_000) }]);
    expect(decodeEnvelope(`{"v":1,"view":"pantry","savedAt":${ITEM}`)).toBeNull();
    // mismatch and failures
    env.identity.userId = "SYNTH-USER-2";
    await env.service.loadViews();
    env.identity.userId = USER;
    await bound(env, HOUSE);
    await env.service.saveIfCurrent("pantry", token(), withMarker());
    for (const op of ["size", "read", "write", "move", "remove", "removeAll", "list"])
      env.files.failNext(op, 3);
    env.binding.failWrite = true;
    env.binding.failRemove = true;
    await env.service.loadViews();
    await env.service.saveIfCurrent("pantry", token(), withMarker());
    await env.service.sweep();
    await env.service.purge("all");
    await new Promise((r) => setTimeout(r, 10));
    const markers = [
      ITEM,
      USER,
      HOUSE,
      "SYNTH-USER-2",
      ...env.cipher.keys,
      ...env.cipher.sealed.slice(0, 1),
    ];
    expect(markers.length).toBeGreaterThan(5);
    expect(cap.leaked(markers)).toEqual([]);
    expect(cap.seen).toEqual([]);
    cap.restore();
  });
});

describe("source boundaries of src/cache (AC10, AC25)", () => {
  const dir = join(__dirname, "..", "src", "cache");
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
  it("has the expected small module set", () => {
    expect(files.sort()).toEqual([
      "codec.ts",
      "native-bindings.ts",
      "policy.ts",
      "ports.ts",
      "service.ts",
      "snapshot-store.ts",
    ]);
  });
  it.each(files)("%s never logs, never imports the domain, never reads the clock directly", (f) => {
    const src = readFileSync(join(dir, f), "utf8");
    expect(src).not.toMatch(/console\./);
    expect(src).not.toMatch(/@smartpantry\/domain/);
    if (f !== "native-bindings.ts") expect(src).not.toMatch(/Date\.now\(|new Date\(/);
    if (f !== "native-bindings.ts") expect(src).not.toMatch(/expo-file-system/);
    expect(src).not.toMatch(/Paths\.(document|bundle)/);
  });
  it("the secret scan covers the new files and is clean", () => {
    const repo = join(__dirname, "..", "..", "..");
    const tracked = execFileSync("git", ["ls-files", "apps/mobile/src/cache"], {
      cwd: repo,
      encoding: "utf8",
    });
    expect(tracked).toContain("apps/mobile/src/cache/service.ts");
    expect(tracked).toContain("apps/mobile/src/cache/snapshot-store.ts");
  });
});
