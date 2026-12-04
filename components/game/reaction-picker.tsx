"use client";
import Image from "next/image";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { SmilePlus } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import { REACTIONS, type Reaction } from "@/lib/realtime/reactions";
import { usePartyStore } from "@/stores/party-store";
import { cn } from "@/lib/utils";

const LABELS: Record<Reaction, string> = {
  heart: "Love it",
  crown: "Royalty",
  dice: "Wild",
  question: "Huh?",
  exclaim: "Whoa",
  sparkle: "Sparkly",
  "party-popper": "Party",
  fire: "Fire",
  "thumbs-up": "Nice",
};

export function ReactionPicker({ roomId, className }: { roomId: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  async function send(r: Reaction) {
    if (cooldown) return;
    setCooldown(true);
    setTimeout(() => setCooldown(false), 700);
    try {
      await api(`/api/rooms/${roomId}/react`, { body: { reaction: r } });
    } catch {
      /* rate limited — ignore silently */
    }
  }
  return (
    <div className={cn("relative", className)}>
      <AnimatePresence>
        {open && (
          <m.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            className="absolute bottom-14 right-0 grid w-[15.5rem] grid-cols-5 gap-1 rounded-2xl border-2 border-black bg-surface p-2 shadow-hard"
            role="menu"
            aria-label="Send a reaction"
          >
            {REACTIONS.map((r) => (
              <button
                key={r}
                type="button"
                role="menuitem"
                onClick={() => send(r)}
                disabled={cooldown}
                className="grid size-11 place-items-center rounded-xl hover:bg-elevated disabled:opacity-50"
                aria-label={LABELS[r]}
              >
                <Image src={`/assets/stickers/${r}.webp`} alt="" width={36} height={36} className="size-9 object-contain" />
              </button>
            ))}
          </m.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Reactions"
        className="grid size-12 place-items-center rounded-full border-2 border-black bg-accent text-ink shadow-hard"
      >
        <SmilePlus className="size-6" />
      </button>
    </div>
  );
}

/** Ephemeral floating reactions from everyone in the room. */
export function FloatingReactions() {
  const reactions = usePartyStore((s) => s.reactions);
  const remove = usePartyStore((s) => s.removeReaction);
  const reduce = useReducedMotion();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-2/3 overflow-hidden" aria-hidden>
      <AnimatePresence>
        {reactions.map((r) => (
          <FloatingOne key={r.id} id={r.id} reaction={r.reaction} reduce={Boolean(reduce)} onDone={remove} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function FloatingOne({ id, reaction, reduce, onDone }: { id: string; reaction: Reaction; reduce: boolean; onDone: (id: string) => void }) {
  const [x] = useState(() => 10 + Math.random() * 75);
  useEffect(() => {
    const t = setTimeout(() => onDone(id), reduce ? 1200 : 2600);
    return () => clearTimeout(t);
  }, [id, onDone, reduce]);
  return (
    <m.div
      className="absolute bottom-4"
      style={{ left: `${x}%` }}
      initial={{ opacity: 0, y: 0, scale: 0.6 }}
      animate={reduce ? { opacity: [0, 1, 0] } : { opacity: [0, 1, 1, 0], y: -320, scale: 1, rotate: [0, -10, 10, 0] }}
      transition={{ duration: reduce ? 1.2 : 2.6, ease: "easeOut" }}
    >
      <Image src={`/assets/stickers/${reaction}.webp`} alt="" width={56} height={56} className="size-14 object-contain" />
    </m.div>
  );
}
