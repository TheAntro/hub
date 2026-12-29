import { test, expect } from "@playwright/test";

test("signed-out visit to /app redirects to the login flow", async ({ page }) => {
  const response = await page.request.get("/app", { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers()["location"]).toContain("/api/auth/login");
});