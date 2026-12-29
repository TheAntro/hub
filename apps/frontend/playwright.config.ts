import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const tlsCa = fileURLToPath(new URL("./.cloudflare/e2e/ca.crt", import.meta.url));

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: "http://localhost:4321",
    trace: "retain-on-failure",
    ignoreHTTPSErrors: true,
    hasTouch: true,
  },
  reporter: [["list"], ["html", { open: "never" }]],
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: [
    {
      command: "node e2e/mock-idp.mjs",
      url: "https://127.0.0.1:4310/oidc/.well-known/openid-configuration",
      ignoreHTTPSErrors: true,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "pnpm dev",
      url: "http://localhost:4321",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        ...process.env,
        ASTRO_DEV_BACKGROUND: "1",
        CF_SEND_TELEMETRY: "false",
        E2E_LOGTO_ENDPOINT: "https://127.0.0.1:4310",
        SSL_CERT_FILE: tlsCa,
      },
    },
  ],
});
