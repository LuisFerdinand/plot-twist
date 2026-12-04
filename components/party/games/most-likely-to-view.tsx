"use client";
import { PlayerAvatar } from "@/components/game/player-avatar";
import { ResultReveal, VoteBars } from "@/components/game/result-reveal";
import { PlayerVoteGrid, VoteProgress } from "@/components/game/voting-card";
import type { MltPrivateView, MltPublicView } from "@/lib/games/most-likely-to";
import { usePartyActions, usePlayers, useSnapshot } from "../use-party";
import { Done, PromptBanner } from "./common";

const ACCENT = "var(--pt-game-mlt)";

export function MostLikelyToView({ pub, priv }: { pub: MltPublicView; priv: MltPrivateView | null }) {
  const snap = useSnapshot();
  const { players, byId } = usePlayers();
  const actions = usePartyActions();
  const meId = snap.me?.id;
  return (
    <div className="space-y-4">
      <p className="font-display text-sm font-bold uppercase tracking-widest" style={{ color: ACCENT }}>
        Who&apos;s most likely to…
      </p>
      <PromptBanner accent={ACCENT}>{pub.prompt}</PromptBanner>
      {pub.phase === "VOTING" ? (
        <>
          {priv?.myVote ? <Done>Vote locked in. Only the totals will be shown.</Done> : <p className="font-display text-lg font-bold">Tap a friend. Votes are secret.</p>}
          <PlayerVoteGrid
            players={players}
            selectedId={priv?.myVote ?? null}
            onVote={(id) => actions.game({ type: "vote", targetId: id })}
            locked={Boolean(priv?.myVote) || actions.busy || !meId}
            disabledIds={pub.allowSelfVote || !meId ? [] : [meId]}
            accent={ACCENT}
            meId={meId}
          />
          <VoteProgress done={pub.voted} total={pub.total} accent={ACCENT} />
        </>
      ) : (
        pub.result && (
          <ResultReveal title="The people have spoken" accent={ACCENT}>
            {pub.result.winners.length > 0 ? (
              <div className="mb-4 flex flex-wrap items-center gap-3">
                {pub.result.winners.map((id) => (
                  <span key={id} className="flex items-center gap-2">
                    <PlayerAvatar avatar={byId.get(id)?.avatar} name="" size={56} ring="var(--pt-reward)" />
                    <span className="font-display text-2xl font-bold">{byId.get(id)?.nickname ?? "Someone who left"}</span>
                  </span>
                ))}
                {pub.result.winners.length > 1 && <span className="text-sm font-bold text-muted">It&apos;s a tie!</span>}
              </div>
            ) : (
              <p className="mb-3 text-muted">Nobody voted this round.</p>
            )}
            <VoteBars counts={pub.result.counts} players={players} highlight={pub.result.winners} accent={ACCENT} />
          </ResultReveal>
        )
      )}
    </div>
  );
}
