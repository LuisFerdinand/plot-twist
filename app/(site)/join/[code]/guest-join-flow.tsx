"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Lock, Users } from "lucide-react";
import { useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Panel, SectionLabel } from "@/components/ui/panel";
import { AvatarPicker } from "@/components/party/avatar-picker";
import { ExclusionPicker } from "@/components/party/exclusion-picker";
import { api, ApiError } from "@/lib/client/api";
import { INTENSITY_META, type Intensity } from "@/lib/settings-meta";
import { useSession } from "@/lib/auth-client";

interface RoomSummary {
  name: string;
  code: string;
  status: string;
  players: number;
  maxPlayers: number;
  locked: boolean;
  requiresInvite: boolean;
  intensity: Intensity;
}

const NICK = /^[\p{L}\p{N} ._'!-]+$/u;
const STEPS = ["Nickname", "Avatar", "Rules"] as const;

export function GuestJoinFlow({ code, inviteToken }: { code: string | null; inviteToken: string | null }) {
  const router = useRouter();
  const { data: session } = useSession();
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [nickDraft, setNickname] = useState<string | null>(null);
  const nickname = nickDraft ?? session?.user?.name?.slice(0, 20) ?? "";
  const [avatar, setAvatar] = useState("char:hype-friend:laughing");
  const [excluded, setExcluded] = useState<string[]>([]);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  // The page stays mounted (hidden) after navigating to the party; don't come back to a stuck button.
  useLayoutEffect(() => () => setBusy(false), []);

  useEffect(() => {
    let alive = true;
    api<{ room: RoomSummary }>("/api/rooms/lookup", { body: code ? { code } : { inviteToken } })
      .then((r) => alive && setRoom(r.room))
      .catch((e) => alive && setLookupError(e instanceof ApiError ? e.message : "Couldn't reach the server."));
    return () => {
      alive = false;
    };
  }, [code, inviteToken]);

  if (lookupError) {
    return (
      <Panel className="text-center">
        <h1 className="font-display text-3xl font-bold">Hmm, no party here</h1>
        <p className="mt-2 text-muted">{lookupError}</p>
        <Button asChild className="mt-5">
          <Link href="/join">Try another code</Link>
        </Button>
      </Panel>
    );
  }
  if (!room) return <div className="h-96 animate-pulse rounded-3xl bg-surface" aria-busy="true" aria-label="Looking up party" />;

  const blocked = room.requiresInvite ? "This party is invite-only. Ask the host for the invite link." : room.locked ? "The host has locked this room." : room.players >= room.maxPlayers ? "This party is full." : null;
  const nickValid = nickname.trim().length >= 2 && nickname.trim().length <= 20 && NICK.test(nickname.trim());

  async function join() {
    setBusy(true);
    setError(undefined);
    try {
      const res = await api<{ roomId: string }>("/api/rooms/join", {
        body: { ...(code ? { code } : { inviteToken }), nickname: nickname.trim(), avatar, excludedCategories: excluded, acceptRules: true },
      });
      router.push(`/party/${res.roomId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't join. Check your connection.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Panel>
        <SectionLabel>You&apos;re invited to</SectionLabel>
        <h1 className="mt-2 break-words font-display text-4xl font-bold">{room.name}</h1>
        <div className="mt-2 flex flex-wrap gap-3 text-sm font-bold text-muted">
          <span className="font-mono text-reward">{room.code}</span>
          <span className="flex items-center gap-1">
            <Users className="size-4" /> {room.players}/{room.maxPlayers}
          </span>
          <span>
            <span aria-hidden>{INTENSITY_META[room.intensity].emoji}</span> {INTENSITY_META[room.intensity].label}
          </span>
          {room.status === "playing" && <span className="text-info">Game in progress — you&apos;ll jump in</span>}
        </div>
      </Panel>

      {blocked ? (
        <Panel className="flex items-center gap-3">
          <Lock className="size-6 shrink-0 text-danger" />
          <p>{blocked} If you were already in this party, rejoining from the same device still works.</p>
        </Panel>
      ) : null}

      <Panel>
        <ol className="mb-5 flex gap-2" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <span className={`block h-2 rounded-full border border-black ${i <= step ? "bg-action" : "bg-line"}`} />
              <span className={`mt-1 block text-xs font-bold uppercase ${i === step ? "text-fg" : "text-muted"}`} aria-current={i === step ? "step" : undefined}>
                {s}
              </span>
            </li>
          ))}
        </ol>

        {step === 0 && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (nickValid) setStep(1);
            }}
          >
            <div>
              <Label htmlFor="nickname">Pick a nickname</Label>
              <Input id="nickname" value={nickname} onChange={(e) => setNickname(e.target.value.slice(0, 20))} placeholder="PixelRae" autoComplete="nickname" autoFocus maxLength={20} />
              {nickname && !nickValid && <FieldError>2–20 letters, numbers, spaces or . _ &apos; ! -</FieldError>}
            </div>
            <Button type="submit" className="w-full" disabled={!nickValid}>
              Next <ArrowRight />
            </Button>
          </form>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <p className="font-display text-lg font-bold">Choose your look</p>
            <AvatarPicker value={avatar} onChange={setAvatar} />
            <div className="flex gap-2">
              <Button variant="surface" onClick={() => setStep(0)}>
                <ArrowLeft /> Back
              </Button>
              <Button className="flex-1" onClick={() => setStep(2)}>
                Next <ArrowRight />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <ul className="space-y-2 text-sm">
              <li>🎭 Anonymous answers stay anonymous — the server never reveals authors, not even to the host.</li>
              <li>🛟 Use the free safety skip any time. No penalties, no questions.</li>
              <li>💜 Be kind. No hateful, harassing or sexual content involving anyone who hasn&apos;t opted in.</li>
              <li>🚩 Report anything that crosses the line.</li>
            </ul>
            <ExclusionPicker value={excluded} onChange={setExcluded} />
            <label className="flex items-start gap-3 rounded-2xl border-2 border-line bg-elevated p-3">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 size-5 accent-[var(--pt-action)]" />
              <span className="text-sm">
                I agree to the{" "}
                <Link href="/rules" target="_blank" className="font-bold underline">
                  party rules
                </Link>
                .
              </span>
            </label>
            <FieldError>{error}</FieldError>
            <div className="flex gap-2">
              <Button variant="surface" onClick={() => setStep(1)}>
                <ArrowLeft /> Back
              </Button>
              <Button className="flex-1" size="lg" disabled={!accepted || busy} onClick={join}>
                {busy ? "Joining…" : "Join the party"}
              </Button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
