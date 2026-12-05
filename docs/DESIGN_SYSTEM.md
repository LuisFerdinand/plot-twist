# Design System: Midnight Arcade

The style is neo-brutalist and arcade-flavoured: dark surfaces, saturated accents, thick borders, hard offset shadows and playful stickers. It is mobile-first from 320px wide. The tokens are defined in `app/globals.css` and exposed to Tailwind through `@theme inline`.

## Colour tokens

| Token | Hex | Tailwind | Use |
| --- | --- | --- | --- |
| bg | `#100D1C` | `bg-bg` | Page background |
| surface | `#211C31` | `bg-surface` | Panels and cards |
| elevated | `#292337` | `bg-elevated` | Raised controls and dialogs |
| brand | `#9C70FF` | `bg-brand` | Brand purple, primary emphasis |
| action | `#D4FA45` | `bg-action` | Main call to action, focus ring |
| accent | `#FF70AF` | `bg-accent` | Highlights |
| info | `#58DCEB` | `bg-info` | Informational |
| reward | `#FFD166` | `bg-reward` | Scores, podium, awards |
| danger | `#FF8066` | `bg-danger` | Destructive and urgent |
| text | `#FAF9FF` | `text-fg` | Primary text |
| text-2 | `#B2ABCA` | `text-muted` | Secondary text |
| border | `#40374F` | `border-line` | Borders on dark surfaces |
| ink | `#140F22` | `text-ink` | Text on bright fills |

Bright fills always carry `text-ink`, never white. All text/background pairs used are chosen for WCAG AA contrast.

### Game accents

Each game has its own accent colour:

| Game | Token | Colour |
| --- | --- | --- |
| Truth or Dare | `game-tod` | `#9C70FF` |
| Most Likely To | `game-mlt` | `#FF70AF` |
| Who Said That? | `game-wst` | `#58DCEB` |
| Finish the Sentence | `game-fts` | `#FFD166` |
| The Impostor | `game-imp` | `#FF8066` |
| Secret Mission | `game-sm` | `#D4FA45` |

Components read the accent from `ACCENT_VAR` in `lib/games/meta.ts`.

## Typography

Fonts are loaded with `next/font` in `app/layout.tsx`:

- **Space Grotesk** (`font-display`): headings, room codes, big numbers.
- **Plus Jakarta Sans** (`font-sans`): body and UI text.
- **Space Mono** (`font-mono`): timers, codes, small labels.

## Shape and depth

- **Radius:** `--pt-radius` (1rem). Pills are used for chips.
- **Borders:** 2px black borders on bright elements; `border-line` on dark ones.
- **Shadows:** hard offset shadows only: `shadow-hard` (4px 4px 0 #000) and `shadow-hard-sm` (2px). Buttons sink into their shadow when pressed.
- **Textures:** `.pt-halftone`, `.pt-checker`, and `.pt-stroke-text` for outlined display text.
- **Animations:** `animate-float`, `animate-wiggle`, `animate-pop`, `animate-marquee`, `animate-shake`, `animate-flash`.

## Motion and accessibility

- Global `prefers-reduced-motion` CSS turns animations off. Motion components check `useReducedMotion()`. With reduced motion the wheel stays still and shows the result at the same moment as everyone else, with no ticks, shake, flash or confetti.
- Every focusable element gets a 3px `action` outline via `:focus-visible`. Dialogs trap focus. All controls work with the keyboard.
- Touch targets are at least 44px (`md` buttons are 44px tall).
- Timers and other live values use `aria-live` where they change meaningfully. Radios and checkboxes are real inputs.
- Sound is off until the first user gesture. Players can mute it (the choice is saved). The host can disable sound effects room-wide.
- Music has its own on/off switch and volume in the header's Sound dialog, saved per device. It defaults to on for the host and the TV display, and off for other phones, so a room full of phones doesn't play six copies.

## Components

**Primitives** (`components/ui`):

| Component | Notes |
| --- | --- |
| Button | Variants: action, primary, accent, info, reward, danger, surface, ghost. Sizes: sm, md, lg, xl, icon. Supports `asChild`. |
| Chip | Small pill label. |
| Dialog | Radix-based; traps focus. |
| Input | Text input. |
| Panel | Surface container. |
| Progress | Progress bar. |
| Switch | Toggle. |

**Brand** (`components/brand`): `Logo`, plus the decorative doodles.

**Game** (`components/game`):

- Party basics: room code, invite dialog with QR code, game header with phase indicator, timer.
- Animations and reveals: countdown overlay, animated wheel, mystery flip card, result reveal with vote bars, game transition.
- Inputs: anonymous submission form, voting cards with player vote grid.
- Scores and awards: score counter, leaderboard, winner podium, award card.
- Social and status: reaction picker with floating reactions, connection status.
- Secret Mission: mission card and overlay.
- Players: player avatar and card.

**States and feedback:**

- `PartyLoading`: branded loader (bobbing character, rotating flavour lines, CSS-only so it works before the animation engine loads).
- `ConnectionBanner`: appears only after 2.5s of lost connection, so mobile network blips stay silent.
- Successful moves give a 12ms haptic tick on Android (`navigator.vibrate`).

**Motion:** game components use `m` elements inside `MotionProvider` (`LazyMotion`, `domMax` loaded asynchronously). Use `m.div`, never `motion.div`, under the party, display and recap screens. Strict mode throws if you forget.

**Admin** (`components/admin`): the Control Room uses the same tokens: stat tiles with mono numerals, LED status dots, chunky tabs.

**Party screens** (`components/party`): lobby, playlist builder, settings form, avatar picker, the six game views, results and Party Complete, and the public display.

## Assets (`public/assets`)

| Folder | Contents |
| --- | --- |
| `brand/` | Logo, character hero art, wheel badge. |
| `characters/` | Six character portraits: Chaos Host, Detective, Hype Friend, Secret Keeper, Trickster, Wildcard. |
| `avatars/<character>/` | About ten expressions per character (laughing, shocked, suspicious…). Players choose a character and an expression. |
| `games/` | One cover image per game. |
| `badges/` | Award badges. |
| `stickers/` | Decorative stickers (crown, dice, fire…): 256×256 cut-outs on a transparent background. |
| `backgrounds/` | Section backgrounds (landing, lobby, wheel, voting, submission, awards). |

Generated avatars use DiceBear: an avatar value of `dice:<seed>` renders client-side.

Sounds in `public/sounds` are synthesised by `pnpm assets:sounds`: click, pop, tick, whoosh, reveal, win, buzz, join, peg (the wheel's tick) and land (the wheel's landing hit).

## Wheel and music

**The wheel** (`components/game/animated-wheel.tsx`) is the game's big moment:

- **Build-up:** the screen dims around the wheel (a spotlight), the wheel pulls back a little, then spins fast with a pulsing rim glow. The caption goes "Get ready…" → "Spinning…" → "Who's it gonna be…?".
- **Suspense:** it slows down over the last few seconds and creeps past the final segments. It stops just inside the target or right at its far edge (a near miss).
- **Ticks:** each rim peg plays a `peg` tick and flicks the pointer, so the ticking slows with the wheel. Android phones also get a light haptic tick during the creep.
- **Landing:** a white flash, a short shake, a confetti burst from the wheel, the `land` hit and a haptic buzz. The winning segment is outlined, its avatar grows and the rim glows in its colour, while the other segments dim. Players who join after the landing see the result without the celebration.
- **Smooth on phones:** the rotation is written straight to a compositor-friendly transform each frame, and React re-renders only when the caption changes.

**Music** (`lib/audio`, `hooks/use-music.ts`) is original and generated in code, so it has no licence risk and no download cost.

| Track | When | Feel |
| --- | --- | --- |
| Lobby | Lobby, between games, pauses | F major, 100 BPM: plucked arpeggios, soft pad and beat |
| Thinking | Game intro, writing and choosing phases | D dorian, 96 BPM: marimba hook over a walking pizzicato bass |
| Tense | Wheel, votes, guesses and reveals | A minor, 124 BPM: pulsing bass, ticking hats, semitone bells |
| Victory | Arriving live at the results or Party Complete | 3.6s brass fanfare stinger, then back to the lobby loop |

Tracks crossfade over about 1.4s, and sound effects duck the music for a moment. Audio suspends while the tab is hidden. With music on, the stinger replaces the `win` sound effect on Party Complete.
