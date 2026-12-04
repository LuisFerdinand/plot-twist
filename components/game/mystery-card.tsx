"use client";
import { m, useReducedMotion } from "motion/react";
import { HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const KIND_STYLE = {
  truth: { label: "Truth", bg: "var(--pt-info)" },
  dare: { label: "Dare", bg: "var(--pt-accent)" },
  prompt: { label: "Prompt", bg: "var(--pt-reward)" },
} as const;

/** A flip card: hidden mystery back until `revealed`. Text is always rendered as plain text. */
export function MysteryCard({
  kind,
  text,
  revealed = true,
  meta,
  className,
  onClick,
  label,
}: {
  kind: keyof typeof KIND_STYLE;
  text?: string | null;
  revealed?: boolean;
  meta?: string;
  className?: string;
  onClick?: () => void;
  label?: string;
}) {
  const reduce = useReducedMotion();
  const style = KIND_STYLE[kind];
  const Comp = onClick ? m.button : m.div;
  return (
    <div className={cn("[perspective:1200px]", className)}>
      <Comp
        type={onClick ? "button" : undefined}
        onClick={onClick}
        aria-label={label}
        className="relative block aspect-[3/4] w-full [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateY: revealed ? 0 : 180 }}
        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 140, damping: 16 }}
        whileHover={onClick && !reduce ? { y: -6, rotate: -1 } : undefined}
      >
        {/* front */}
        <div
          className="absolute inset-0 flex flex-col rounded-3xl border-[3px] border-black p-5 text-ink shadow-[6px_6px_0_0_#000] [backface-visibility:hidden]"
          style={{ background: style.bg }}
        >
          <div className="flex items-center justify-between">
            <span className="rounded-full border-2 border-black bg-fg px-3 py-0.5 font-display text-xs font-bold uppercase tracking-widest">{style.label}</span>
            {meta && <span className="font-display text-xs font-bold uppercase opacity-70">{meta}</span>}
          </div>
          <p className="my-auto whitespace-pre-wrap break-words text-center font-display text-2xl font-bold leading-tight sm:text-3xl">{text}</p>
        </div>
        {/* back */}
        <div className="pt-checker absolute inset-0 grid place-items-center rounded-3xl border-[3px] border-black bg-brand shadow-[6px_6px_0_0_#000] [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <span className="grid size-20 place-items-center rounded-full border-[3px] border-black bg-bg text-reward">
            <HelpCircle className="size-10" />
          </span>
        </div>
      </Comp>
    </div>
  );
}
