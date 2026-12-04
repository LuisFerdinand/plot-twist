"use client";
import { SecretMissionCard, VerifyRequests } from "@/components/game/secret-mission-card";
import { ResultReveal } from "@/components/game/result-reveal";
import { VoteProgress } from "@/components/game/voting-card";
import type { SmPublicView } from "@/lib/games/secret-mission";
import { usePartyActions, usePlayers, useSnapshot } from "../use-party";
import { Waiting } from "./common";

const ACCENT = "var(--pt-game-sm)";

export function SecretMissionView({ pub }: { pub: SmPublicView }) {
  const snap = useSnapshot();
  const { players, name } = usePlayers();
  const actions = usePartyActions();
  const view = snap.private?.missions ?? null;
  const summary = snap.party?.missions ?? null;
  if (pub.phase === "RESULT_REVEAL") {
    return (
      <ResultReveal title="Mission debrief" accent={ACCENT}>
        <p className="font-display text-2xl font-bold">
          {summary?.verified ?? 0} of {summary?.total ?? 0} agents completed their mission.
        </p>
        <p className="mt-2 text-sm text-muted">Agents who opt in will have their missions shown in the party recap.</p>
      </ResultReveal>
    );
  }
  return (
    <div className="space-y-4">
      <h2 className="font-display text-3xl font-bold">Your secret mission</h2>
      <p className="text-muted">Pull it off in the next {pub.minutes} minutes without anyone noticing. Then get a witness to confirm it.</p>
      {view && snap.me ? (
        <>
          <VerifyRequests requests={view.verifyRequests} name={name} onAction={actions.mission} busy={actions.busy} />
          <SecretMissionCard view={view} players={players} meId={snap.me.id} onAction={actions.mission} busy={actions.busy} />
        </>
      ) : (
        <Waiting>Missions are being handed out…</Waiting>
      )}
      {summary && <VoteProgress done={summary.verified} total={summary.total} label="missions verified" accent={ACCENT} />}
    </div>
  );
}
