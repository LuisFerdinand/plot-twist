"use client";
import Link from "next/link";
import { Share2, Target, Trophy } from "lucide-react";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";
import { GameTimer } from "@/components/game/game-timer";
import { Leaderboard, rankPlayers } from "@/components/game/leaderboard";
import { PartyAwardCard } from "@/components/game/party-award-card";
import { WinnerPodium } from "@/components/game/winner-podium";
import { Button } from "@/components/ui/button";
import { Panel, SectionLabel } from "@/components/ui/panel";
import { ACCENT_VAR, GAME_META } from "@/lib/games/meta";
import { usePartyActions, usePlayers, useSnapshot } from "./use-party";

export function GameResults() {
  const snap = useSnapshot();
  const { players } = usePlayers();
  const actions = usePartyActions();
  const party = snap.party!;
  const isHost = snap.me?.role === "host";
  const justPlayed = party.playlist[party.index];
  const meta = justPlayed ? GAME_META[justPlayed.gameType] : null;
  const next = party.nextGameType ? GAME_META[party.nextGameType] : null;
  const ranked = useMemo(() => rankPlayers(players, party.scores, party.lastGameScores), [players, party.scores, party.lastGameScores]);
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="text-center">
        {meta && (
          <p className="font-display text-sm font-bold uppercase tracking-widest" style={{ color: ACCENT_VAR[meta.accent] }}>
            {meta.shortName} {justPlayed?.status === "skipped" ? "skipped" : "complete"}
          </p>
        )}
        <h1 className="mt-2 font-display text-4xl font-bold">{party.scoringEnabled ? "Leaderboard" : "Nice one!"}</h1>
      </div>
      {party.scoringEnabled ? (
        <Panel>
          <Leaderboard ranked={ranked} meId={snap.me?.id} />
        </Panel>
      ) : (
        <Panel className="text-center text-muted">Scoring is off for this party — just vibes.</Panel>
      )}
      {party.missions && (
        <p className="flex items-center justify-center gap-2 text-sm font-bold text-muted">
          <Target className="size-4 text-game-sm" /> {party.missions.verified}/{party.missions.total} secret missions verified so far
        </p>
      )}
      <Panel className="flex flex-col items-center gap-3 text-center">
        {next ? (
          <>
            <p className="text-sm font-bold uppercase tracking-wide text-muted">Up next</p>
            <p className="font-display text-2xl font-bold" style={{ color: ACCENT_VAR[next.accent] }}>
              {next.name}
            </p>
          </>
        ) : (
          <p className="font-display text-2xl font-bold">Final results coming up…</p>
        )}
        <GameTimer deadline={party.deadline} paused={party.paused} />
        {isHost && (
          <Button onClick={() => actions.host("next")} disabled={actions.busy || party.paused}>
            Continue
          </Button>
        )}
      </Panel>
    </div>
  );
}

export function PartyComplete() {
  const snap = useSnapshot();
  const { players, byId } = usePlayers();
  const party = snap.party!;
  const ranked = useMemo(() => rankPlayers(players, party.scores), [players, party.scores]);
  const recapUrl = snap.partySessionId ? `/recap/${snap.partySessionId}` : null;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cancelled = false;
    void import("canvas-confetti").then(({ default: confetti }) => {
      if (cancelled) return;
      const colors = ["#9C70FF", "#D4FA45", "#FF70AF", "#58DCEB", "#FFD166"];
      confetti({ particleCount: 140, spread: 90, origin: { y: 0.6 }, colors, disableForReducedMotion: true });
      setTimeout(() => !cancelled && confetti({ particleCount: 80, angle: 60, spread: 70, origin: { x: 0 }, colors, disableForReducedMotion: true }), 400);
      setTimeout(() => !cancelled && confetti({ particleCount: 80, angle: 120, spread: 70, origin: { x: 1 }, colors, disableForReducedMotion: true }), 700);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function share() {
    if (!recapUrl) return;
    const url = new URL(recapUrl, window.location.origin).toString();
    try {
      if (typeof navigator.share === "function") await navigator.share({ title: `${snap.room.name} — Plot Twist recap`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Recap link copied");
      }
    } catch {
      /* cancelled */
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="text-center">
        <SectionLabel className="justify-center">Party complete</SectionLabel>
        <h1 className="mt-2 font-display text-5xl font-bold">
          That&apos;s a <span className="text-accent">wrap!</span>
        </h1>
      </div>
      {party.scoringEnabled && ranked.length > 0 && (
        <Panel className="pt-halftone overflow-hidden pb-0">
          <WinnerPodium ranked={ranked} />
        </Panel>
      )}
      {party.awards && party.awards.length > 0 && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 font-display text-2xl font-bold">
            <Trophy className="size-6 text-reward" /> Party awards
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {party.awards.map((a, i) => {
              const p = byId.get(a.playerId);
              return <PartyAwardCard key={a.key} awardKey={a.key} player={p ? { nickname: p.nickname, avatar: p.avatar } : null} index={i} />;
            })}
          </div>
        </section>
      )}
      {party.missionRecap.length > 0 && (
        <Panel accent="var(--pt-game-sm)">
          <h2 className="font-display text-xl font-bold">Secret missions revealed</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {party.missionRecap.map((m) => (
              <li key={m.playerId}>
                <strong className="font-display">{byId.get(m.playerId)?.nickname ?? "An agent"}:</strong> {m.text}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {party.scoringEnabled && (
        <Panel>
          <h2 className="mb-3 font-display text-xl font-bold">Final standings</h2>
          <Leaderboard ranked={ranked} meId={snap.me?.id} />
        </Panel>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        {recapUrl && (
          <>
            <Button asChild variant="accent">
              <Link href={recapUrl}>View recap</Link>
            </Button>
            <Button variant="info" onClick={share}>
              <Share2 /> Share recap
            </Button>
          </>
        )}
        <Button asChild variant="surface">
          <Link href={snap.me?.role === "host" ? "/create-party" : "/"}>{snap.me?.role === "host" ? "Host another party" : "Home"}</Link>
        </Button>
      </div>
    </div>
  );
}
