import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("signed-out behavior", () => {
  test("the sign-in page has an icon and logs no failed requests or console errors (HV-2)", async ({
    page,
  }) => {
    const bad: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") bad.push(m.text());
    });
    page.on("response", (r) => {
      if (r.status() >= 400) bad.push(`${r.status()} ${new URL(r.url()).pathname}`);
    });
    await page.goto("/sign-in");
    const href = await page.locator('link[rel~="icon"]').first().getAttribute("href");
    expect(href).toBeTruthy();
    expect((await page.request.get(href!)).status()).toBe(200);
    await page.waitForLoadState("networkidle");
    expect(bad).toEqual([]);
  });

  test("a protected page redirects to sign-in with a clear message", async ({ page }) => {
    await page.goto("/preferences");
    await expect(page).toHaveURL(/\/sign-in\?reason=signed-out/);
    await expect(
      page.locator("main [role=status]", { hasText: "Sign in to continue" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("the pantry page redirects signed-out visitors to sign-in", async ({ page }) => {
    await page.goto("/pantry");
    await expect(page).toHaveURL(/\/sign-in\?reason=signed-out/);
  });

  test("recipe pages redirect signed-out visitors to sign-in", async ({ page }) => {
    for (const path of [
      "/recipes",
      "/recipes/new",
      "/recipes/import",
      "/recipes/00000000-0000-4000-8000-000000000000",
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in\?reason=signed-out/);
    }
  });

  test("recipe import rejects anonymous callers before reading anything", async ({ request }) => {
    for (const name of ["importPreview", "importConfirm"]) {
      const r = await request.post(`/api/trpc/recipes.${name}`, {
        data: { text: "{}", attestation: "own" },
      });
      expect(r.status()).toBe(401);
    }
  });

  test("the cook-tonight page redirects signed-out visitors, and its API rejects anonymous callers", async ({
    page,
    request,
  }) => {
    await page.goto("/cook");
    await expect(page).toHaveURL(/\/sign-in\?reason=signed-out/);
    expect((await request.get("/api/trpc/suggestions.list?input=%7B%7D")).status()).toBe(401);
    expect(
      (
        await request.get(
          "/api/trpc/suggestions.explain?input=%7B%22id%22%3A%2200000000-0000-4000-8000-000000000000%22%7D",
        )
      ).status(),
    ).toBe(401);
  });

  test("shopping pages redirect signed-out visitors, and the shopping API rejects anonymous callers", async ({
    page,
    request,
  }) => {
    for (const path of ["/shopping", "/recipes/00000000-0000-4000-8000-000000000000/shop"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in\?reason=signed-out/);
    }
    expect((await request.get("/api/trpc/shopping.get")).status()).toBe(401);
    const write = await request.post("/api/trpc/shopping.addManual", { data: { name: "x" } });
    expect(write.status()).toBe(401);
    const clear = await request.post("/api/trpc/shopping.clearChecked", { data: {} });
    expect(clear.status()).toBe(401);
  });

  test("the review page redirects signed-out visitors, and its API rejects anonymous callers", async ({
    page,
    request,
  }) => {
    await page.goto("/pantry/review");
    await expect(page).toHaveURL(/\/sign-in\?reason=signed-out/);
    expect((await request.get("/api/trpc/pantry.reviewList")).status()).toBe(401);
    const id = "00000000-0000-4000-8000-000000000000";
    const reconcile = await request.post("/api/trpc/pantry.reconcile", {
      data: { id, expectedUpdatedAt: "2026-01-01T00:00:00.000Z", action: { kind: "empty" } },
    });
    expect(reconcile.status()).toBe(401);
  });

  test("the preferences page redirects signed-out visitors, and the equipment API rejects anonymous callers", async ({
    page,
    request,
  }) => {
    await page.goto("/preferences");
    await expect(page).toHaveURL(/\/sign-in\?reason=signed-out/);
    expect((await request.get("/api/trpc/equipment.types")).status()).toBe(401);
    expect((await request.get("/api/trpc/equipment.list")).status()).toBe(401);
    const set = await request.post("/api/trpc/equipment.set", {
      data: { typeId: "oven", state: "unavailable" },
    });
    expect(set.status()).toBe(401);
  });

  test("cooking pages redirect signed-out visitors, and the cooking API rejects anonymous callers", async ({
    page,
    request,
  }) => {
    for (const path of [
      "/recipes/00000000-0000-4000-8000-000000000000/cooked",
      "/cooking/00000000-0000-4000-8000-000000000000",
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in\?reason=signed-out/);
    }
    const id = "00000000-0000-4000-8000-000000000000";
    for (const path of [
      `cooking.preview?input=${encodeURIComponent(JSON.stringify({ recipeId: id }))}`,
      `cooking.get?input=${encodeURIComponent(JSON.stringify({ id }))}`,
    ]) {
      expect((await request.get(`/api/trpc/${path}`)).status()).toBe(401);
    }
    const confirm = await request.post("/api/trpc/cooking.confirm", {
      data: {
        idempotencyKey: id,
        recipeVersionId: id,
        servings: 4,
        allocations: [{ position: 1, pantryItemId: id, value: "1", unit: "g" }],
      },
    });
    expect(confirm.status()).toBe(401);
    expect(await confirm.text()).not.toMatch(/stack|select |postgres/i);
    const undo = await request.post("/api/trpc/cooking.undo", { data: { id } });
    expect(undo.status()).toBe(401);
  });

  test("recipe API procedures reject anonymous callers", async ({ request }) => {
    expect((await request.get("/api/trpc/recipes.list?input=%7B%7D")).status()).toBe(401);
    const write = await request.post("/api/trpc/recipes.create", {
      data: {
        title: "x",
        baseServings: 2,
        ingredients: [{ amount: "1", name: "a" }],
        steps: ["b"],
      },
    });
    expect(write.status()).toBe(401);
  });

  test("pantry API procedures reject anonymous callers", async ({ request }) => {
    for (const path of ["pantry.list?input=%7B%7D", "ingredients.list"]) {
      expect((await request.get(`/api/trpc/${path}`)).status()).toBe(401);
    }
    const write = await request.post("/api/trpc/pantry.create", {
      data: { name: "x", locationId: "00000000-0000-4000-8000-000000000000" },
    });
    expect(write.status()).toBe(401);
  });

  test("the bearer path is wired into the real route (ADR 0004, Q4)", async ({ request }) => {
    const seg = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
    const unsigned = (exp: number) => `${seg({ alg: "none" })}.${seg({ exp })}.${seg("s")}`;
    const reason = async (headers: Record<string, string> = {}) => {
      const res = await request.get("/api/trpc/pantry.list?input=%7B%7D", { headers });
      expect(res.status()).toBe(401);
      return ((await res.json()) as { error: { message: string } }).error.message;
    };
    // An unsigned expired-claim token is refused locally (no auth-server call), proving the request reaches the resolver.
    expect(await reason({ authorization: `Bearer ${unsigned(1)}` })).toBe("SESSION_EXPIRED");
    expect(await reason({ authorization: "Bearer junk" })).toBe("SIGNED_OUT");
    expect(await reason({ authorization: "Bearer" })).toBe("SIGNED_OUT");
    expect(await reason()).toBe("SIGNED_OUT");
    // Another scheme leaves the cookie path in charge.
    expect(await reason({ authorization: "Basic abc" })).toBe("SIGNED_OUT");
    // A Bearer header wins over cookies: the stale cookie is ignored, not merged.
    const res = await request.get("/api/trpc/pantry.list?input=%7B%7D", {
      headers: { authorization: "Bearer junk", cookie: "sb-e2e-auth-token=stale" },
    });
    expect(((await res.json()) as { error: { message: string } }).error.message).toBe("SIGNED_OUT");
  });

  test("a stale session cookie shows the expired-session message", async ({ page, context }) => {
    await context.addCookies([
      { name: "sb-e2e-auth-token", value: "stale", url: "http://localhost:3100" },
    ]);
    await page.goto("/preferences");
    await expect(page).toHaveURL(/reason=expired/);
    await expect(page.locator("main [role=alert]")).toContainText("Your session expired");
  });

  test("protected API procedures reject anonymous callers", async ({ request }) => {
    const res = await request.get("/api/trpc/preferences.get?input=%7B%7D");
    expect(res.status()).toBe(401);
    expect(await res.text()).not.toMatch(/stack|select |postgres/i);
  });

  test("an invalid or reused magic link lands on a helpful message", async ({ page }) => {
    await page.goto("/auth/callback");
    await expect(page).toHaveURL(/reason=link-invalid/);
    await expect(page.locator("main [role=alert]")).toContainText("invalid or has expired");
  });
});

test.describe("sign-in form", () => {
  test("has a labelled field and no accessibility violations", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByLabel("Email address")).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("is fully keyboard operable and announces results", async ({ page }) => {
    await page.route("**/auth/v1/otp**", (route) => route.fulfill({ status: 200, body: "{}" }));
    await page.goto("/sign-in");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Email address")).toBeFocused();
    await page.keyboard.type("person@example.test");
    await page.keyboard.press("Enter");
    await expect(page.locator("main [role=status]", { hasText: "Check your email" })).toBeVisible();
  });

  test("announces an empty submission as an alert", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Email me a link" }).click();
    await expect(page.locator("main [role=alert]")).toContainText("Enter a valid email address");
    await expect(page.getByLabel("Email address")).toHaveAttribute("aria-invalid", "true");
  });

  for (const [name, status, body, text] of [
    ["rate limit", 429, '{"code":"over_email_send_rate_limit"}', "Too many sign-in emails"],
    ["rejected address", 400, '{"code":"email_address_invalid"}', "Enter a valid email address"],
    ["server failure", 500, "{}", "could not send the link"],
  ] as const) {
    test(`shows a distinct safe message for a ${name}`, async ({ page }) => {
      await page.route("**/auth/v1/otp**", (route) =>
        route.fulfill({ status, contentType: "application/json", body }),
      );
      await page.goto("/sign-in");
      await page.getByLabel("Email address").fill("person@example.test");
      await page.getByRole("button", { name: "Email me a link" }).click();
      const alert = page.locator("main [role=alert]");
      await expect(alert).toContainText(text);
      await expect(alert).not.toContainText(/over_email|supabase|invalid\b.*key|example\.test/i);
    });
  }

  test("the barcode lookup API rejects anonymous callers and leaks nothing", async ({
    request,
  }) => {
    const res = await request.post("/api/trpc/catalog.lookup", {
      data: { barcode: "036000291452" },
    });
    expect(res.status()).toBe(401);
    const body = await res.text();
    expect(body).not.toMatch(/stack|select |postgres|usda|e2e-sentinel-fdc-key-never-real/i);
    expect((await request.get("/api/trpc/catalog.lookup?input=%7B%7D")).status()).not.toBe(200);
  });

  test("the FDC key and provider host never reach the client bundle, pages, or API responses (AC10)", async ({
    page,
    request,
  }) => {
    const SENTINEL = "e2e-sentinel-fdc-key-never-real";
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? walk(p) : [p];
      });
    // The whole build output must not hold the key (it is read at run time, never inlined).
    const dist = join(process.cwd(), ".next-e2e");
    const files = walk(dist);
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      if (/\.(png|ico|woff2?|gz|br)$/.test(f)) continue;
      const text = readFileSync(f, "latin1");
      expect(text.includes(SENTINEL), f).toBe(false);
    }
    // The client bundle also never names the provider host.
    for (const f of walk(join(dist, "static")).filter((p) => p.endsWith(".js"))) {
      expect(readFileSync(f, "utf8").includes("api.nal.usda.gov"), f).toBe(false);
    }
    // Served pages and API responses.
    for (const path of ["/sign-in", "/pantry"]) {
      await page.goto(path);
      expect(await page.content()).not.toContain(SENTINEL);
    }
    const res = await request.post("/api/trpc/catalog.lookup", {
      data: { barcode: "036000291452" },
    });
    expect(await res.text()).not.toContain(SENTINEL);
  });
});
