"use client";
import Link from "next/link";
import { Crown, FastForward, Pause, Play, SkipForward, Square } from "lucide-react";
import { PauseBanner } from "@/components/game/pause-banner";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { ConnectionStatus } from "@/components/game/connection-status";
import { FloatingReactions, ReactionPicker } from "@/components/game/reaction-picker";
import { MissionOverlay } from "@/components/game/secret-mission-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Panel } from "@/components/ui/panel";
import { usePartyConnection } from "@/hooks/use-party-connection";
import { useSfx } from "@/hooks/use-sfx";
import { useMusicPrefs, usePartyMusic } from "@/hooks/use-music";
import { SoundMenu } from "@/components/game/sound-menu";
import { usePartyStore } from "@/stores/party-store";
import { ConnectionBanner } from "@/components/game/connection-banner";
import { GameStage } from "./game-stage";
import { PartyLoading } from "./party-loading";
import { PlaytestBots } from "./playtest-bots";
import { Lobby } from "./lobby";
import { GameResults, PartyComplete } from "./party-results";
import { GameTransition } from "@/components/game/game-transition";
import { MotionProvider } from "@/components/motion-provider";
import { usePartyActions, usePlayers, useSnapshot } from "./use-party";

export function PartyApp({ roomId }: { roomId: string }) {
  return (
    <MotionProvider>
      <PartyRoot roomId={roomId} />
    </MotionProvider>
  );
}

function PartyRoot({ roomId }: { roomId: string }) {
  usePartyConnection({ roomId });
  const snapshot = usePartyStore((s) => s.snapshot);
  const fatal = usePartyStore((s) => s.fatal);

  if (fatal) {
    return (
      <Shell>
        <Panel className="mx-auto max-w-md text-center">
          <h1 className="font-display text-3xl font-bold">{fatal.status === 404 ? "Party not found" : "You're not in this party"}</h1>
          <p className="mt-2 text-muted">{fatal.status === 404 ? "This party may have ended or the link is wrong." : "You may have been removed, or you joined on another device."}</p>
          <Button asChild className="mt-5">
            <Link href="/join">Join a party</Link>
          </Button>
        </Panel>
      </Shell>
    );
  }
  if (!snapshot) {
    return (
      <Shell>
        <PartyLoading />
      </Shell>
    );
  }
  if (!snapshot.me) {
    return (
      <Shell>
        <Panel className="mx-auto max-w-md text-center">
          <h1 className="font-display text-3xl font-bold">You&apos;ve left this party</h1>
          <Button asChild className="mt-5">
            <Link href={`/join/${snapshot.room.code}`}>Rejoin</Link>
          </Button>
        </Panel>
      </Shell>
    );
  }
  if (snapshot.room.status === "closed") {
    return (
      <Shell>
        <Panel className="mx-auto max-w-md text-center">
          <h1 className="font-display text-3xl font-bold">This party is closed</h1>
          <p className="mt-2 text-muted">The host closed the room. Thanks for playing!</p>
          <Button asChild className="mt-5">
            <Link href="/">Home</Link>
          </Button>
        </Panel>
      </Shell>
    );
  }
  return <LiveParty />;
}

function Shell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="min-h-dvh pb-28">
      <header className="sticky top-0 z-30 border-b-2 border-line bg-bg/95 sm:bg-bg/90 sm:backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-3">
          <Logo className="h-8" />
          <div className="flex items-center gap-2">{right}</div>
        </div>
      </header>
      <main id="main" className="px-3 pt-5">
        {children}
      </main>
    </div>
  );
}

function LiveParty() {
  const snap = useSnapshot();
  const { players, name } = usePlayers();
  const actions = usePartyActions();
  const sfx = useSfx(snap.room.settings.soundEffects);
  const party = snap.party;
  const me = snap.me!;
  const isHost = me.role === "host";
  const music = useMusicPrefs(isHost);
  usePartyMusic(party, music.enabled);
  usePhaseSounds(sfx.play, music.enabled);

  const missionView = snap.private?.missions ?? null;
  const showMissionOverlay = Boolean(missionView && party && party.phase !== "PARTY_COMPLETE" && party.currentGameType !== "secret-mission" && party.phase !== "GAME_INTRO");

  const right = (
    <>
      <ConnectionStatus />
      <SoundMenu music={music} sfx={{ muted: sfx.muted, toggleMute: sfx.toggleMute, roomEnabled: snap.room.settings.soundEffects }} />
      {isHost && party && party.phase !== "PARTY_COMPLETE" && <HostMenu />}
    </>
  );

  let body: React.ReactNode;
  if (!party) body = <Lobby />;
  else if (party.phase === "GAME_INTRO" && party.currentGameType)
    body = (
      <GameTransition
        type={party.currentGameType}
        index={party.index}
        total={party.playlist.length}
        deadline={party.deadline}
        paused={party.paused}
        footer={
          isHost ? (
            <Button className="mt-5" onClick={() => actions.host("next")} disabled={actions.busy || party.paused}>
              <Play /> Start now
            </Button>
          ) : null
        }
      />
    );
  else if (party.phase === "IN_GAME") body = <GameStage />;
  else if (party.phase === "GAME_RESULTS") body = <GameResults />;
  else body = <PartyComplete />;

  return (
    <Shell right={right}>
      <ConnectionBanner />
      {party?.paused && party.phase !== "PARTY_COMPLETE" && (
        <PauseBanner
          until={party.pausedUntil}
          host={isHost ? { busy: actions.busy, extend: () => void actions.host("extend-pause"), resume: () => void actions.host("resume") } : undefined}
        />
      )}
      {body}
      <FloatingReactions />
      {isHost && <PlaytestBots roomId={snap.room.id} partyOver={party?.phase === "PARTY_COMPLETE"} />}
      {party && (
        <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3">
          {showMissionOverlay && missionView && <MissionOverlay view={missionView} players={players} meId={me.id} name={name} onAction={actions.mission} busy={actions.busy} />}
          <ReactionPicker roomId={snap.room.id} />
        </div>
      )}
    </Shell>
  );
}

function HostMenu() {
  const snap = useSnapshot();
  const actions = usePartyActions();
  const [open, setOpen] = useState(false);
  const party = snap.party!;
  const run = async (t: Parameters<typeof actions.host>[0]) => {
    if (await actions.host(t)) setOpen(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="reward" size="sm" aria-label="Host controls">
          <Crown /> <span className="hidden sm:inline">Host</span>
        </Button>
      </DialogTrigger>
      <DialogContent title="Host controls" description="Everyone sees the result of these actions.">
        <div className="grid gap-2">
          {party.paused ? (
            <Button onClick={() => run("resume")} disabled={actions.busy}>
              <Play /> Resume now
            </Button>
          ) : (
            <Button variant="reward" onClick={() => run("pause")} disabled={actions.busy}>
              <Pause /> Pause for 1 minute
            </Button>
          )}
          <Button variant="info" onClick={() => run("next")} disabled={actions.busy || party.paused}>
            <FastForward /> {party.phase === "IN_GAME" ? "Skip to next phase" : "Continue"}
          </Button>
          <Button variant="surface" onClick={() => run("skip-game")} disabled={actions.busy}>
            <SkipForward /> {party.phase === "GAME_RESULTS" ? "Skip the next game" : "Skip this game"}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (confirm("End the party now and go to the final results?")) void run("end-party");
            }}
            disabled={actions.busy}
          >
            <Square /> End party
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Plays a cue on meaningful public transitions. */
function usePhaseSounds(play: (s: "whoosh" | "reveal" | "win" | "join" | "pop") => void, musicOn: boolean) {
  const snap = useSnapshot();
  const key = `${snap.party?.phase ?? "lobby"}:${snap.party?.index ?? 0}:${snap.party?.game?.phase ?? ""}:${snap.party?.game?.round ?? 0}`;
  const playerCount = snap.players.length;
  const prevKey = useRef(key);
  const prevCount = useRef(playerCount);
  useEffect(() => {
    if (prevKey.current !== key) {
      prevKey.current = key;
      const gp = snap.party?.game?.phase ?? "";
      // With music on, the music's victory stinger replaces the win jingle.
      if (snap.party?.phase === "PARTY_COMPLETE") {
        if (!musicOn) play("win");
      }
      else if (snap.party?.phase === "GAME_INTRO") play("whoosh");
      else if (gp === "RESULT_REVEAL") play("reveal");
      else play("pop");
    }
  }, [key, play, musicOn, snap.party?.phase, snap.party?.game?.phase]);
  useEffect(() => {
    if (playerCount > prevCount.current) play("join");
    prevCount.current = playerCount;
  }, [playerCount, play]);
}
