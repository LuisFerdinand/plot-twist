"use client";
import { Eye, Megaphone, Send, VenetianMask } from "lucide-react";
import { useState } from "react";
import { PlayerAvatar } from "@/components/game/player-avatar";
import { ResultReveal } from "@/components/game/result-reveal";
import { PlayerVoteGrid, VoteProgress } from "@/components/game/voting-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ImpPrivateView, ImpPublicView } from "@/lib/games/impostor";
import { cn } from "@/lib/utils";
import { usePartyActions, usePlayers, useSnapshot } from "../use-party";
import { Done, Waiting } from "./common";

const ACCENT = "var(--pt-game-imp)";

/** Press-and-hold to peek, so the role isn't visible to someone glancing over. */
function RoleCard({ priv }: { priv: ImpPrivateView }) {
  const [peek, setPeek] = useState(false);
  const impostor = priv.role === "impostor";
  return (
    <button
      type="button"
      className={cn(
        "relative block aspect-[4/3] w-full select-none overflow-hidden rounded-3xl border-[3px] border-black p-5 text-left text-ink shadow-[6px_6px_0_0_#000] transition-colors",
        peek ? (impostor ? "bg-danger" : "bg-info") : "pt-checker bg-elevated",
      )}
      onPointerDown={() => setPeek(true)}
      onPointerUp={() => setPeek(false)}
      onPointerLeave={() => setPeek(false)}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setPeek(true)}
      onKeyUp={() => setPeek(false)}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Press and hold to see your secret role"
    >
      {peek ? (
        <div className="flex h-full flex-col justify-between" aria-live="polite">
          <span className="font-display text-xs font-bold uppercase tracking-widest">{impostor ? "You are the" : "The secret word is"}</span>
          <span className="font-display text-4xl font-bold sm:text-5xl">{impostor ? "IMPOSTOR" : priv.word}</span>
          <span className="text-sm font-bold">
            {priv.category ? `Category: ${priv.category}` : "No category hint this time."}
            {impostor && " Blend in. Bluff your clue."}
          </span>
        </div>
      ) : (
        <div className="grid h-full place-items-center text-center text-fg">
          <div>
            <Eye className="mx-auto size-10 text-reward" />
            <p className="mt-2 font-display text-xl font-bold">Press &amp; hold to peek</p>
            <p className="text-sm text-muted">Cover your screen first!</p>
          </div>
        </div>
      )}
    </button>
  );
}

export function ImpostorView({ pub, priv }: { pub: ImpPublicView; priv: ImpPrivateView | null }) {
  const snap = useSnapshot();
  const { players, byId, name } = usePlayers();
  const actions = usePartyActions();
  const [clue, setClue] = useState("");
  const [guess, setGuess] = useState("");
  const meId = snap.me?.id;

  const clueList = pub.clues.length > 0 && (
    <ul className="space-y-1.5" aria-label="Clues">
      {pub.clues.map((c) => (
        <li key={c.playerId} className="flex items-center gap-2 rounded-2xl border-2 border-line bg-elevated p-2">
          <PlayerAvatar avatar={byId.get(c.playerId)?.avatar} name="" size={28} />
          <span className="font-display font-bold">{name(c.playerId)}:</span>
          <span className="break-words">{c.text ?? <em className="text-muted">said it out loud</em>}</span>
        </li>
      ))}
    </ul>
  );

  switch (pub.phase) {
    case "ROLE_REVEAL":
      return (
        <div className="space-y-4">
          <h2 className="font-display text-3xl font-bold">Who&apos;s faking it?</h2>
          {priv?.role ? <RoleCard priv={priv} /> : <Waiting>Dealing roles…</Waiting>}
          {priv?.ready ? (
            <Done>Ready. Waiting for everyone…</Done>
          ) : (
            <Button size="lg" className="w-full" onClick={() => actions.game({ type: "ready" })} disabled={actions.busy || !priv?.role}>
              Got it — I&apos;m ready
            </Button>
          )}
          <VoteProgress done={pub.ready} total={pub.total} label="ready" accent={ACCENT} />
        </div>
      );
    case "CLUES":
      return (
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold">Give a one-word clue</h2>
          <p className="text-sm text-muted">Say it out loud on the couch, or type it for remote players. Crew: don&apos;t say the word itself!</p>
          {priv?.role && (
            <p className="rounded-2xl border-2 border-line bg-surface p-3 text-sm">
              {priv.role === "impostor" ? (
                <span className="flex items-center gap-2 font-bold text-danger">
                  <VenetianMask className="size-5" /> You&apos;re the impostor{priv.category ? ` — category: ${priv.category}` : ""}.
                </span>
              ) : (
                <>
                  Your word: <strong className="font-display text-lg">{priv.word}</strong>
                </>
              )}
            </p>
          )}
          {priv?.myClue ? (
            <Done>Clue given.</Done>
          ) : (
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!clue.trim()) return;
                if (await actions.game({ type: "clue", text: clue.trim() })) setClue("");
              }}
            >
              <div className="flex gap-2">
                <Input value={clue} onChange={(e) => setClue(e.target.value.slice(0, 40))} placeholder="Your clue" maxLength={40} aria-label="Your clue" autoComplete="off" />
                <Button type="submit" disabled={!clue.trim() || actions.busy}>
                  <Send />
                </Button>
              </div>
              <Button type="button" variant="surface" className="w-full" onClick={() => actions.game({ type: "clue", text: null })} disabled={actions.busy}>
                <Megaphone /> I said it out loud
              </Button>
            </form>
          )}
          {clueList}
          <VoteProgress done={pub.clues.length} total={pub.total} label="clues" accent={ACCENT} />
        </div>
      );
    case "VOTING":
      return (
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold">Vote out the impostor</h2>
          {clueList}
          {priv?.myVote ? <Done>Vote cast. Fingers crossed.</Done> : null}
          <PlayerVoteGrid players={players} selectedId={priv?.myVote ?? null} onVote={(id) => actions.game({ type: "vote", targetId: id })} locked={Boolean(priv?.myVote) || actions.busy || !meId} disabledIds={meId ? [meId] : []} accent={ACCENT} meId={meId} />
          <VoteProgress done={pub.voted} total={pub.total} accent={ACCENT} />
        </div>
      );
    case "IMPOSTOR_GUESS":
      return (
        <div className="space-y-4">
          <ResultReveal title="Caught!" accent={ACCENT}>
            <div className="flex items-center gap-3">
              <PlayerAvatar avatar={byId.get(pub.eliminatedId ?? "")?.avatar} name="" size={56} />
              <p className="font-display text-2xl font-bold">{name(pub.eliminatedId)} was the impostor…</p>
            </div>
            <p className="mt-2 text-muted">…but they get one last chance: guess the secret word to steal the win.</p>
          </ResultReveal>
          {priv?.role === "impostor" ? (
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                await actions.game({ type: "guess-word", guess: guess.trim() || null });
              }}
            >
              <Input value={guess} onChange={(e) => setGuess(e.target.value.slice(0, 40))} placeholder="The secret word is…" aria-label="Your guess" autoComplete="off" />
              <div className="flex gap-2">
                <Button type="submit" disabled={!guess.trim() || actions.busy}>
                  Guess
                </Button>
                <Button type="button" variant="ghost" onClick={() => actions.game({ type: "guess-word", guess: null })} disabled={actions.busy}>
                  I give up
                </Button>
              </div>
            </form>
          ) : (
            <Waiting>The impostor is guessing the word…</Waiting>
          )}
        </div>
      );
    case "RESULT_REVEAL": {
      const r = pub.reveal;
      if (!r) return null;
      return (
        <ResultReveal title={r.winner === "crew" ? "Crew wins!" : "Impostor wins!"} accent={ACCENT}>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <PlayerAvatar avatar={byId.get(r.impostorId)?.avatar} name="" size={64} ring="var(--pt-danger)" />
              <div>
                <p className="text-xs font-bold uppercase text-muted">The impostor was</p>
                <p className="font-display text-3xl font-bold">{name(r.impostorId)}</p>
              </div>
            </div>
            <p>
              Secret word: <strong className="font-display text-xl">{r.word}</strong> <span className="text-muted">({r.category})</span>
            </p>
            {pub.eliminatedId && pub.eliminatedId !== r.impostorId && <p className="text-muted">The room voted out {name(pub.eliminatedId)} — wrong person!</p>}
            {!pub.eliminatedId && r.winner === "impostor" && <p className="text-muted">The vote was tied, so nobody was voted out. The impostor slips away.</p>}
            {r.guess !== null && (
              <p>
                Their guess: “{r.guess}” — {r.guessCorrect ? <strong className="text-action">correct! Stolen win.</strong> : <strong className="text-danger">wrong.</strong>}
              </p>
            )}
          </div>
        </ResultReveal>
      );
    }
  }
}
