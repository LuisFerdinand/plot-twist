"use client";
import { LazyMotion } from "motion/react";

// The animation engine (~25 KB gz) streams in after hydration instead of
// blocking first paint on phones. Components use the lightweight `m` element.
const loadFeatures = () => import("./motion-features").then((mod) => mod.default);

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      {children}
    </LazyMotion>
  );
}
