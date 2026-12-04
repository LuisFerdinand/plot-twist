"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Crown, DoorOpen, Lock, LockOpen, MoreVertical, Pencil, Play, QrCode, Settings2, ListMusic, UserX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { InviteDialog, QRCodeImage } from "@/components/game/invite-dialog";
import { PartyRoomCode } from "@/components/game/party-room-code";
import { PlayerCard, PlayerGrid } from "@/components/game/player-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Panel, SectionLabel } from "@/components/ui/panel";
import { ACCENT_VAR, GAME_META } from "@/lib/games/meta";
import type { RoomSettings } from "@/lib/engine/settings";
import { INTENSITY_META } from "@/lib/settings-meta";
import type { PublicPlayer } from "@/lib/server/snapshot";
import { AvatarPicker } from "./avatar-picker";
import { ExclusionPicker } from "./exclusion-picker";
import { draftFromPlaylist, estimateTotal, PlaylistBuilder, toPlaylistInput, type PlaylistDraftItem } from "./playlist-builder";
import { SettingsForm } from "./settings-form";
import { usePartyActions, useSnapshot } from "./use-party";

export function Lobby() {
  const snap = useSnapshot();
  const actions = usePartyActions();
  const router = useRouter();
  const me = snap.me!;
  const isHost = me.role === "host";
  const players = snap.players;
  const readyCount = players.filter((p) => p.ready).length;
  const canStart = players.length >= 2 && snap.playlist.length > 0;
  const minutes = snap.playlist.reduce((n, p) => n + p.estimatedMinutes, 0);

  return (
    <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div className="space-y-5">
        <Panel className="relative overflow-hidden">
          <Image src="/assets/backgrounds/lobby.webp" alt="" fill loading="eager" sizes="(max-width: 1024px) 100vw, 600px" className="object-cover opacity-25" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <SectionLabel>Lobby</SectionLabel>
              <h1 className="mt-2 break-words font-display text-4xl font-bold">{snap.room.name}</h1>
              <p className="mt-1 text-sm text-muted">
                <span aria-hidden>{INTENSITY_META[snap.room.settings.intensity].emoji}</span> {INTENSITY_META[snap.room.settings.intensity].label} vibe · ~{minutes} min
                {snap.room.locked && " · Locked"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PartyRoomCode code={snap.room.code} />
              {isHost ? (
                <InviteDialog code={snap.room.code} inviteUrl={snap.host?.inviteUrl ?? null} displayUrl={snap.room.settings.publicDisplay ? snap.host?.displayUrl ?? null : null} partyName={snap.room.name} onRotate={async () => void (await actions.lobby({ type: "rotate-invite" }))}>
                  <Button variant="info">
                    <QrCode /> Invite
                  </Button>
                </InviteDialog>
              ) : (
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="info">
                      <QrCode /> QR
                    </Button>
                  </DialogTrigger>
                  <DialogContent title="Scan to join" description={`Or enter code ${snap.room.code} at /join`}>
                    <div className="grid place-items-center">
                      <QRCodeImage value={`/join/${snap.room.code}`} label={`QR code to join with room code ${snap.room.code}`} />
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          </div>
        </Panel>

        <Panel>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">
              Players <span className="font-mono text-muted">{players.length}/{snap.room.maxPlayers}</span>
            </h2>
            <span className="text-sm font-bold text-muted">{readyCount} ready</span>
          </div>
          <PlayerGrid
            players={players}
            meId={me.id}
            render={(p) => <PlayerCard player={p} isMe={p.id === me.id} trailing={isHost && p.id !== me.id ? <HostPlayerMenu player={p} /> : null} />}
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant={me.ready ? "surface" : "action"} onClick={() => actions.lobby({ type: "ready", ready: !me.ready })} disabled={actions.busy}>
              {me.ready ? "Not ready" : "I'm ready!"}
            </Button>
            <ProfileDialog />
            {!isHost && (
              <Button
                variant="ghost"
                onClick={async () => {
                  if (!confirm("Leave this party?")) return;
                  if (await actions.lobby({ type: "leave" })) router.push("/");
                }}
              >
                <DoorOpen /> Leave
              </Button>
            )}
          </div>
        </Panel>
      </div>

      <div className="space-y-5">
        <Panel>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Playlist</h2>
            {isHost && <PlaylistDialog />}
          </div>
          <ol className="space-y-2">
            {snap.playlist.map((p, i) => {
              const meta = GAME_META[p.gameType];
              return (
                <li key={p.id} className="flex items-center gap-3 rounded-2xl border-2 border-line bg-elevated p-2">
                  <Image src={meta.cover} alt="" width={44} height={44} className="size-11 rounded-xl border-2 border-black object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display font-bold" style={{ color: ACCENT_VAR[meta.accent] }}>
                      {i + 1}. {meta.shortName}
                    </p>
                    <p className="text-xs text-muted">
                      {p.gameType === "secret-mission" ? `${Number(p.config.minutes ?? 6)} min` : `${p.rounds} round${p.rounds === 1 ? "" : "s"}`} · ~{p.estimatedMinutes} min
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Panel>

        {isHost ? (
          <Panel accent="var(--pt-action)" className="space-y-3">
            <h2 className="font-display text-xl font-bold">Host controls</h2>
            <Button size="lg" className="w-full" onClick={() => actions.start()} disabled={!canStart || actions.busy}>
              <Play /> Start the party
            </Button>
            {!canStart && <p className="text-sm text-muted">{players.length < 2 ? "Waiting for at least one more player…" : "Add a game to the playlist."}</p>}
            {readyCount < players.length && canStart && <p className="text-xs text-muted">Not everyone is ready — you can still start.</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="surface" size="sm" onClick={() => actions.lobby({ type: "lock", locked: !snap.room.locked })} disabled={actions.busy}>
                {snap.room.locked ? <LockOpen /> : <Lock />} {snap.room.locked ? "Unlock" : "Lock room"}
              </Button>
              <SettingsDialog />
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-danger"
              onClick={async () => {
                if (!confirm("Close this party for everyone?")) return;
                if (await actions.lobby({ type: "close" })) router.push("/dashboard");
              }}
            >
              Close party
            </Button>
          </Panel>
        ) : (
          <Panel className="text-center">
            <p className="font-display text-lg font-bold">Waiting for the host to start…</p>
            <p className="mt-1 text-sm text-muted">Hit “I&apos;m ready” so they know you&apos;re set.</p>
          </Panel>
        )}
      </div>
    </div>
  );
}

function HostPlayerMenu({ player }: { player: PublicPlayer }) {
  const actions = usePartyActions();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Manage ${player.nickname}`}>
          <MoreVertical />
        </Button>
      </DialogTrigger>
      <DialogContent title={player.nickname} description="Host actions">
        <div className="grid gap-2">
          <Button
            variant="reward"
            onClick={async () => {
              if (!confirm(`Make ${player.nickname} the host? You'll become a regular player.`)) return;
              if (await actions.lobby({ type: "transfer-host", memberId: player.id })) setOpen(false);
            }}
          >
            <Crown /> Make host
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (!confirm(`Remove ${player.nickname} from the party? They won't be able to rejoin.`)) return;
              if (await actions.lobby({ type: "kick", memberId: player.id })) {
                toast.success(`${player.nickname} was removed.`);
                setOpen(false);
              }
            }}
          >
            <UserX /> Remove from party
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ProfileDialog() {
  const snap = useSnapshot();
  const actions = usePartyActions();
  const me = snap.me!;
  const [open, setOpen] = useState(false);
  const [nickname, setNickname] = useState(me.nickname);
  const [avatar, setAvatar] = useState(me.avatar);
  const [excluded, setExcluded] = useState<string[]>(me.excludedCategories);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setNickname(me.nickname);
          setAvatar(me.avatar);
          setExcluded(me.excludedCategories);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="surface">
          <Pencil /> Edit me
        </Button>
      </DialogTrigger>
      <DialogContent title="Your profile" description="Changes apply to this party.">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await actions.lobby({ type: "profile", nickname: nickname.trim(), ...(avatar.startsWith("cld:") ? {} : { avatar }), excludedCategories: excluded });
            if (ok) setOpen(false);
          }}
        >
          <div>
            <Label htmlFor="nick">Nickname</Label>
            <Input id="nick" value={nickname} onChange={(e) => setNickname(e.target.value.slice(0, 20))} minLength={2} maxLength={20} />
          </div>
          <AvatarPicker value={avatar} onChange={setAvatar} />
          <ExclusionPicker value={excluded} onChange={setExcluded} />
          <Button type="submit" disabled={actions.busy || nickname.trim().length < 2}>
            Save
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PlaylistDialog() {
  const snap = useSnapshot();
  const actions = usePartyActions();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PlaylistDraftItem[]>([]);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setItems(draftFromPlaylist(snap.playlist));
      }}
    >
      <DialogTrigger asChild>
        <Button variant="surface" size="sm">
          <ListMusic /> Edit
        </Button>
      </DialogTrigger>
      <DialogContent title="Edit playlist" description={`About ${estimateTotal(items)} minutes`} className="sm:max-w-2xl">
        <PlaylistBuilder items={items} onChange={setItems} />
        <Button
          className="mt-4"
          disabled={!items.length || actions.busy}
          onClick={async () => {
            if (await actions.lobby({ type: "playlist", playlist: toPlaylistInput(items) })) setOpen(false);
          }}
        >
          Save playlist
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function SettingsDialog() {
  const snap = useSnapshot();
  const actions = usePartyActions();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<RoomSettings>(snap.room.settings);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setSettings(snap.room.settings);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="surface" size="sm">
          <Settings2 /> Settings
        </Button>
      </DialogTrigger>
      <DialogContent title="Party settings">
        <SettingsForm value={settings} onChange={setSettings} />
        <Button
          className="mt-4"
          disabled={actions.busy || settings.partyName.trim().length < 2}
          onClick={async () => {
            if (await actions.lobby({ type: "settings", settings })) setOpen(false);
          }}
        >
          Save settings
        </Button>
      </DialogContent>
    </Dialog>
  );
}
