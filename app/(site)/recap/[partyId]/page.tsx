import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Leaderboard } from "@/components/game/leaderboard";
import { MotionProvider } from "@/components/motion-provider";
import { rankPlayers } from "@/lib/ranking";
import { PartyAwardCard } from "@/components/game/party-award-card";
import { WinnerPodium } from "@/components/game/winner-podium";
import { Button } from "@/components/ui/button";
import { Panel, SectionLabel } from "@/components/ui/panel";
import { ACCENT_VAR, GAME_META } from "@/lib/games/meta";
import { getRecap } from "@/lib/server/snapshot";

export const metadata: Metadata = { title: "Party recap", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Privacy-safe recap: nicknames, final scores, awards, games played and only
 * the secret missions whose owners opted in. No answers, votes or authorship.
 */
async function Recap({ params }: { params: Promise<{ partyId: string }> }) {
  const { partyId } = await params;
  if (!UUID.test(partyId)) notFound();
  const recap = await getRecap(partyId);
  if (!recap) notFound();
  const ranked = rankPlayers(recap.players, Object.fromEntries(recap.players.map((p) => [p.id, p.score])));
  const byId = new Map(recap.players.map((p) => [p.id, p]));
  const hasScores = recap.players.some((p) => p.score > 0);
  return (
    <>
      <SectionLabel>Party recap</SectionLabel>
      <h1 className="mt-3 break-words font-display text-5xl font-bold">{recap.partyName}</h1>
      {recap.completedAt && <p className="mt-1 text-muted">{new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(new Date(recap.completedAt))}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {recap.games.map((g, i) => (
          <span key={`${g}-${i}`} className="rounded-full border-2 border-black px-3 py-1 font-display text-xs font-bold uppercase text-ink" style={{ background: ACCENT_VAR[GAME_META[g as keyof typeof GAME_META]?.accent ?? "tod"] }}>
            {GAME_META[g as keyof typeof GAME_META]?.shortName ?? g}
          </span>
        ))}
      </div>
      {hasScores && (
        <Panel className="pt-halftone mt-8 overflow-hidden pb-0">
          <WinnerPodium ranked={ranked} />
        </Panel>
      )}
      {recap.awards.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-display text-2xl font-bold">Awards</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {recap.awards.map((a, i) => {
              const p = byId.get(a.playerId);
              return <PartyAwardCard key={a.key} awardKey={a.key} player={p ? { nickname: p.nickname, avatar: p.avatar } : null} index={i} />;
            })}
          </div>
        </section>
      )}
      {recap.missions.length > 0 && (
        <Panel accent="var(--pt-game-sm)" className="mt-8">
          <h2 className="font-display text-xl font-bold">Secret missions</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {recap.missions.map((m) => (
              <li key={m.playerId}>
                <strong className="font-display">{byId.get(m.playerId)?.nickname ?? "An agent"}:</strong> {m.text}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {hasScores && (
        <Panel className="mt-8">
          <h2 className="mb-3 font-display text-xl font-bold">Final standings</h2>
          <Leaderboard ranked={ranked} />
        </Panel>
      )}
      <div className="mt-10 text-center">
        <Button asChild size="lg">
          <Link href="/create-party">Host your own party</Link>
        </Button>
      </div>
    </>
  );
}

export default function RecapPage({ params }: PageProps<"/recap/[partyId]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-surface" />}>
        <MotionProvider>
          <Recap params={params} />
        </MotionProvider>
      </Suspense>
    </div>
  );
}
