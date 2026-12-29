import { test as base, expect, type Page } from "@playwright/test";

export const test = base.extend<{ signedInPage: Page }>({
  signedInPage: async ({ page, context }, use) => {
    await context.route("**/oidc/auth**", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/oidc/auth") {
        const state = url.searchParams.get("state") ?? "";
        const nonce = url.searchParams.get("nonce") ?? "";
        const redirectUri =
          url.searchParams.get("redirect_uri") ?? "http://localhost:4321/api/auth/callback";
        const callback = new URL(redirectUri);
        callback.searchParams.set("code", `e2e-${nonce}`);
        callback.searchParams.set("state", state);
        await route.fulfill({
          status: 302,
          headers: { location: callback.toString() },
          body: "",
        });
        return;
      }
      await route.continue();
    });

    await page.goto("/app");
    await expect(page).toHaveURL(/\/app$/);
    await page.locator('[data-hydrated="true"]').waitFor();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await use(page);
  },
});

export { expect };
