"use client";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useCountdown } from "@/hooks/use-countdown";

/** Big 3-2-1 overlay driven by a server deadline. */
export function CountdownOverlay({ deadline, label, from = 3 }: { deadline: number | null; label?: string; from?: number }) {
  const { seconds } = useCountdown(deadline);
  const reduce = useReducedMotion();
  const show = seconds !== null && seconds > 0 && seconds <= from;
  return (
    <AnimatePresence>
      {show && (
        <m.div
          className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-bg/60 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          aria-live="assertive"
        >
          <div className="text-center">
            <AnimatePresence mode="popLayout">
              <m.span
                key={seconds}
                className="block font-mono text-[9rem] font-bold leading-none text-action [text-shadow:6px_6px_0_#000]"
                initial={reduce ? { opacity: 0 } : { scale: 2.2, opacity: 0, rotate: -12 }}
                animate={reduce ? { opacity: 1 } : { scale: 1, opacity: 1, rotate: 0 }}
                exit={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                transition={{ type: "spring", stiffness: 300, damping: 18 }}
              >
                {seconds}
              </m.span>
            </AnimatePresence>
            {label && <p className="mt-2 font-display text-xl font-bold uppercase tracking-widest">{label}</p>}
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
