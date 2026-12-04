import type { CSSProperties, SVGProps } from "react";
import { cn } from "@/lib/utils";

/** Original, local SVG doodles for the Midnight Arcade style. */
type P = SVGProps<SVGSVGElement>;

export const Crown = (p: P) => (
  <svg viewBox="0 0 48 40" fill="none" aria-hidden {...p}>
    <path d="M4 32 8 8l10 12 6-16 6 16 10-12 4 24z" fill="currentColor" stroke="#000" strokeWidth="3" strokeLinejoin="round" />
    <path d="M6 36h36" stroke="#000" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export const Star = (p: P) => (
  <svg viewBox="0 0 48 48" aria-hidden {...p}>
    <path d="m24 3 6 14 15 1-11.5 10 4 15L24 35l-13.5 8 4-15L3 18l15-1z" fill="currentColor" stroke="#000" strokeWidth="3" strokeLinejoin="round" />
  </svg>
);

export const Sparkle = (p: P) => (
  <svg viewBox="0 0 48 48" aria-hidden {...p}>
    <path d="M24 2c2 12 6 18 22 22-16 4-20 10-22 22-2-12-6-18-22-22C18 20 22 14 24 2z" fill="currentColor" stroke="#000" strokeWidth="3" strokeLinejoin="round" />
  </svg>
);

export const Bolt = (p: P) => (
  <svg viewBox="0 0 40 56" aria-hidden {...p}>
    <path d="M24 2 4 32h14l-4 22 22-32H22z" fill="currentColor" stroke="#000" strokeWidth="3" strokeLinejoin="round" />
  </svg>
);

export const Heart = (p: P) => (
  <svg viewBox="0 0 48 44" aria-hidden {...p}>
    <path d="M24 41S3 28 3 14C3 7 8 3 14 3c5 0 8 3 10 7 2-4 5-7 10-7 6 0 11 4 11 11 0 14-21 27-21 27z" fill="currentColor" stroke="#000" strokeWidth="3" strokeLinejoin="round" />
  </svg>
);

export const Burst = (p: P) => (
  <svg viewBox="0 0 64 40" fill="none" aria-hidden {...p}>
    <path d="M6 30 16 22M20 8l4 12M40 4l-4 14M56 14l-12 8" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
  </svg>
);

export const Squiggle = (p: P) => (
  <svg viewBox="0 0 120 20" fill="none" aria-hidden {...p}>
    <path d="M2 10c10-12 18 12 28 0s18 12 28 0 18 12 28 0 18 12 28 0" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
  </svg>
);

export const QuestionMark = (p: P) => (
  <svg viewBox="0 0 40 56" aria-hidden {...p}>
    <path
      d="M8 16C8 8 14 3 21 3s13 5 13 12c0 10-11 11-11 20v2h-8v-3c0-12 11-12 11-19 0-3-2-5-5-5s-5 2-5 6zm6 26h9v9h-9z"
      fill="currentColor"
      stroke="#000"
      strokeWidth="3"
      strokeLinejoin="round"
    />
  </svg>
);

/** Floating decorative doodle (hidden from assistive tech, honours reduced motion via CSS). */
export function Floating({
  children,
  className,
  rotate = 0,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  rotate?: number;
  delay?: number;
}) {
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute animate-float", className)}
      style={{ "--pt-rot": `${rotate}deg`, animationDelay: `${delay}s` } as CSSProperties}
    >
      {children}
    </span>
  );
}
