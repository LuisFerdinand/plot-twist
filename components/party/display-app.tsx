"use client";
import { useMemo } from "react";
import { MotionProvider } from "@/components/motion-provider";
import { Logo } from "@/components/brand/logo";
import { AnimatedWheel } from "@/components/game/animated-wheel";
import { ConnectionStatus } from "@/components/game/connection-status";
import { GameHeader } from "@/components/game/game-header";
import { GameTransition } from "@/components/game/game-transition";
import { QRCodeImage } from "@/components/game/invite-dialog";
import { Leaderboard, rankPlayers } from "@/components/game/leaderboard";
import { MysteryCard } from "@/components/game/mystery-card";
import { PauseBanner } from "@/components/game/pause-banner";
import { PartyAwardCard } from "@/components/game/party-award-card";
import { PlayerAvatar } from "@/components/game/player-avatar";
import { FloatingReactions } from "@/components/game/reaction-picker";
import { ResultReveal, VoteBars } from "@/components/game/result-reveal";
import { VoteProgress } from "@/components/game/voting-card";
import { WinnerPodium } from "@/components/game/winner-podium";
import { Panel } from "@/components/ui/panel";
import { usePartyConnection } from "@/hooks/use-party-connection";
import { useMusicPrefs, usePartyMusic } from "@/hooks/use-music";
import { useSfx } from "@/hooks/use-sfx";
import { SoundMenu } from "@/components/game/sound-menu";
import type { FtsPublicView } from "@/lib/games/finish-the-sentence";
import type { ImpPublicView } from "@/lib/games/impostor";
import { GAME_META, TOD_VARIATION_META } from "@/lib/games/meta";
import type { MltPublicView } from "@/lib/games/most-likely-to";
import type { GamePublicView } from "@/lib/games/registry";
import type { TodPublicView } from "@/lib/games/truth-or-dare";
import type { WstPublicView } from "@/lib/games/who-said-that";
import type { PublicPlayer } from "@/lib/server/snapshot";
import { usePartyStore } from "@/stores/party-store";
import { PromptBanner } from "./games/common";

/** Read-only TV view. It is token-authenticated and only ever receives public state. */
export function DisplayApp({ roomId, token }: { roomId: string; token: string }) {
  return (
    <MotionProvider>
      <DisplayRoot roomId={roomId} token={token} />
    </MotionProvider>
  );
}

function DisplayRoot({ roomId, token }: { roomId: string; token: string }) {
  usePartyConnection({ roomId, displayToken: token });
  const snap = usePartyStore((s) => s.snapshot);
  const fatal = usePartyStore((s) => s.fatal);
  const players = useMemo(() => snap?.players ?? [], [snap?.players]);
  const soundOn = snap?.room.settings.soundEffects ?? true;
  // The TV is the natural place for music, so it defaults to on (it starts on the first tap or key press).
  const music = useMusicPrefs(true);
  const sfx = useSfx(soundOn);
  usePartyMusic(snap?.party ?? null, music.enabled && Boolean(snap) && !fatal);

  if (fatal) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <h1 className="font-display text-4xl font-bold">Display unavailable</h1>
          <p className="mt-2 text-muted">The display link is invalid, expired, or the host turned TV mode off.</p>
        </div>
      </div>
    );
  }
  if (!snap) return <div className="min-h-dvh" aria-busy="true" />;
  const party = snap.party;

  let body: React.ReactNode;
  if (!party) {
    body = (
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <div className="text-center lg:text-left">
          <p className="font-display text-2xl font-bold text-muted">Join at</p>
          <p className="break-all font-display text-3xl font-bold text-info">{typeof window !== "undefined" ? window.location.host : ""}/join</p>
          <p className="mt-6 font-display text-2xl font-bold text-muted">Room code</p>
          <p className="font-mono text-6xl font-bold tracking-[0.2em] text-reward sm:text-8xl">{snap.room.code}</p>
          <div className="mt-6 inline-block">
            <QRCodeImage value={`/join/${snap.room.code}`} size={220} label={`QR code to join with code ${snap.room.code}`} />
          </div>
        </div>
        <Panel>
          <h2 className="font-display text-3xl font-bold">{snap.room.name}</h2>
          <p className="text-muted">
            {players.length}/{snap.room.maxPlayers} players
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-3">
            {players.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-2xl border-2 border-line bg-elevated p-2">
                <PlayerAvatar avatar={p.avatar} name="" size={44} connected={p.connected} />
                <span className="truncate font-display text-lg font-bold">{p.nickname}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    );
  } else if (party.phase === "GAME_INTRO" && party.currentGameType) {
    body = <GameTransition type={party.currentGameType} index={party.index} total={party.playlist.length} deadline={party.deadline} paused={party.paused} />;
  } else if (party.phase === "IN_GAME" && party.game) {
    const g = party.game;
    body = (
      <div className="mx-auto max-w-4xl space-y-6">
        <GameHeader type={g.type} round={g.round} totalRounds={g.totalRounds} phaseLabel={g.phase.replace(/_/g, " ").toLowerCase()} deadline={party.deadline} paused={party.paused} />
        <div key={`${g.type}:${g.round}:${g.phase}`} className="text-xl">
          <DisplayGame pub={g} players={players} sound={soundOn} />
        </div>
      </div>
    );
  } else if (party.phase === "GAME_RESULTS") {
    body = (
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-center font-display text-6xl font-bold">{party.scoringEnabled ? "Leaderboard" : "Nice one!"}</h1>
        {party.scoringEnabled && <Leaderboard ranked={rankPlayers(players, party.scores, party.lastGameScores)} />}
        {party.nextGameType && <p className="text-center font-display text-3xl font-bold text-muted">Up next: {GAME_META[party.nextGameType].name}</p>}
      </div>
    );
  } else {
    const ranked = rankPlayers(players, party.scores);
    const byId = new Map(players.map((p) => [p.id, p]));
    body = (
      <div className="mx-auto max-w-5xl space-y-8">
        <h1 className="text-center font-display text-7xl font-bold">
          That&apos;s a <span className="text-accent">wrap!</span>
        </h1>
        {party.scoringEnabled && <WinnerPodium ranked={ranked} />}
        <div className="grid gap-3 md:grid-cols-2">
          {(party.awards ?? []).map((a, i) => {
            const p = byId.get(a.playerId);
            return <PartyAwardCard key={a.key} awardKey={a.key} player={p ? { nickname: p.nickname, avatar: p.avatar } : null} index={i} />;
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh p-6 lg:p-10">
      <header className="mb-8 flex items-center justify-between">
        <Logo className="h-12" href={null} />
        <div className="flex items-center gap-3">
          <span className="font-mono text-2xl font-bold text-reward">{snap.room.code}</span>
          <ConnectionStatus />
          <SoundMenu music={music} sfx={{ muted: sfx.muted, toggleMute: sfx.toggleMute, roomEnabled: soundOn }} />
        </div>
      </header>
      <main>
        {party?.paused && party.phase !== "PARTY_COMPLETE" && <PauseBanner until={party.pausedUntil} className="max-w-4xl text-xl" />}
        {body}
      </main>
      <FloatingReactions />
    </div>
  );
}

function DisplayGame({ pub, players, sound }: { pub: GamePublicView; players: PublicPlayer[]; sound: boolean }) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string | null) => (id ? byId.get(id)?.nickname ?? "Someone who left" : "—");
  switch (pub.type) {
    case "truth-or-dare": {
      const p = pub as TodPublicView;
      const variation = p.variation ? TOD_VARIATION_META[p.variation as keyof typeof TOD_VARIATION_META] : null;
      if (p.phase === "SUBMISSION") return p.submission ? <BigProgress title="Writing truths & dares…" done={p.submission.done} total={p.submission.total} /> : null;
      if (p.phase === "SELECTION" && p.wheel) return <AnimatedWheel players={players} wheel={p.wheel} sound={sound} />;
      return (
        <div className="space-y-5 text-center">
          {variation && <p className="font-display text-3xl font-bold text-brand">{variation.name}</p>}
          {p.targets.length > 0 && <p className="font-display text-4xl font-bold">{p.targets.map((id) => name(id)).join(" & ")}</p>}
          {p.card ? <MysteryCard kind={p.card.kind} text={p.card.text} className="mx-auto max-w-sm" /> : <p className="text-muted">Choosing…</p>}
          {p.jury && <VoteProgress done={p.jury.voted} total={p.jury.total} />}
          {p.answering && <VoteProgress done={p.answering.answered} total={p.answering.total} label="answered" />}
          {p.answers.length > 0 && (
            <ul className="mx-auto max-w-2xl space-y-2 text-left">
              {p.answers.map((a, i) => (
                <li key={i} className="whitespace-pre-wrap break-words rounded-2xl border-2 border-line bg-elevated p-4">
                  {a}
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }
    case "most-likely-to": {
      const p = pub as MltPublicView;
      return (
        <div className="space-y-6">
          <PromptBanner accent="var(--pt-game-mlt)">Who&apos;s most likely to… {p.prompt}</PromptBanner>
          {p.result ? <VoteBars counts={p.result.counts} players={players} highlight={p.result.winners} accent="var(--pt-game-mlt)" /> : <VoteProgress done={p.voted} total={p.total} />}
        </div>
      );
    }
    case "who-said-that": {
      const p = pub as WstPublicView;
      if (p.phase === "SUBMISSION") return p.submitted ? <BigProgress title="Collecting facts…" done={p.submitted.done} total={p.submitted.total} /> : null;
      return (
        <div className="space-y-6">
          {p.fact && <PromptBanner accent="var(--pt-game-wst)">“{p.fact}”</PromptBanner>}
          {p.result ? (
            <ResultReveal title="It was…" accent="var(--pt-game-wst)">
              <p className="font-display text-5xl font-bold">{p.result.withdrawn ? "Withdrawn" : name(p.result.authorId)}</p>
            </ResultReveal>
          ) : (
            <VoteProgress done={p.guessed} total={p.total} label="guessed" />
          )}
        </div>
      );
    }
    case "finish-the-sentence": {
      const p = pub as FtsPublicView;
      return (
        <div className="space-y-6">
          <PromptBanner accent="var(--pt-game-fts)">{p.prompt}</PromptBanner>
          {p.phase === "ANSWERING" && <VoteProgress done={p.answered} total={p.total} label="answered" />}
          {p.phase === "VOTING" && (
            <>
              <ul className="grid gap-3 md:grid-cols-2">
                {p.ballot.map((b) => (
                  <li key={b.id} className="whitespace-pre-wrap break-words rounded-2xl border-2 border-line bg-elevated p-4">
                    {b.text}
                  </li>
                ))}
              </ul>
              <VoteProgress done={p.voted} total={p.total} />
            </>
          )}
          {p.result && (
            <ul className="space-y-2">
              {p.result.tallies.map((t) => (
                <li key={t.answerId} className={p.result!.winners.includes(t.answerId) ? "rounded-2xl border-2 border-black bg-reward p-4 text-ink" : "rounded-2xl border-2 border-line bg-elevated p-4"}>
                  <span className="font-mono font-bold">{t.votes}</span> — {t.text}
                  {p.revealAuthors && t.authorId ? <span className="opacity-70"> ({name(t.authorId)})</span> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }
    case "impostor": {
      const p = pub as ImpPublicView;
      return (
        <div className="space-y-6">
          {p.phase === "ROLE_REVEAL" && <BigProgress title="Check your phones — roles are secret!" done={p.ready} total={p.total} />}
          {p.clues.length > 0 && (
            <ul className="grid gap-2 md:grid-cols-2">
              {p.clues.map((c) => (
                <li key={c.playerId} className="rounded-2xl border-2 border-line bg-elevated p-3">
                  <strong className="font-display">{name(c.playerId)}:</strong> {c.text ?? <em className="text-muted">said it out loud</em>}
                </li>
              ))}
            </ul>
          )}
          {p.phase === "VOTING" && <VoteProgress done={p.voted} total={p.total} />}
          {p.phase === "IMPOSTOR_GUESS" && <p className="text-center font-display text-4xl font-bold">{name(p.eliminatedId)} was caught! Last chance to guess the word…</p>}
          {p.reveal && (
            <ResultReveal title={p.reveal.winner === "crew" ? "Crew wins!" : "Impostor wins!"} accent="var(--pt-game-imp)">
              <p className="font-display text-4xl font-bold">The impostor was {name(p.reveal.impostorId)}</p>
              <p className="mt-2">
                The word was <strong>{p.reveal.word}</strong>
              </p>
            </ResultReveal>
          )}
        </div>
      );
    }
    case "secret-mission":
      return <p className="text-center font-display text-4xl font-bold">Secret missions are live. Trust no one. 🕵️</p>;
  }
}

function BigProgress({ title, done, total }: { title: string; done: number; total: number }) {
  return (
    <div className="space-y-4 text-center">
      <p className="font-display text-4xl font-bold">{title}</p>
      <VoteProgress done={done} total={total} label="done" />
    </div>
  );
}
