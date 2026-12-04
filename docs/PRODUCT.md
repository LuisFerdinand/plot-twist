# Plot Twist — Product

**Good friends. Bad decisions. Unexpected twists.**

Plot Twist is a mobile-first multiplayer party game platform. A host creates a private room, friends join from their phones with a code, link or QR code (no account needed), and the group plays a playlist of party games in one continuous session with shared scores, secret missions and end-of-party awards.

## Who it's for

- **Hosts**: sign in (email/password, or Google when configured), build a playlist, control the party.
- **Guests**: join with a nickname and avatar. They reconnect automatically from the same device via a secure cookie.
- **Watchers**: an optional read-only public display (`/display/[roomId]`) for a TV at in-person parties.

## The games

| Game | Players | Scored | Anonymous |
| --- | --- | --- | --- |
| Anonymous Truth or Dare (6 round variations) | 2+ | No | Yes |
| Most Likely To | 3+ | No | Votes yes |
| Who Said That? | 3+ | Yes | **No**: authors are revealed, with explicit consent |
| Finish the Sentence | 3+ | Yes | Yes by default (host can reveal authors) |
| The Impostor | 3+ | Yes | Roles secret until the reveal |
| Secret Mission (game + party-wide overlay) | 2+ | Yes | Missions private; recap only with consent |

Full rules: [GAME_RULES.md](GAME_RULES.md).

## Core promises

1. **Anonymity is real.** It is enforced by the server's data projections, not hidden in the UI. Not even the host can see who wrote what.
2. **Safety first.** Five party intensities, per-player topic exclusions, and a free safety skip with no penalty.
3. **Nothing is lost on refresh.** All state is server-authoritative. Reloading or switching devices restores your view.
4. **Fair scoring.** Points are normalised so one long game can't dominate, and awarded idempotently.

## Party flow

Landing → Create party (host) / Join (guest) → Lobby (ready up, invite, edit playlist and settings) → for each game: intro → game → results/leaderboard → Party complete (podium, awards, mission reveals, confetti) → shareable recap.

## Out of scope for the first release

- An admin moderation UI. Reports are stored in the `reports` table.
- Email verification and password reset.
- Native apps, and custom content packs per host. The schema supports `content_library` rows; the UI does not yet.
