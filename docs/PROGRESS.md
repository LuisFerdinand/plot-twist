# Progress

Status as of 2026-12-04.

## Verified working

These were checked against a local dev server, Neon Postgres, and the SSE realtime fallback:

- **Site:** landing, games, how-to-play, rules, sign-up and sign-in (email/password), dashboard (stats and history), profile (avatar and nickname), 404, error boundary.
- **Rooms:**
  - Create a party (presets, playlist builder, settings).
  - Lobby: ready-up, invite link and QR code, rotate invite, host transfer and kick, lock, close, playlist and settings editing.
- **Joining:** by code, by invite link, as a guest (nickname → avatar → rules and exclusions). Guests reconnect from the same browser.
- **All six games played end to end:**
  - Truth or Dare: submission, wheel, choice and card variations.
  - Most Likely To, including the tie reveal.
  - Who Said That?: consent, guesses, author reveal.
  - Finish the Sentence: ballot, results, deferred scoring.
  - The Impostor: roles, clues, vote, guess.
  - Secret Mission: peer verification, recap consent.
- **Party flow:**
  - Results between games.
  - Pause/resume, skip and end.
  - Mission overlay.
  - Party Complete (podium, awards, mission reveals, confetti), shareable recap.
- **Display:** the public display view works; invalid display tokens are rejected.
- **Presence:** connection status, heartbeat, and refresh on any request.

## Automated checks

- **Vitest:** 68 tests passing.
  - Engine unit tests for every game.
  - Scoring normalisation, missions and awards.
  - An integration test that plays full six-game parties with 3 seeds. It asserts privacy on every view, idempotent scoring and host authorisation.
- **Playwright** (`tests/e2e/party-flow.spec.ts`): a signed-in host and two guests in separate browser contexts play all six games, then the test checks the recap is privacy-safe. It passes against installed Chrome (`PW_CHANNEL=chrome`).
- **Static checks:** `tsc --noEmit` and ESLint are clean, and `next build` succeeds.

## Update 2026-12-04: free realtime, admin, bots, performance

- **Realtime is now free:** Ably and the dev-only SSE bus were removed. Clients long-poll the outbox (`/api/realtime/poll`). Verified with the Playwright full-party test (host + 2 guests, all six games) and a manual phone-viewport run.
- **Admin Control Room** (`/admin`): live stats, party inspector, service health, users, reports, Bot Lab. Verified signed in as the admin locally; non-admins get 404.
- **Bot Lab:** server-side bots joined a party, readied, and played through to Secret Mission while driven from the admin page.
- **Credentials (live checks, `pnpm services:check`):** Neon connects; Upstash answers PING with the configured token; the Cloudinary Admin API ping accepts the key + secret; Google accepts the OAuth client id + secret. These prove the credentials, not the full in-app flows below.
- **Google sign-in is blocked by configuration:** in a browser, Google returns `Error 400: redirect_uri_mismatch` for `http://localhost:3000/api/auth/callback/google`. That URI (and the production one) must be added to the OAuth client's Authorized redirect URIs.
- **Performance:** DiceBear, the QR encoder and the animation engine load on demand, and Zod no longer reaches player screens. Snapshot reads reuse the reconcile query results, and the client store shares unchanged subtrees so components skip no-op re-renders.

## Update 2026-12-04: dramatic wheel and music

- **Wheel:** a 7s spin with a wind-up, slow creep, near-miss stop, peg ticks that slow with the wheel, a dimmed background, and a landing flash, shake, confetti and winner highlight. Verified in a Truth or Dare playtest (admin → Playtest) at desktop and phone sizes. The ticks slowed from about 70ms to 670ms apart before the landing hit. The landing point is unit-tested for every player count from 1 to 20.
- **Music:** four procedural tracks rendered in a Web Worker. Verified in the same playtest: the tense loop started with each spin, the thinking loop took over for the choice, and Party Complete played the victory stinger, then the lobby loop. Music off suspends audio; turning it back on resumes the loop.
- **Not checked:** how the music sounds on real phones (iOS silent switch, Bluetooth latency), and the reduced-motion wheel (the in-app browser can't emulate the setting, so that path is only read and type-checked).

## Implemented but NOT tested

These have no credentials in the dev environment, so their code paths are written and type-checked, but have never run against the real service:

- **Upstash** rate limiting under real traffic (credentials verified; limits not load-tested).
- **Cloudinary** signed avatar upload end to end (credentials verified; no photo was uploaded).
- **Google OAuth** sign-in completing (blocked by the redirect URI mismatch above).
- The **Vercel Cron** cleanup job. The endpoint and its auth check exist; it has not been run on Vercel.

## Known gaps

- No moderation UI. Reports are stored only.
- No email verification or password reset.
- Sentry is not wired up.
- The e2e test drives game moves through each player's authenticated API session. It does not tap every in-game button, though each game's screen is rendered and checked. Browser runs covered the in-game UI manually.
- The Comedian and Creative Genius awards can imply who wrote anonymous Finish the Sentence answers. This is documented in [SECURITY.md](SECURITY.md).
