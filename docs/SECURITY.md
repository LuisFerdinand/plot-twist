# Security & Privacy

## Trust boundaries

- **All client input is untrusted.** Every route parses its body with Zod. The engine re-validates every action against the current phase and the actor's role.
- **Identity is server-derived.** Membership comes from the Better Auth session or the hashed guest cookie. Player ids in request bodies are only ever *targets* (vote for X), and are checked against room membership.
- **Authorization**: host-only commands (start, kick, transfer, lock, settings, playlist, rotate invite, close, pause/skip/end) are checked server-side. Kicked members cannot rejoin.

## Anonymity, enforced in data

- Public and private views are explicit allowlisted projections (`publicView` / `privateView` / `lib/server/snapshot.ts`). Raw state and DB rows are never serialised to clients.
- Never exposed, to anyone including the host: authors of anonymous cards/answers, submission timestamps or order, raw ballots, roles before the reveal, other players' missions.
- Ballots are shown as aggregate counts only. Finish the Sentence ballots use opaque, shuffled ids.
- Finish the Sentence points are deferred to game end when authors are anonymous, so per-round score changes can't identify authors.
- Who Said That? authors can still submit a guess on their own fact (scoring nothing), so "who didn't guess" doesn't reveal them.
- Game state is set to `null` when the party completes. Seven days after expiry, `cleanupExpired` purges submissions, votes and roles and scrubs game state.
- The integration test (`tests/integration/full-party.test.ts`) asserts these invariants on every public and private view across full six-game parties.
- **Known trade-off:** end-of-party awards are derived from aggregate stats. "Comedian" and "Creative Genius" credit whoever wrote winning or most-voted Finish the Sentence answers. With a single anonymous round, that implies authorship of the winning answer at the very end of the party. Remove those awards from `lib/engine/awards.ts` if this matters for your audience.

## Tokens and secrets

- Guest session tokens, invite tokens and display tokens are random 24–32 bytes. Only SHA-256 hashes are used for lookup.
- Invite/display tokens are also stored AES-256-GCM encrypted (key derived from `BETTER_AUTH_SECRET`) so the host can re-display links. Hosts can revoke and rotate the invite link.
- Realtime: clients can only read events, never write them, and only on the channels `resolveChannelAccess` grants (room + their own player channel, + host channel for the host). Display tokens only get the public room channel. Event payloads are public-safe signals; clients refetch their authorised snapshot.
- Admins: `users.role = 'admin'`, set only by `pnpm admin:create` (Better Auth marks the field `input: false`). The admin console (route group `app/(admin)`, its own layout) and `/api/admin/*` re-check the role in the database on every request and return 404 to everyone else. `proxy.ts` adds two layers in front: requests without a session cookie get a real 404 before anything renders, and with `ADMIN_PATH` set the console is only reachable at that private path (`/admin` 404s). Admin pages carry `noindex`/`no-store`/`no-referrer`, have no server-rendered titles (the shell sets them after the check), and the console isn't linked from the public site. Question library writes (`/api/admin/content`) are Zod-validated, same-origin only, and built-in rows can only be disabled. The console uses the same public projection as players, so it never shows anonymous authors, ballots, roles or missions. Bot Lab bots are ordinary members flagged `is_bot` whose guest sessions never receive a cookie.
- Cloudinary: uploads are signed server-side with a fixed folder, public-id prefix, formats and size limit. The returned signature is verified before an avatar is accepted. The API secret never leaves the server.
- No secrets in `NEXT_PUBLIC_*`. `.env*` files are git-ignored except `.env.example`.

## Web hardening

- CSRF: cookie-authenticated mutations require a same-origin `Origin` header.
- Rate limits (Upstash, or an in-memory fallback): room lookup 20/min/IP (makes code enumeration impractical), join 10/min/IP, room creation 10/h/user, actions 40/10s, reactions 12/10s, reports 5/10min, uploads 10/10min. Better Auth has its own limiter.
- Room codes: 6 characters from a 31-character unambiguous alphabet, about 887M combinations, with rejection sampling.
- Security headers in `next.config.ts`: CSP (no `unsafe-eval` in production), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production.
- Player text is rendered as React text nodes only. No `dangerouslySetInnerHTML` anywhere. Text is normalised (control characters stripped, whitespace collapsed) and length-limited.
- Errors returned to clients are generic unless explicitly safe (`AppError`). Request bodies are never logged.
- Better Auth user field `avatar` is not client-writable at sign-up. Avatars change only through `/api/profile` (validated keys) or the verified upload flow.

## Content safety

Five intensities gate system content. Spicy is opt-in and labelled 18+. Players privately exclude sensitive categories. Safety skip is always free. Reports are stored with reporter, room and target; there is no review UI yet.

## Operational

- `GET /api/cron/cleanup` requires `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends it).
- `scripts/seed.mts` refuses to run when `NODE_ENV=production`. Never run destructive migrations against production data.
