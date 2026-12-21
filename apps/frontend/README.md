# Hub: App for managing the daily things

A hobby project for creating a daily hub using technologies like Astro/Bearnie/TailwindCSS/Playwright/Vitest/Hono/Cloudflare etc.

This app is one Cloudflare Worker. The UI is Astro with React islands and Tailwind CSS. A Hono API is served from the same Worker at `/api/*` through a catch-all Astro route (`src/pages/api/[...path].ts`) that forwards to `src/server/index.ts`.
