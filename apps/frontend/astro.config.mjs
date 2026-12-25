// @ts-check
import { defineConfig, envField, fontProviders } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
import tailwindcss from "@tailwindcss/vite";
import react from "@astrojs/react";

export default defineConfig({
  output: "server",
  adapter: cloudflare(),
  env: {
    schema: {
      LOGTO_ENDPOINT: envField.string({ context: "server", access: "public", url: true }),
      LOGTO_CLIENT_ID: envField.string({ context: "server", access: "public" }),
      LOGTO_CLIENT_SECRET: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
    },
  },
  session: {
    driver: {
      entrypoint: new URL("./src/lib/auth/session-kv-driver.ts", import.meta.url),
      config: { binding: "SESSION", ttl: 604800 },
    },
    ttl: 604800,
    cookie: {
      name: "hub-session",
      sameSite: "lax",
      path: "/",
      maxAge: 604800,
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [react()],
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: "Geist",
      cssVariable: "--font-geist",
      subsets: ["latin"],
    },
  ],
});
