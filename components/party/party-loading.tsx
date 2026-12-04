"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useReducedMotionPref } from "@/hooks/use-reduced-motion-pref";

const LINES = ["Shuffling the mystery pool…", "Warming up the wheel…", "Sharpening the plot twists…", "Counting the snacks…"];

/**
 * Branded party loading state. Pure CSS motion (the animation engine streams
 * in later), honours reduced motion, and announces itself to screen readers.
 */
export function PartyLoading({ label = "Joining the party" }: { label?: string }) {
  const reduce = useReducedMotionPref();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % LINES.length), 1600);
    return () => clearInterval(t);
  }, [reduce]);
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-6 text-center" role="status" aria-live="polite" aria-busy="true">
      <div className="relative">
        <div className="absolute inset-0 -z-10 rounded-full bg-brand/30 blur-2xl motion-safe:animate-pulse" aria-hidden />
        <Image src="/assets/avatars/chaos-host/laughing.webp" alt="" width={184} height={172} loading="eager" className="size-28 rounded-full object-cover border-2 border-black bg-elevated shadow-hard motion-safe:animate-[pt-bob_1.2s_ease-in-out_infinite]" />
        <span className="absolute -right-2 -top-2 rotate-12 rounded-full border-2 border-black bg-action px-2 py-0.5 font-display text-xs font-black uppercase text-ink shadow-hard-sm">Loading</span>
      </div>
      <div>
        <p className="font-display text-3xl font-bold">{label}</p>
        <p key={i} className="mt-2 font-mono text-sm text-muted motion-safe:animate-pop">
          {LINES[i]}
        </p>
      </div>
      <div className="flex gap-2" aria-hidden>
        {[0, 1, 2].map((d) => (
          <span key={d} className="size-3 rounded-full border-2 border-black bg-action motion-safe:animate-[pt-bob_0.9s_ease-in-out_infinite]" style={{ animationDelay: `${d * 0.15}s` }} />
        ))}
      </div>
    </div>
  );
}
