"use client";
import { Info, Undo2 } from "lucide-react";
import { useState } from "react";
import { PlayerAvatar } from "@/components/game/player-avatar";
import { ResultReveal, VoteBars } from "@/components/game/result-reveal";
import { PlayerVoteGrid, VoteProgress } from "@/components/game/voting-card";
import { AnonymousSubmissionForm } from "@/components/game/anonymous-submission-form";
import { Button } from "@/components/ui/button";
import type { WstPrivateView, WstPublicView } from "@/lib/games/who-said-that";
import { usePartyActions, usePlayers, useSnapshot } from "../use-party";
import { Done, PromptBanner } from "./common";

const ACCENT = "var(--pt-game-wst)";

export function WhoSaidThatView({ pub, priv }: { pub: WstPublicView; priv: WstPrivateView | null }) {
  const snap = useSnapshot();
  const { players, byId, name } = usePlayers();
  const actions = usePartyActions();
  const [consent, setConsent] = useState(false);
  const meId = snap.me?.id;

  if (pub.phase === "SUBMISSION") {
    return (
      <div className="space-y-4">
        <h2 className="font-display text-3xl font-bold">Tell us something surprising</h2>
        <div className="flex gap-2 rounded-2xl border-2 border-info/60 bg-info/10 p-3 text-sm">
          <Info className="size-5 shrink-0 text-info" />
          <p>
            <strong>Heads up:</strong> in this game your name is revealed after everyone guesses. Only share what you&apos;re happy for the room to know. You can withdraw your fact until it&apos;s shown.
          </p>
        </div>
        {priv?.myFact ? (
          <div className="space-y-2">
            <Done>Your fact is in: “{priv.myFact}”</Done>
            <Button variant="surface" size="sm" onClick={() => actions.game({ type: "withdraw" })} disabled={actions.busy}>
              <Undo2 /> Withdraw my fact
            </Button>
          </div>
        ) : (
          <AnonymousSubmissionForm
            label="Your fact or story"
            placeholder="I once accidentally…"
            minLength={5}
            maxLength={240}
            anonymous={false}
            accent={ACCENT}
            disabled={!consent}
            onSubmit={(text) => actions.game({ type: "submit-fact", text, consent: true })}
          >
            <label className="flex items-start gap-3 rounded-2xl border-2 border-line bg-surface p-3 text-sm">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 accent-[var(--pt-info)]" />
              <span>I understand my name will be revealed with this fact after the guessing round.</span>
            </label>
          </AnonymousSubmissionForm>
        )}
        {pub.submitted && <VoteProgress done={pub.submitted.done} total={pub.submitted.total} label="submitted" accent={ACCENT} />}
      </div>
    );
  }

  if (pub.phase === "GUESSING") {
    return (
      <div className="space-y-4">
        <p className="font-display text-sm font-bold uppercase tracking-widest" style={{ color: ACCENT }}>
          Who said that?
        </p>
        {pub.fact ? <PromptBanner accent={ACCENT}>“{pub.fact}”</PromptBanner> : <Done>This fact was withdrawn. Moving on…</Done>}
        {priv?.isMyFact && <p className="rounded-2xl border-2 border-reward/60 bg-reward/10 p-3 text-sm font-bold">This one&apos;s yours. 🤫 Make a guess anyway so nobody can tell — you won&apos;t score for it.</p>}
        {pub.fact && (
          <>
            <PlayerVoteGrid players={players} selectedId={priv?.myGuess ?? null} onVote={(id) => actions.game({ type: "guess", targetId: id })} locked={Boolean(priv?.myGuess) || actions.busy || !meId} accent={ACCENT} meId={meId} />
            <VoteProgress done={pub.guessed} total={pub.total} label="guessed" accent={ACCENT} />
          </>
        )}
      </div>
    );
  }

  const r = pub.result;
  return (
    <ResultReveal title={r?.withdrawn ? "Withdrawn" : "It was…"} accent={ACCENT}>
      {r && !r.withdrawn && r.authorId ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <PlayerAvatar avatar={byId.get(r.authorId)?.avatar} name="" size={64} ring="var(--pt-reward)" />
            <span className="font-display text-3xl font-bold">{name(r.authorId)}!</span>
          </div>
          <p className="text-sm text-muted">
            {r.correct.length ? `${r.correct.map((id) => name(id)).join(", ")} guessed right.` : "Nobody guessed it. Sneaky."}
          </p>
          <VoteBars counts={r.counts} players={players} highlight={[r.authorId]} accent={ACCENT} />
        </div>
      ) : (
        <p className="text-muted">The author withdrew this one. No points either way.</p>
      )}
    </ResultReveal>
  );
}
