"use client";
import { CheckCircle2, Eye, EyeOff, RefreshCw, ShieldQuestion, Target, X } from "lucide-react";
import { AnimatePresence, m as Motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import type { MissionPrivateView } from "@/lib/engine/missions";
import type { PublicPlayer } from "@/lib/server/snapshot";
import { cn } from "@/lib/utils";
import { PlayerAvatar } from "./player-avatar";

const STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "In progress", tone: "bg-reward" },
  claimed: { label: "Awaiting witness", tone: "bg-info" },
  verified: { label: "Verified!", tone: "bg-action" },
  completed: { label: "Completed", tone: "bg-action" },
  rejected: { label: "Not confirmed — try again", tone: "bg-danger" },
  declined: { label: "Declined", tone: "bg-line" },
};

/** The player's own secret mission. Only ever rendered from their private view. */
export function SecretMissionCard({
  view,
  players,
  meId,
  onAction,
  busy,
}: {
  view: MissionPrivateView;
  players: PublicPlayer[];
  meId: string;
  onAction: (a: { type: string } & Record<string, unknown>) => Promise<boolean>;
  busy?: boolean;
}) {
  const [hidden, setHidden] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [witness, setWitness] = useState<string | null>(null);
  const [showToWitness, setShowToWitness] = useState(false);
  const m = view.mission;
  if (!m) return null;
  const st = STATUS[m.status] ?? STATUS.pending;
  const open = m.status === "pending" || m.status === "rejected";
  const others = players.filter((p) => p.id !== meId);

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl border-[3px] border-black bg-game-sm p-5 text-ink shadow-hard">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-widest">
            <Target className="size-4" /> Top secret
          </span>
          <span className={cn("rounded-full border-2 border-black px-2.5 py-0.5 font-display text-[11px] font-bold uppercase", st.tone)}>{st.label}</span>
        </div>
        <button type="button" onClick={() => setHidden((h) => !h)} className="mt-4 block w-full text-left" aria-label={hidden ? "Reveal my mission" : "Hide my mission"}>
          <p className={cn("min-h-16 font-display text-2xl font-bold leading-tight transition-[filter]", hidden && "select-none blur-md")} aria-hidden={hidden}>
            {m.text}
          </p>
          <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase">
            {hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />} {hidden ? "Tap to peek (cover your screen!)" : "Tap to hide"}
          </span>
        </button>
      </div>

      {open && !claiming && (
        <div className="grid gap-2 sm:grid-cols-3">
          <Button onClick={() => (view.verification === "honor" ? onAction({ type: "claim", witnessId: null, showToWitness: false }) : setClaiming(true))} disabled={busy}>
            <CheckCircle2 /> I did it
          </Button>
          <Button variant="surface" onClick={() => onAction({ type: "replace" })} disabled={busy || m.replacementsLeft <= 0}>
            <RefreshCw /> New one ({m.replacementsLeft})
          </Button>
          <Button variant="ghost" onClick={() => onAction({ type: "decline" })} disabled={busy}>
            <X /> Decline
          </Button>
        </div>
      )}

      <AnimatePresence>
        {claiming && open && (
          <Motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3 rounded-3xl border-2 border-line bg-surface p-4">
            <p className="font-display font-bold">Who saw you do it?</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {others.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setWitness(p.id)}
                  aria-pressed={witness === p.id}
                  className={cn("flex items-center gap-2 rounded-2xl border-2 p-2", witness === p.id ? "border-black bg-action text-ink" : "border-line bg-elevated")}
                >
                  <PlayerAvatar avatar={p.avatar} name="" size={32} />
                  <span className="truncate font-display font-bold">{p.nickname}</span>
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>Show my mission text to the witness</span>
              <Switch checked={showToWitness} onCheckedChange={setShowToWitness} />
            </label>
            <div className="flex gap-2">
              <Button
                disabled={!witness || busy}
                onClick={async () => {
                  if (await onAction({ type: "claim", witnessId: witness, showToWitness })) setClaiming(false);
                }}
              >
                Ask to verify
              </Button>
              <Button variant="ghost" onClick={() => setClaiming(false)}>
                Cancel
              </Button>
            </div>
          </Motion.div>
        )}
      </AnimatePresence>

      {(m.status === "verified" || m.status === "completed") && (
        <label className="flex items-center justify-between gap-3 rounded-2xl border-2 border-line bg-surface p-3 text-sm">
          <span>Share this mission in the party recap</span>
          <Switch checked={m.shareInRecap} onCheckedChange={(v) => onAction({ type: "recap-consent", share: v })} disabled={busy} />
        </label>
      )}
    </div>
  );
}

/** Witness requests: someone says you saw them complete their mission. */
export function VerifyRequests({
  requests,
  name,
  onAction,
  busy,
}: {
  requests: MissionPrivateView["verifyRequests"];
  name: (id: string) => string;
  onAction: (a: { type: string } & Record<string, unknown>) => Promise<boolean>;
  busy?: boolean;
}) {
  if (!requests.length) return null;
  return (
    <div className="space-y-2">
      {requests.map((r) => (
        <div key={r.claimantId} className="rounded-2xl border-2 border-info bg-info/10 p-3">
          <p className="flex items-center gap-2 font-display font-bold">
            <ShieldQuestion className="size-5 text-info" /> {name(r.claimantId)} says you witnessed their secret mission.
          </p>
          {r.missionText && <p className="mt-1 text-sm">Mission: “{r.missionText}”</p>}
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={() => onAction({ type: "verify", claimantId: r.claimantId, approve: true })} disabled={busy}>
              Confirm
            </Button>
            <Button size="sm" variant="surface" onClick={() => onAction({ type: "verify", claimantId: r.claimantId, approve: false })} disabled={busy}>
              Didn&apos;t see it
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Floating mission button + drawer for the party-wide overlay. */
export function MissionOverlay({
  view,
  players,
  meId,
  name,
  onAction,
  busy,
}: {
  view: MissionPrivateView;
  players: PublicPlayer[];
  meId: string;
  name: (id: string) => string;
  onAction: (a: { type: string } & Record<string, unknown>) => Promise<boolean>;
  busy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pending = view.verifyRequests.length;
  if (!view.mission && !pending) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative grid size-12 place-items-center rounded-full border-2 border-black bg-game-sm text-ink shadow-hard"
        aria-label={pending ? `Secret mission — ${pending} verification request${pending > 1 ? "s" : ""}` : "Secret mission"}
      >
        <Target className="size-6" />
        {pending > 0 && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full border-2 border-black bg-danger font-mono text-[10px] font-bold">{pending}</span>}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Secret mission" description="Complete it before the party ends without getting caught.">
          <div className="space-y-4">
            <VerifyRequests requests={view.verifyRequests} name={name} onAction={onAction} busy={busy} />
            <SecretMissionCard view={view} players={players} meId={meId} onAction={onAction} busy={busy} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
