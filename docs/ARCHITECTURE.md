# Architecture

Next.js 16 App Router (cacheComponents + partial prerendering), TypeScript strict, Drizzle ORM on Neon Postgres, Better Auth, long-poll realtime over Postgres (no third-party service), Upstash Redis rate limiting, and Cloudinary signed uploads. No separate backend: the API is Next.js route handlers.

```
app/                 pages (site group, party, display) + API route handlers
components/          ui primitives, brand, game components, party screens
hooks/               usePartyConnection (realtime + timers), useCountdown, useSfx, useMusic
stores/              zustand party store (snapshot, clock offset, reactions)
lib/engine/          pure, deterministic game engine (no I/O)
lib/games/           one module per game + registry + client-safe metadata
lib/server/          server-only services: rooms, party persistence, snapshot DTOs, auth, crypto
lib/realtime/        event names, channels, reactions
lib/audio/           procedural music (synth, Web Worker, player), audio unlock
lib/wheel-spin.ts    deterministic wheel choreography (shared by every client)
lib/bots/            test-bot decision policy (admin Bot Lab + `pnpm bots`)
lib/db/              Drizzle schema + client
scripts/             seed, asset cropping, sound synthesis, dev bots
tests/               unit + integration (Vitest), e2e (Playwright)
```

## The engine

Every game is a `GameModule` (`lib/engine/types.ts`) of pure functions:

- `init(ctx, config)`, `act(state, actorId, action, ctx)`, `timeout(state, ctx)`, `hostAdvance(state, ctx)`: each returns `{ state, effects }`.
- `publicView(state, ctx)` / `privateView(state, playerId, ctx)`: the **only** projections that ever leave the server.
- `ctx` carries `now`, an injectable `rng` (crypto in production, a seeded PRNG in tests), the players, settings, scoring rules, content and an id factory.

`lib/engine/party.ts` composes games into a party: playlist, intro → game → results phases, pause/resume, skip, end, score normalisation and namespacing, stats, the secret-mission overlay (`missions.ts`) and awards (`awards.ts`). Adding a game means implementing a `GameModule`, adding metadata in `lib/games/meta.ts` and registering it in `lib/games/registry.ts`. The party system needs no changes.

## Persistence

- One authoritative JSONB document per party (`party_sessions.state`) with a monotonic `version`.
- Every command runs `load → reconcile overdue timers → engine → persist` inside a transaction with an optimistic version check, retried up to 5 times on conflict (`lib/server/party-service.ts`).
- Engine effects are mirrored into normalised tables (`score_events`, `votes`, `game_submissions`, `round_participants`, `secret_roles`, `game_rounds`, `mission_assignments`, `party_awards`, `player_statistics`) with unique constraints + `ON CONFLICT DO NOTHING`, so replays are idempotent.
- Score idempotency keys are namespaced per game session (`${gameSessionId}:${key}`).

## Realtime: notify + refetch

- Mutations write events into `game_event_outbox` in the same transaction as the state change. The outbox **is** the event log: an event is visible exactly when its transaction commits, so nothing is published and nothing needs retrying.
- Events are tiny and public (name, version, id). Clients **refetch** their own authorised snapshot (`GET /api/rooms/[id]/state` = public view + their private view). Private data therefore never travels over shared channels.
- Channels: `room:{id}` (public), `player:{roomId}:{memberId}` (private nudges), `host:{id}`. `resolveChannelAccess` decides which channels a caller may read.
- **Transport: long-polling** (`GET /api/realtime/poll?roomId&since=<cursor>`). The server holds the request up to 20s, re-checking the outbox every 700ms (one indexed query on `(room_id, created_at)`), and returns as soon as a newer event exists. The cursor is the event time in integer microseconds; reads overlap it by 3s because commits can land slightly out of timestamp order, and clients de-duplicate by event id. It works on Vercel serverless (any instance can answer) and costs nothing beyond the database. Typical latency is under one second. Hidden tabs re-poll every 4s.
- The poll doubles as presence (it refreshes `lastSeenAt` at most every 10s). Reactions are short-lived outbox rows; the daily cron purges outbox rows older than a day.
- Clients de-duplicate by event id and drop snapshots older than the current version.

## Timers without a scheduler

Phase deadlines are stored in state. Clients render countdowns locally from a server clock offset (no per-second broadcasts). When a deadline passes, clients `POST /advance` with jitter. The server runs `reconcileParty`, which applies only due transitions and is idempotent. Snapshot reads also reconcile, so an idle room catches up on the next visit.

## Synced animation and audio

- **Wheel:** the server picks the Truth or Dare target and a `startAt` / `durationMs` (7s spin plus a 2.2s hold on the result). `lib/wheel-spin.ts` turns `(players, target, startAt, duration)` into a rotation curve: a short wind-up, a fast spin and a long, slowing creep. The exact stopping point inside the target is seeded from `startAt`, so every client computes the same frames and lands on the same segment at the same server time. Only the animation is client-side.
- **Music:** `lib/audio/music-synth.ts` synthesises four original tracks (lobby, thinking, tense, victory stinger) from code. Nothing is downloaded: `lib/audio/music-engine.ts` renders a track in a Web Worker the first time it is needed (about 0.1s on a laptop), then loops it with Web Audio and crossfades between tracks. `musicMood()` picks the track from the public party state. Sound effects briefly duck the music.

## Presence and host migration

`room_members.lastSeenAt` is refreshed by a 20s heartbeat and by any authenticated member request (background tabs throttle timers). A member is connected if seen within 45s. "Everyone acted" checks only wait for connected players. If the host is away for 60s, the longest-standing connected player becomes host.

## Identity

- Hosts: Better Auth sessions (cookie prefix `pt`).
- Guests: random 32-byte token in an httpOnly `pt_guest` cookie. Only its SHA-256 hash is stored.
- Membership is resolved server-side from (user id | guest session id) + room. Client-supplied player ids are never trusted.

## Decisions

- **No TanStack Query.** All server state is the single party snapshot, managed by `usePartyConnection` + zustand. A query cache would duplicate it.
- **Client-triggered advancement** instead of cron/queues: works on serverless, and the server validates every advance.
- **Single JSONB state + mirror tables**: atomic transitions with simple optimistic concurrency, plus queryable history.
- **Karma rounds** are presented publicly as Classic so the twist isn't spoiled.
- **Impostor tie** = nobody is voted out and the impostor wins.
- **Finish the Sentence** defers points to game end when authors are anonymous, so leaderboard deltas can't reveal authorship.
