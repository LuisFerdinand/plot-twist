@AGENTS.md

# Plot Twist: notes for agents

Mobile-first multiplayer party game. Docs live in `docs/`: start with ARCHITECTURE.md, GAME_RULES.md and SECURITY.md.

## Commands

- `pnpm dev`, `pnpm typecheck`, `pnpm lint`, `pnpm test` (Vitest; needs `DATABASE_URL` in `.env.local`).
- `pnpm test:e2e` (Playwright, port 3002). Set `PW_CHANNEL=chrome` to use the installed Chrome.
- `pnpm bots <CODE> [count] [baseUrl]` fills a room with HTTP bots (also works against a Vercel URL). The admin Bot Lab (`/admin`) runs server-side bots, and the admin Playtest tab starts a one-game party with bots so you can play any game solo (`/party/[id]?playtest=1` drives the bots from that tab).
- `pnpm admin:create` (with `ADMIN_EMAIL` / `ADMIN_PASSWORD` env) creates or promotes an admin. `pnpm services:check` live-checks every credential.
- Dev host login: `host@plottwist.test` / `plottwist-dev` (after `pnpm db:seed`).

## Rules that matter

- **Engine purity:** `lib/engine` and `lib/games` are pure (no I/O, no `Date.now()`, no `Math.random()`). Use `ctx.now` and `ctx.rng`.
- **Only projections leave the server:** `publicView` / `privateView` / `lib/server/snapshot.ts` are the only data sent to clients. Never send authors, ballots or roles. Extend `tests/integration/full-party.test.ts` when adding state.
- **Server-derived identity:** identity comes from `requireMember` / the actor. Player ids in bodies are targets only.
- **Untrusted input:** parse every body with Zod. Render player text as React text only.
- **Next 16.5 specifics:** runtime APIs (params, cookies, session) must sit inside `<Suspense>` (cacheComponents). error.tsx receives `retry`. Route handlers call `unstable_rethrow` in catch-all handlers (`lib/server/http.ts`).
- **Client boundaries:** client components must not import engine modules. Use `lib/games/meta.ts` and `lib/ranking.ts`.
- **Do not:** run destructive migrations against production, put secrets in `NEXT_PUBLIC_*`, or claim Ably/Upstash/Cloudinary/Google were tested (see docs/PROGRESS.md).
