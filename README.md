# Plot Twist

**Good friends. Bad decisions. Unexpected twists.**

A mobile-first multiplayer party game. A host builds a playlist of six games, friends join from their phones, and everyone plays one continuous party with shared scores, secret missions and end-of-party awards.

The games are Anonymous Truth or Dare, Most Likely To, Who Said That?, Finish the Sentence, The Impostor and Secret Mission.

The stack is Next.js 16 (App Router), TypeScript, Tailwind, Drizzle and Neon Postgres, Better Auth, Upstash, Cloudinary, Zustand and Zod. Tests use Vitest and Playwright.

## Docs

| Doc | Contents |
| --- | --- |
| [docs/PRODUCT.md](docs/PRODUCT.md) | What it is, who it's for |
| [docs/GAME_RULES.md](docs/GAME_RULES.md) | Rules, timers, scoring, awards |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Engine, persistence, realtime, timers |
| [docs/SECURITY.md](docs/SECURITY.md) | Anonymity guarantees, tokens, hardening |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Midnight Arcade tokens, components, assets |
| [docs/PROGRESS.md](docs/PROGRESS.md) | What's verified, what's untested |
| [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md) | Phases and next steps |

## Local setup

You need Node 20+, pnpm, and a Neon Postgres database (a free branch is fine).

```bash
pnpm install
cp .env.example .env.local   # fill in DATABASE_URL, BETTER_AUTH_SECRET, CRON_SECRET
pnpm db:migrate              # apply migrations in drizzle/
pnpm db:seed                 # content library + dev accounts (refuses in production)
pnpm dev
```

Open http://localhost:3000. The seed creates a dev host account: `host@plottwist.test` with password `plottwist-dev`.

Realtime needs no service at all: phones long-poll the event log in Postgres (`/api/realtime/poll`). Everything runs on free tiers (Vercel Hobby, Neon Free, Upstash Free, Cloudinary Free).

Upstash, Cloudinary and Google are optional:

| Service | Without it |
| --- | --- |
| Upstash | A memory rate limiter is used. |
| Cloudinary | Photo uploads are hidden. |
| Google | The Google button is hidden. |

See [.env.example](.env.example) for every variable.

Check every configured credential against its real service (prints status, never secrets):

```bash
pnpm services:check
```

### Admin Control Room

Create (or promote) an admin. The password is read from the environment only and never stored in a file:

```powershell
$env:ADMIN_EMAIL="you@example.com"; $env:ADMIN_PASSWORD="..."; pnpm admin:create
```

Sign in at `/sign-in`, then open the console. It has its own dashboard layout (sidebar, live KPIs with trend charts, party activity, a per-party inspector, health checks, users, reports) and isn't linked from the public site. Admins see the same public projection as players: never anonymous authors, ballots or roles.

- **Where it lives:** `/admin` by default. In production set `ADMIN_PATH` (8-64 letters, digits or dashes, e.g. `ops-7k2m9q4x`) and the console is served only at `/<ADMIN_PATH>`; `/admin` then returns 404. Anyone who isn't a signed-in admin gets the regular 404 page.
- **Questions:** the Questions page manages every truth, dare, Most Likely To statement, sentence starter and secret mission, in English and Bahasa Indonesia. Add, edit, disable or delete (built-in entries can only be disabled). *Sync built-ins* imports any missing built-in entries or translations without overwriting edits. Each party draws questions in the language its host picks in party settings.

### Playing alone with bots

- **Bot Lab** (admin console → Bot Lab): create a party, enter its code, add bots and press Run. Bots are real members that play every game through the same validated commands as phones. Your browser drives them, so this works on Vercel too.
- **CLI bots** join over HTTP as guests, against local or deployed servers:

```bash
pnpm bots <ROOM_CODE> 3 http://localhost:3000
```

### Public display

In the room settings, turn on **Public display**. Then open the display link from the invite dialog on a TV or laptop.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Next.js |
| `pnpm typecheck` | `next typegen` + `tsc --noEmit` |
| `pnpm lint` / `pnpm format` | ESLint / Prettier |
| `pnpm test` | Vitest unit + integration (needs `DATABASE_URL`) |
| `pnpm test:e2e` | Playwright; starts its own dev server on port 3002 |
| `pnpm db:generate` / `db:migrate` / `db:studio` | Drizzle Kit |
| `pnpm db:seed` | Seed content and dev accounts |
| `pnpm assets:sounds` | Regenerate the sound effects |

To run e2e tests with your installed Chrome instead of downloading Playwright browsers:

```powershell
$env:PW_CHANNEL="chrome"; pnpm test:e2e
```

## Deploying to Vercel

1. Import the repo into Vercel. The framework preset is detected.
2. Set the environment variables from `.env.example` for Production (and Preview):
   - **Required:** `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` (both set to your Vercel domain, e.g. `https://plot-twist.vercel.app`), and `CRON_SECRET`. No realtime service is needed.
   - **Strongly recommended:** `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Rate limits are per-instance without them.
   - **Optional:** Cloudinary and Google OAuth. For Google, add **both** `http://localhost:3000/api/auth/callback/google` and `https://<domain>/api/auth/callback/google` as Authorized redirect URIs on the OAuth client in Google Cloud Console.
3. Run migrations against the production database from a trusted machine: `pnpm db:migrate`. Do not run the seed in production (it refuses anyway). Game content ships in code (`lib/content/data.ts`), so production doesn't need it.
4. Create your admin against the production database: `pnpm admin:create` (with `ADMIN_EMAIL`, `ADMIN_PASSWORD` and the production `DATABASE_URL` in the environment).
5. `vercel.json` schedules `/api/cron/cleanup` daily at 04:00 UTC. Vercel sends `Authorization: Bearer $CRON_SECRET`.

Never commit `.env.local` or production credentials.
