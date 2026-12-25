# Hub

App for managing the daily things: aspirational goals and the daily habits that serve them.

One Cloudflare Worker: Astro UI with a Hono API at `/api`, authenticated with Logto (OIDC).

## Setup

- Logto console: create a "Traditional Web" application and register redirect URIs `https://hub.antro.dev/api/auth/callback`, `http://localhost:4321/api/auth/callback`, `https://pr-*-hub.waltherbeach.workers.dev/api/auth/callback`, plus post-logout URIs `https://hub.antro.dev/`, `http://localhost:4321/`, `https://pr-*-hub.waltherbeach.workers.dev/` (wildcards need Logto >= 1.36).
- Copy `.dev.vars.example` to `.dev.vars` and add the Logto client secret. `LOGTO_ENDPOINT` and `LOGTO_CLIENT_ID` live in `cloudflare.config.ts`.
- Cloudflare: set `LOGTO_CLIENT_SECRET` on Production and Previews Base (Worker settings → Variables and Secrets).
- `pnpm dev` serves `http://localhost:4321`.
