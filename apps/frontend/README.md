# Hub

App for managing the daily things: aspirational goals and the daily habits that serve them.

One Cloudflare Worker: Astro UI with a Hono API at `/api`, authenticated with Logto (OIDC).

## Setup

- Logto console: create a "Traditional Web" application and register redirect URIs `https://hub.antro.dev/api/auth/callback`, `http://localhost:4321/api/auth/callback`, `https://pr-*-hub.waltherbeach.workers.dev/api/auth/callback`, plus post-logout URIs `https://hub.antro.dev/`, `http://localhost:4321/`, `https://pr-*-hub.waltherbeach.workers.dev/` (wildcards need Logto >= 1.36).
- Copy `.dev.vars.example` to `.dev.vars` and add the Logto client secret. `LOGTO_ENDPOINT` and `LOGTO_CLIENT_ID` live in `cloudflare.config.ts`.
- Cloudflare: set `LOGTO_CLIENT_SECRET` on Production and Previews Base (Worker settings → Variables and Secrets).
- D1 and KV resource IDs live in `cloudflare.config.ts`: production uses `hub_d1` and `hub-session`; Previews share `hub-preview` (D1) and `hub-preview-sessions` (KV).
- D1 migrations apply in CI: PR preview deploys apply them to `hub-preview`, production deploys to `hub_d1`. For local development run `cf d1 migrations apply <DATABASE_ID> --local` with the IDs from `cloudflare.config.ts`. The `CLOUDFLARE_API_TOKEN` secret needs D1 Edit permission; the Edit Cloudflare Workers token template covers deploys and migrations.
- `pnpm dev` serves `http://localhost:4321`.

## Database

Users and their OIDC identities live in D1: `users` is the app-local handle that app data references, and `user_identities` maps `(issuer, subject)` pairs to a user. Logto remains the source of truth for profile claims such as name and email. The schema is defined with Drizzle in `src/lib/db/schema.ts`; change it and run `pnpm --filter @antro/hub-astro db:generate` to add a migration under `migrations/`.
