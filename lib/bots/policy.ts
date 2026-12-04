/**
 * Test-bot brain. Given the snapshot a player would see, returns the next
 * command(s) a plausible player would send. Bots only ever act through the
 * same validated commands as real clients, so they exercise the real rules.
 *
 * Shared by the admin Bot Lab (server-side bots) and `pnpm bots` (HTTP bots).
 * Pure: randomness comes from the injected `rand`.
 */
import type { RoomSnapshot } from "@/lib/server/snapshot";

export type BotCommand =
  | { kind: "lobby"; body: { type: "ready"; ready: boolean } }
  | { kind: "party"; body: { scope: "game"; action: { type: string } & Record<string, unknown> } }
  | { kind: "party"; body: { scope: "mission"; action: { type: string } & Record<string, unknown> } }
  | { kind: "advance" };

export const BOT_NAMES = ["NovaKiri", "ZigZag", "Biscuit", "Moonpie", "Pixel", "Waffles", "Sprocket", "Juno"];
export const BOT_AVATARS = [
  "char:secret-keeper:laughing",
  "char:trickster:evil-grin",
  "char:wildcard:cool",
  "char:detective:suspicious",
  "char:hype-friend:cheering",
  "char:chaos-host:laughing",
];

const TRUTHS = ["what's your weirdest habit?", "who here would you call at 3am?", "what's the last lie you told?"];
const DARES = ["do your best robot dance", "talk like a pirate for one round", "narrate the room like a nature documentary"];
const ANSWERS = ["a suspiciously large sandwich", "my group chat at 2am", "an extremely confident pigeon", "the snack drawer"];
const FACTS = ["once got lost in a supermarket for two hours", "can recite every word of a cereal advert", "has never seen a single Star Wars film"];
const CLUES = ["shiny", "loud", "round", "tasty", "fast", "cold", "tiny"];

/* The game views are discriminated unions; the bot reads them loosely. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

export interface BotOptions {
  name: string;
  rand?: () => number;
  /** 0..1 chance to act on a given tick, so bots feel human (and the UI shows "waiting for…"). */
  eagerness?: number;
}

export function nextBotCommands(s: RoomSnapshot, opts: BotOptions): BotCommand[] {
  const rand = opts.rand ?? Math.random;
  const pick = <T,>(a: T[]): T => a[Math.floor(rand() * a.length)];
  const eager = opts.eagerness ?? 0.7;
  const me = s.me?.id;
  if (!me) return [];
  const everyone = s.players.map((p) => p.id);
  const others = everyone.filter((id) => id !== me);
  const out: BotCommand[] = [];

  const due = s.party ? (s.party.paused ? s.party.pausedUntil : s.party.deadline) : null;
  if (due && s.serverNow > due + 300) out.push({ kind: "advance" });

  if (!s.party) {
    if (!s.me!.ready) out.push({ kind: "lobby", body: { type: "ready", ready: true } });
    return out;
  }
  if (s.party.phase === "PARTY_COMPLETE" || s.party.paused) return out;

  const priv = s.private as Loose;
  const mv = priv?.missions;
  if (mv) {
    for (const r of mv.verifyRequests ?? []) out.push({ kind: "party", body: { scope: "mission", action: { type: "verify", claimantId: r.claimantId, approve: true } } });
    if (mv.mission?.status === "pending" && rand() < 0.1 && others.length) {
      out.push({ kind: "party", body: { scope: "mission", action: { type: "claim", witnessId: pick(others), showToWitness: true } } });
    }
  }

  const g = s.party.game as Loose;
  const p = priv?.game as Loose;
  if (s.party.phase !== "IN_GAME" || !g || !p) return out;
  if (rand() > eager) return out;
  const game = (action: { type: string } & Record<string, unknown>): BotCommand => ({ kind: "party", body: { scope: "game", action } });

  switch (g.type) {
    case "truth-or-dare": {
      if (g.phase === "SUBMISSION") {
        const req = g.submission.required;
        if (p.submitted.truth < req.truth) out.push(game({ type: "submit-card", kind: "truth", text: `${opts.name} asks: ${pick(TRUTHS)}` }));
        else if (p.submitted.dare < req.dare) out.push(game({ type: "submit-card", kind: "dare", text: `${opts.name} dares you to ${pick(DARES)}` }));
      } else if (g.phase === "CHOICE" && g.targets[0] === me) out.push(game({ type: "choose", kind: g.availableKinds[0] }));
      else if (g.phase === "PICK" && g.targets[0] === me) out.push(game({ type: "pick-card", index: 0 }));
      else if (g.phase === "JURY" && !p.myJuryVote) out.push(game({ type: "jury-vote", targetId: pick(others.length ? others : [me]) }));
      else if (g.phase === "ANSWERING" && !p.myAnswer) out.push(game({ type: "answer", text: `${opts.name} pleads the fifth, mostly.` }));
      else if (g.phase === "ACTIVE_ROUND" && g.targets.includes(me) && !g.finished.includes(me) && !g.skipped.includes(me) && rand() < 0.35) {
        out.push(game({ type: "finish" }));
      }
      break;
    }
    case "most-likely-to":
      if (g.phase === "VOTING" && !p.myVote) out.push(game({ type: "vote", targetId: pick(everyone) }));
      break;
    case "who-said-that":
      if (g.phase === "SUBMISSION" && !p.myFact) out.push(game({ type: "submit-fact", text: `I ${pick(FACTS)}.`, consent: true }));
      else if (g.phase === "GUESSING" && g.fact && !p.myGuess) out.push(game({ type: "guess", targetId: pick(everyone) }));
      break;
    case "finish-the-sentence":
      if (g.phase === "ANSWERING" && !p.myAnswer) out.push(game({ type: "answer", text: pick(ANSWERS) }));
      else if (g.phase === "VOTING" && !p.myVote) {
        const choices = (g.ballot as { id: string }[]).filter((b) => b.id !== p.myAnswerId);
        if (choices.length) out.push(game({ type: "vote", answerId: pick(choices).id }));
      }
      break;
    case "impostor":
      if (g.phase === "ROLE_REVEAL" && !p.ready) out.push(game({ type: "ready" }));
      else if (g.phase === "CLUES" && !p.myClue) out.push(game({ type: "clue", text: pick(CLUES) }));
      else if (g.phase === "VOTING" && !p.myVote && others.length) out.push(game({ type: "vote", targetId: pick(others) }));
      else if (g.phase === "IMPOSTOR_GUESS" && p.role === "impostor") out.push(game({ type: "guess-word", guess: "banana" }));
      break;
  }
  return out;
}
