"use client";
import { Check, ShieldCheck, Sparkles } from "lucide-react";
import { useState } from "react";
import { AnimatedWheel } from "@/components/game/animated-wheel";
import { AnonymousSubmissionForm } from "@/components/game/anonymous-submission-form";
import { MysteryCard } from "@/components/game/mystery-card";
import { ResultReveal } from "@/components/game/result-reveal";
import { PlayerVoteGrid, VoteProgress } from "@/components/game/voting-card";
import { Button } from "@/components/ui/button";
import { ToggleChip } from "@/components/ui/chip";
import { TOD_VARIATION_META } from "@/lib/games/meta";
import type { TodPrivateView, TodPublicView } from "@/lib/games/truth-or-dare";
import { CONTENT_CATEGORIES } from "@/lib/settings-meta";
import { usePartyActions, usePlayers, useSnapshot } from "../use-party";
import { Done, PlayerChips, ReportButton, Waiting } from "./common";

const ACCENT = "var(--pt-game-tod)";
const CATEGORY_LABEL: Partial<Record<(typeof CONTENT_CATEGORIES)[number], string>> = {
  random: "Random",
  icebreaker: "Icebreaker",
  friends: "Friends",
  "what-if": "What if",
  roleplay: "Roleplay",
  food: "Food",
  music: "Music",
  romance: "Romance",
  personal: "Personal",
  embarrassing: "Embarrassing",
  physical: "Physical",
  "social-media": "Social media",
};

export function TruthOrDareView({ pub, priv }: { pub: TodPublicView; priv: TodPrivateView | null }) {
  const snap = useSnapshot();
  const { players, byId, name } = usePlayers();
  const actions = usePartyActions();
  const meId = snap.me?.id;
  const variation = pub.variation ? TOD_VARIATION_META[pub.variation as keyof typeof TOD_VARIATION_META] : null;
  const isChooser = meId && pub.targets[0] === meId;
  const isTarget = meId ? pub.targets.includes(meId) : false;
  const canSkip = (priv?.skipsLeft ?? 0) > 0;

  const banner = variation && pub.phase !== "SUBMISSION" && (
    <div className="flex items-center gap-2 rounded-2xl border-2 border-black bg-brand px-3 py-2 text-ink">
      <Sparkles className="size-5 shrink-0" />
      <p className="text-sm">
        <span className="font-display font-bold">{variation.name}</span> — {variation.blurb}
      </p>
    </div>
  );

  switch (pub.phase) {
    case "SUBMISSION":
      return <TodSubmission pub={pub} priv={priv} />;
    case "SELECTION":
      return (
        <div className="space-y-4">
          {banner}
          {pub.wheel ? <AnimatedWheel players={players} wheel={pub.wheel} sound={snap.room.settings.soundEffects} /> : <Waiting>Picking players…</Waiting>}
        </div>
      );
    case "CHOICE":
      return (
        <div className="space-y-4">
          {banner}
          <PlayerChips ids={pub.targets} byId={byId} />
          {isChooser ? (
            <div className="space-y-3">
              <p className="font-display text-2xl font-bold">Your call. Truth or dare?</p>
              <div className="grid grid-cols-2 gap-3">
                {(["truth", "dare"] as const).map((k) => (
                  <Button key={k} size="xl" variant={k === "truth" ? "info" : "accent"} disabled={actions.busy || !pub.availableKinds.includes(k)} onClick={() => actions.game({ type: "choose", kind: k })}>
                    {k}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <Waiting>{name(pub.targets[0])} is choosing truth or dare…</Waiting>
          )}
        </div>
      );
    case "PICK":
      return (
        <div className="space-y-4">
          {banner}
          {isChooser ? <p className="font-display text-2xl font-bold">Pick a card. Any card.</p> : <Waiting>{name(pub.targets[0])} is picking their poison…</Waiting>}
          <div className="grid grid-cols-3 gap-3">
            {pub.offered.map((c, i) =>
              c ? (
                <div key={i} className="space-y-2 text-center">
                  <MysteryCard
                    kind={c.kind}
                    revealed={false}
                    onClick={isChooser && !actions.busy ? () => actions.game({ type: "pick-card", index: i }) : undefined}
                    label={`Pick hidden ${c.kind} card ${i + 1}`}
                  />
                  <span className="font-display text-xs font-bold uppercase" style={{ color: c.kind === "truth" ? "var(--pt-info)" : "var(--pt-accent)" }}>
                    {c.kind}
                  </span>
                </div>
              ) : null,
            )}
          </div>
        </div>
      );
    case "JURY":
      return (
        <div className="space-y-4">
          {banner}
          {pub.card && <MysteryCard kind={pub.card.kind} text={pub.card.text} meta={pub.card.intensity} className="mx-auto max-w-xs" />}
          <p className="font-display text-xl font-bold">Who should take this card? Your vote is secret.</p>
          <PlayerVoteGrid players={players} selectedId={priv?.myJuryVote ?? null} onVote={(id) => actions.game({ type: "jury-vote", targetId: id })} locked={Boolean(priv?.myJuryVote) || actions.busy} accent={ACCENT} meId={meId} />
          {pub.jury && <VoteProgress done={pub.jury.voted} total={pub.jury.total} accent={ACCENT} />}
        </div>
      );
    case "ANSWERING":
      return (
        <div className="space-y-4">
          {banner}
          {pub.card && <MysteryCard kind={pub.card.kind} text={pub.card.text} meta={pub.card.intensity} className="mx-auto max-w-xs" />}
          {priv?.myAnswer ? (
            <Done>Answer locked in. Answers are revealed without names.</Done>
          ) : (
            <AnonymousSubmissionForm label="Your answer" maxLength={280} accent={ACCENT} onSubmit={(text) => actions.game({ type: "answer", text })} placeholder="Be honest…">
              <p className="text-xs text-muted">Don&apos;t want to answer? Just let the timer run out — no penalty.</p>
            </AnonymousSubmissionForm>
          )}
          {pub.answering && <VoteProgress done={pub.answering.answered} total={pub.answering.total} label="answered" accent={ACCENT} />}
        </div>
      );
    case "ACTIVE_ROUND": {
      const doneIds = [...pub.finished, ...pub.skipped];
      const myDone = meId ? doneIds.includes(meId) : false;
      return (
        <div className="space-y-4">
          {banner}
          <PlayerChips ids={pub.targets} byId={byId} />
          {pub.card && <MysteryCard kind={pub.card.kind} text={pub.card.text} meta={pub.card.intensity} className="mx-auto max-w-xs" />}
          {pub.card && (
            <div className="text-center">
              <ReportButton targetType="card" targetRef={pub.card.text} />
            </div>
          )}
          {isTarget && !myDone ? (
            <div className="space-y-2">
              <div className={canSkip ? "grid grid-cols-2 gap-3" : "grid"}>
                <Button size="lg" onClick={() => actions.game({ type: "finish" })} disabled={actions.busy}>
                  <Check /> Done!
                </Button>
                {canSkip && (
                  <Button size="lg" variant="surface" onClick={() => actions.game({ type: "skip" })} disabled={actions.busy}>
                    <ShieldCheck /> Safety skip
                  </Button>
                )}
              </div>
              <p className="text-center text-xs text-muted">{canSkip ? "You get one safety skip this game." : "You've used your safety skip this game."}</p>
            </div>
          ) : isTarget ? (
            <Done>Nice. Waiting for the others…</Done>
          ) : (
            <Waiting>
              {pub.targets.map((id) => name(id)).join(" & ")} {pub.targets.length > 1 ? "are" : "is"} on the spot…
            </Waiting>
          )}
        </div>
      );
    }
    case "RESULT_REVEAL":
      return (
        <div className="space-y-4">
          {banner}
          {pub.answers.length > 0 ? (
            <ResultReveal title="Anonymous answers" accent={ACCENT}>
              {pub.card && <p className="mb-3 font-display text-lg font-bold">{pub.card.text}</p>}
              <ul className="space-y-2">
                {pub.answers.map((a, i) => (
                  <li key={i} className="whitespace-pre-wrap break-words rounded-2xl border-2 border-line bg-elevated p-3">
                    {a}
                  </li>
                ))}
              </ul>
            </ResultReveal>
          ) : (
            <ResultReveal title="Round complete" accent={ACCENT}>
              {pub.finished.length > 0 && (
                <p className="font-display text-xl font-bold">
                  {pub.finished.map((id) => name(id)).join(" & ")} nailed it! 🎉
                </p>
              )}
              {pub.skipped.length > 0 && <p className="mt-1 text-muted">{pub.skipped.map((id) => name(id)).join(" & ")} used a safety skip. Totally fine.</p>}
              {pub.finished.length + pub.skipped.length === 0 && <p className="text-muted">Time&apos;s up!</p>}
            </ResultReveal>
          )}
        </div>
      );
  }
}

function TodSubmission({ pub, priv }: { pub: TodPublicView; priv: TodPrivateView | null }) {
  const actions = usePartyActions();
  const [kind, setKind] = useState<"truth" | "dare">("truth");
  const [category, setCategory] = useState<(typeof CONTENT_CATEGORIES)[number]>("random");
  const req = pub.submission?.required ?? { truth: 0, dare: 0 };
  const sub = priv?.submitted ?? { truth: 0, dare: 0 };
  const needTruth = Math.max(0, req.truth - sub.truth);
  const needDare = Math.max(0, req.dare - sub.dare);
  const finished = needTruth === 0 && needDare === 0;
  const activeKind = kind === "truth" && needTruth === 0 ? "dare" : kind === "dare" && needDare === 0 ? "truth" : kind;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-3xl font-bold">Fill the mystery pool</h2>
        <p className="mt-1 text-muted">
          Write {req.truth} truth{req.truth === 1 ? "" : "s"} and {req.dare} dare{req.dare === 1 ? "" : "s"}. Cards are shuffled with everyone else&apos;s — nobody will know they&apos;re yours.
        </p>
      </div>
      {finished ? (
        <Done>All your cards are in the pool. 🃏</Done>
      ) : (
        <div className="space-y-4 rounded-3xl border-2 border-line bg-surface p-4">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Card type">
            {(["truth", "dare"] as const).map((k) => {
              const left = k === "truth" ? needTruth : needDare;
              return (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={activeKind === k}
                  disabled={left === 0}
                  onClick={() => setKind(k)}
                  className="rounded-2xl border-2 border-black p-3 font-display font-bold uppercase text-ink disabled:opacity-40"
                  style={{ background: activeKind === k ? (k === "truth" ? "var(--pt-info)" : "var(--pt-accent)") : "var(--pt-elevated)", color: activeKind === k ? undefined : "var(--pt-fg)" }}
                >
                  {k} <span className="font-mono">({left} left)</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Category">
            {CONTENT_CATEGORIES.map((c) => (
              <ToggleChip key={c} active={category === c} onClick={() => setCategory(c)} className="min-h-9 px-3 py-1 text-xs">
                {CATEGORY_LABEL[c] ?? c}
              </ToggleChip>
            ))}
          </div>
          <AnonymousSubmissionForm
            key={activeKind}
            label={activeKind === "truth" ? "Write a truth question" : "Write a dare"}
            placeholder={activeKind === "truth" ? "What's the most…" : "Do your best impression of…"}
            minLength={3}
            maxLength={200}
            accent={ACCENT}
            submitLabel="Add to pool"
            onSubmit={(text) => actions.game({ type: "submit-card", kind: activeKind, text, category })}
          />
        </div>
      )}
      {priv && priv.myCards.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Your cards (only you can see these)</p>
          <ul className="space-y-1.5">
            {priv.myCards.map((c, i) => (
              <li key={i} className="flex gap-2 rounded-xl border-2 border-line bg-elevated p-2 text-sm">
                <span className="font-display font-bold uppercase" style={{ color: c.kind === "truth" ? "var(--pt-info)" : "var(--pt-accent)" }}>
                  {c.kind}
                </span>
                <span className="break-words">{c.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {pub.submission && <VoteProgress done={pub.submission.done} total={pub.submission.total} label="players ready" accent={ACCENT} />}
    </div>
  );
}
