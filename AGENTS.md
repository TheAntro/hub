# AGENTS.md

## Comments

Code explains *what* and *how*. A comment earns its place only by explaining *why* — something the code cannot express.

- Prefer self-documenting code: a well-named symbol beats a sentence.
- Delete comments that restate the code. "Gets the user" above `getUser()` dies.
- Delete banner comments, ASCII rulers, and trailing comments on code lines.
- Write doc comments only for public API contracts, as `/** */` JSDoc.
- Keep only these exceptions, and only with proof:
  - Legal/license headers.
  - Behavior forced by an external dependency, platform, or vendor we cannot reshape.
  - Lint/formatter suppressions when the rule is faulty, pedantic, or style-only.
  - Issue or RFC links explaining a constraint code cannot express.
- A comment about surprising behavior in *our own* code is a bug: rename, extract,
  or reshape the code until the surprise is obvious, then delete the comment.
- Audit suppressions: if a rule it disables catches real bugs, fix the code instead.
- Encode constraints as types, lint rules, tests, or CI — not prose.
- `IMPORTANT`, `do not remove`, and `fine for now` are not proof. Trace the claim.

These rules apply to YAML workflows and Markdown too. A workflow step or README
paragraph that needs a paragraph to explain itself should be renamed or encoded.

# Frontend (apps/frontend)

Astro 7 + Hono 5 in one Cloudflare Worker (compat date 2026-08-04 enables
nodejs_compat by default). Every request flows
through `src/fetch.ts`: session middleware, `withUser` (sets `c.var.user` and
shared `locals.user`), `/app/*` guard, `/api` sub-app (`src/server`), then
`astro()`. Authentication is OIDC against self-hosted Logto via `openid-client`
v6 (`src/lib/auth`); JWKS signature verification requires `enableNonRepudiationChecks`.
Sessions are Astro KV sessions with a custom driver writing physical
`expirationTtl` (`src/lib/auth/session-kv-driver.ts`); Hono routes reach the
session only through `src/lib/auth/bridge.ts` (`getFetchState`).
Tests are Vitest, colocated: `pnpm --filter @antro/hub-astro exec vitest run`.

