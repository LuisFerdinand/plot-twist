"use client";
import { Trophy } from "lucide-react";
import { AnonymousSubmissionForm } from "@/components/game/anonymous-submission-form";
import { ResultReveal } from "@/components/game/result-reveal";
import { VoteProgress, VotingCard } from "@/components/game/voting-card";
import type { FtsPrivateView, FtsPublicView } from "@/lib/games/finish-the-sentence";
import { cn } from "@/lib/utils";
import { usePartyActions, usePlayers } from "../use-party";
import { Done, PromptBanner, ReportButton } from "./common";

const ACCENT = "var(--pt-game-fts)";

export function FinishTheSentenceView({ pub, priv }: { pub: FtsPublicView; priv: FtsPrivateView | null }) {
  const { name } = usePlayers();
  const actions = usePartyActions();
  return (
    <div className="space-y-4">
      <PromptBanner accent={ACCENT}>{pub.prompt.replace(/_+/g, "_____")}</PromptBanner>
      {pub.phase === "ANSWERING" && (
        <>
          {priv?.myAnswer ? (
            <Done>Locked in: “{priv.myAnswer}”</Done>
          ) : (
            <AnonymousSubmissionForm label="Finish the sentence" placeholder="Make us laugh…" maxLength={140} accent={ACCENT} onSubmit={(text) => actions.game({ type: "answer", text })} />
          )}
          <VoteProgress done={pub.answered} total={pub.total} label="answered" accent={ACCENT} />
        </>
      )}
      {pub.phase === "VOTING" && (
        <>
          <p className="font-display text-lg font-bold">Vote for your favourite. You can&apos;t vote for your own.</p>
          <div className="space-y-2">
            {pub.ballot.map((b) => {
              const mine = b.id === priv?.myAnswerId;
              return (
                <VotingCard
                  key={b.id}
                  selected={priv?.myVote === b.id}
                  disabled={mine || Boolean(priv?.myVote) || actions.busy}
                  onSelect={() => actions.game({ type: "vote", answerId: b.id })}
                  accent={ACCENT}
                  label={mine ? "Your answer" : `Vote for: ${b.text}`}
                >
                  <span className={cn("flex-1 whitespace-pre-wrap break-words text-lg", mine && "opacity-70")}>
                    {b.text}
                    {mine && <span className="ml-2 text-xs font-bold uppercase">(yours)</span>}
                  </span>
                </VotingCard>
              );
            })}
          </div>
          <VoteProgress done={pub.voted} total={pub.total} accent={ACCENT} />
        </>
      )}
      {pub.phase === "RESULT_REVEAL" && pub.result && (
        <ResultReveal title="Results" accent={ACCENT}>
          <ul className="space-y-2">
            {pub.result.tallies.map((t) => {
              const won = pub.result!.winners.includes(t.answerId);
              return (
                <li key={t.answerId} className={cn("rounded-2xl border-2 p-3", won ? "border-black bg-reward text-ink shadow-hard" : "border-line bg-elevated")}>
                  <div className="flex items-start gap-2">
                    {won && <Trophy className="mt-0.5 size-5 shrink-0" />}
                    <p className="flex-1 whitespace-pre-wrap break-words text-lg">{t.text}</p>
                    <span className="font-mono font-bold">{t.votes}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs font-bold opacity-80">
                    <span>{pub.revealAuthors && t.authorId ? `— ${name(t.authorId)}` : ""}</span>
                    {!won && <ReportButton targetType="answer" targetRef={t.text} />}
                  </div>
                </li>
              );
            })}
          </ul>
          {!pub.revealAuthors && <p className="mt-3 text-xs text-muted">Authors stay anonymous. Points are added at the end of the game so the scoreboard can&apos;t give anyone away.</p>}
        </ResultReveal>
      )}
    </div>
  );
}
