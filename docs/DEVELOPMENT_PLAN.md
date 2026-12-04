# Development Plan

The work was built in phases, and each phase was verified before the next began.

| # | Phase | Verified by |
| --- | --- | --- |
| 1 | Foundation: Next.js 16, Tailwind tokens, fonts, assets, UI primitives, layout | Build, visual check |
| 2 | Database: Drizzle schema, migrations, seed (content library and dev accounts) | `db:migrate`, `db:seed` |
| 3 | Auth: Better Auth (email, optional Google), guest cookie identity, actor resolution | Sign-in in the browser |
| 4 | Engine: party composer, scoring, missions, awards, all six game modules | Vitest unit tests |
| 5 | Server: rooms, membership, party service (optimistic versioning), snapshot DTOs, outbox, rate limits | Integration tests |
| 6 | Realtime: Ably token auth, SSE fallback, `usePartyConnection`, timer advancement | Multi-client browser run |
| 7 | Site pages: landing, games, how-to-play, rules, auth, create party, join, dashboard, profile | Browser |
| 8 | Party UI: lobby, the six game views, mission overlay, results, Party Complete, recap, public display | Browser with dev bots, Playwright |
| 9 | Hardening: CSP/headers, CSRF, privacy assertions, lint and type cleanliness | Tests, lint, `tsc` |
| 10 | Docs and deployment config | This folder, `vercel.json`, `.env.example` |

## Next up

These are in rough priority order:

1. Run against real Ably, Upstash, Cloudinary and Google credentials in a preview deployment, and fix any problems found.
2. Moderation UI for the `reports` table. Add a host-side block list.
3. Email verification and password reset (Better Auth supports both; they need an email provider).
4. Wire up Sentry (`SENTRY_DSN` is reserved).
5. Custom content packs per host (the `content_library` schema is ready).
6. More e2e coverage: reconnect, host migration, pause and resume, and real UI taps for every in-game move.
