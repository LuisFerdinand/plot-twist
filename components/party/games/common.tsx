"use client";
import { Flag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { PlayerAvatar } from "@/components/game/player-avatar";
import type { PublicPlayer } from "@/lib/server/snapshot";
import { usePartyActions } from "../use-party";

export function Waiting({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-line p-4 text-muted" role="status">
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-2 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 120}ms` }} />
        ))}
      </span>
      <span className="font-bold">{children}</span>
    </div>
  );
}

export function Done({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border-2 border-action/60 bg-action/10 p-4 font-display font-bold text-action">{children}</div>;
}

export function PlayerChips({ ids, byId }: { ids: string[]; byId: Map<string, PublicPlayer> }) {
  return (
    <div className="flex flex-wrap gap-2">
      {ids.map((id) => {
        const p = byId.get(id);
        return (
          <span key={id} className="inline-flex items-center gap-2 rounded-full border-2 border-black bg-elevated py-1 pl-1 pr-3 font-display font-bold">
            <PlayerAvatar avatar={p?.avatar} name="" size={28} />
            {p?.nickname ?? "Someone who left"}
          </span>
        );
      })}
    </div>
  );
}

/** Report inappropriate content to the room's moderation log. */
export function ReportButton({ targetType, targetRef }: { targetType: "card" | "answer" | "player"; targetRef: string }) {
  const actions = usePartyActions();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1 text-xs font-bold text-muted underline-offset-2 hover:text-fg hover:underline">
          <Flag className="size-3.5" /> Report
        </button>
      </DialogTrigger>
      <DialogContent title="Report content" description="Reports are logged for this room. Your report is private.">
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (reason.trim().length < 3) return;
            if (await actions.report(targetType, targetRef.slice(0, 300), reason.trim())) {
              toast.success("Thanks — report sent.");
              setReason("");
              setOpen(false);
            }
          }}
        >
          <Textarea value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} placeholder="What's wrong with it?" rows={3} aria-label="Reason" />
          <Button type="submit" variant="danger" disabled={reason.trim().length < 3 || actions.busy}>
            Send report
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PromptBanner({ children, accent }: { children: React.ReactNode; accent: string }) {
  return (
    <div className="rounded-3xl border-[3px] border-black p-5 text-ink shadow-[6px_6px_0_0_#000]" style={{ background: accent }}>
      <p className="whitespace-pre-wrap break-words font-display text-2xl font-bold leading-tight sm:text-3xl">{children}</p>
    </div>
  );
}
