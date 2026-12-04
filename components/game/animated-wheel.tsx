"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAvatarSrc } from "./player-avatar";
import { haptic, useSfx } from "@/hooks/use-sfx";
import { useReducedMotionPref } from "@/hooks/use-reduced-motion-pref";
import { pegIndex, planSpin, pointerAngle, rotationAt, spinProgress, spinSeed } from "@/lib/wheel-spin";
import { cn } from "@/lib/utils";
import { serverNow } from "@/stores/party-store";
import type { PublicPlayer } from "@/lib/server/snapshot";

const SEGMENT_COLORS = ["#9C70FF", "#FF70AF", "#58DCEB", "#FFD166", "#D4FA45", "#FF8066"];
const CONFETTI = ["#9C70FF", "#D4FA45", "#FF70AF", "#58DCEB", "#FFD166"];
/** Spin progress after which the wheel is "creeping" and the caption turns suspenseful. */
const CREEP_AT = 0.62;
const MIN_TICK_GAP_MS = 40;

type Stage = "ready" | "spin" | "creep" | "done";

/**
 * Spin wheel synced to a server-chosen start time and result. Every client
 * renders the same spin from (startAt, durationMs, targetIds): the result is
 * decided by the server before the wheel ever moves, and the choreography in
 * `lib/wheel-spin` is deterministic, so every screen lands on the same
 * segment at the same moment.
 *
 * Performance: the rotation is written straight to the DOM each frame (no
 * React re-render), and React only re-renders when the stage changes.
 */
export function AnimatedWheel({
  players,
  wheel,
  sound = true,
}: {
  players: PublicPlayer[];
  wheel: { startAt: number; durationMs: number; targetIds: string[] };
  /** The room's sound-effects setting. */
  sound?: boolean;
}) {
  const segs = players;
  const n = Math.max(1, segs.length);
  const slice = 360 / n;
  const targetIndex = Math.max(0, segs.findIndex((p) => p.id === wheel.targetIds[0]));
  const plan = useMemo(() => planSpin(n, targetIndex, wheel.durationMs, spinSeed(wheel.startAt)), [n, targetIndex, wheel.durationMs, wheel.startAt]);
  const reduce = useReducedMotionPref();
  const { play, preload } = useSfx(sound);
  const [stage, setStage] = useState<Stage>("ready");
  const [celebrate, setCelebrate] = useState(false);
  const discRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<SVGSVGElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => preload("peg", "land"), [preload]);

  useEffect(() => {
    const end = wheel.startAt + wheel.durationMs;
    const live = serverNow() < end;
    let raf = 0;
    let stageNow: Stage | null = null;
    let lastPeg: number | null = null;
    let lastTick = 0;
    let prevRot = 0;
    let prevAt = performance.now();
    const setStageOnce = (s: Stage) => {
      if (s !== stageNow) {
        stageNow = s;
        setStage(s);
      }
    };

    const frame = () => {
      const now = serverNow();
      const elapsed = now - wheel.startAt;
      const done = elapsed >= wheel.durationMs;
      // Reduced motion: the wheel holds still, then shows the result at the same moment as everyone else.
      const rot = reduce ? (done ? plan.finalRotation : 0) : rotationAt(plan, elapsed);
      if (discRef.current) discRef.current.style.transform = `rotate(${rot}deg)`;

      // The pointer flicks as each rim peg pushes past it.
      const t = performance.now();
      const vel = (rot - prevRot) / Math.max(1, t - prevAt);
      prevRot = rot;
      prevAt = t;
      if (pointerRef.current && !reduce) {
        const reach = Math.min(6, plan.pegDeg * 0.3);
        const d = pointerAngle(rot) % plan.pegDeg;
        const flap = vel > 0 && d < reach ? (1 - d / reach) * Math.min(1, vel / 0.03) : 0;
        pointerRef.current.style.transform = `translateX(-50%) rotate(${-flap * 26}deg)`;
      }

      if (!reduce) {
        const peg = pegIndex(plan, rot);
        if (lastPeg !== null && peg !== lastPeg && t - lastTick >= MIN_TICK_GAP_MS) {
          lastTick = t;
          play("peg");
          if (stageNow === "creep") haptic(6);
        }
        lastPeg = peg;
      }

      if (done) {
        setStageOnce("done");
        if (live) {
          setCelebrate(true);
          play("land");
          haptic([30, 40, 70]);
        }
        return;
      }
      setStageOnce(elapsed < 0 ? "ready" : spinProgress(plan, elapsed) < CREEP_AT ? "spin" : "creep");
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [wheel.startAt, wheel.durationMs, plan, reduce, play]);

  // Confetti burst from the wheel on a live landing.
  useEffect(() => {
    if (!celebrate || reduce) return;
    let cancelled = false;
    void import("canvas-confetti").then(({ create }) => {
      const el = rootRef.current;
      if (cancelled || !el) return;
      // The default instance renders in a blob: worker, which the CSP blocks; draw on the main thread instead.
      const confetti = create(undefined, { resize: true, useWorker: false });
      const r = el.getBoundingClientRect();
      const origin = { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight };
      confetti({ particleCount: 90, spread: 360, startVelocity: 32, ticks: 110, scalar: 0.9, origin, colors: CONFETTI, disableForReducedMotion: true });
    });
    return () => {
      cancelled = true;
    };
  }, [celebrate, reduce]);

  const R = 150;
  const C = 160;
  const path = (i: number) => {
    const a0 = ((i * slice - 90) * Math.PI) / 180;
    const a1 = (((i + 1) * slice - 90) * Math.PI) / 180;
    const large = slice > 180 ? 1 : 0;
    return `M${C},${C} L${C + R * Math.cos(a0)},${C + R * Math.sin(a0)} A${R},${R} 0 ${large} 1 ${C + R * Math.cos(a1)},${C + R * Math.sin(a1)} Z`;
  };
  const winners = new Set(wheel.targetIds);
  const done = stage === "done";
  const spinning = !done;
  const winnerColor = SEGMENT_COLORS[targetIndex % SEGMENT_COLORS.length];
  const pegs = Math.round(360 / plan.pegDeg);
  const names = wheel.targetIds
    .map((id) => segs.find((p) => p.id === id)?.nickname)
    .filter(Boolean)
    .join(" & ");

  return (
    // z-[25] lifts the wheel (and its spotlight) above the sticky game header but under the app header.
    <div className="relative z-[25] flex flex-col items-center gap-4">
      <div ref={rootRef} className={cn("relative w-full max-w-[320px]", celebrate && "animate-shake")}>
        {/* Spotlight: dims the rest of the screen while the wheel spins. */}
        <div
          aria-hidden
          className={cn("pointer-events-none absolute -inset-3 rounded-full transition-opacity duration-500", spinning ? "opacity-100" : "opacity-0")}
          style={{ boxShadow: "0 0 0 200vmax rgb(8 6 18 / 0.72)" }}
        />
        {/* Rim glow: pulses while spinning, takes the winner's colour on landing. */}
        <div
          aria-hidden
          className={cn("pointer-events-none absolute inset-0 rounded-full transition-[box-shadow] duration-500", !reduce && !done && "animate-pulse")}
          style={{
            boxShadow: done ? `0 0 0 6px #000, 0 0 36px 14px ${winnerColor}` : stage === "creep" ? "0 0 28px 8px rgb(212 250 69 / 0.65)" : "0 0 18px 4px rgb(156 112 255 / 0.5)",
          }}
        />
        <div ref={discRef} className="relative will-change-transform" style={{ transform: "rotate(0deg)" }}>
          <svg viewBox="0 0 320 320" className="block w-full" role="img" aria-label={done && names ? `The wheel picked ${names}` : "The wheel is spinning"}>
            {segs.length <= 1 ? (
              <circle cx={C} cy={C} r={R} fill={SEGMENT_COLORS[0]} stroke="#000" strokeWidth={4} />
            ) : (
              segs.map((p, i) => <path key={p.id} d={path(i)} fill={SEGMENT_COLORS[i % SEGMENT_COLORS.length]} stroke="#000" strokeWidth={4} />)
            )}
            {/* Losing segments fade back once the wheel lands. */}
            {segs.length > 1 &&
              segs.map((p, i) =>
                winners.has(p.id) ? null : <path key={p.id} d={path(i)} fill="#000" className="transition-opacity duration-500" style={{ opacity: done ? 0.55 : 0 }} />,
              )}
            {segs.map((p, i) => {
              const mid = ((i * slice + slice / 2 - 90) * Math.PI) / 180;
              const r = n <= 2 ? 70 : 100;
              const x = C + r * Math.cos(mid);
              const y = C + r * Math.sin(mid);
              const s = n > 10 ? 30 : 42;
              const won = done && winners.has(p.id);
              return (
                <g key={p.id} className="transition-transform duration-500" style={{ transformBox: "fill-box", transformOrigin: "center", transform: won ? "scale(1.35)" : "scale(1)" }}>
                  <clipPath id={`wc-${p.id}`}>
                    <circle cx={x} cy={y} r={s / 2} />
                  </clipPath>
                  <circle cx={x} cy={y} r={s / 2 + 3} fill={won ? "#FAF9FF" : "#000"} />
                  <WheelAvatar avatar={p.avatar} x={x - s / 2} y={y - s / 2} size={s} clip={`url(#wc-${p.id})`} />
                </g>
              );
            })}
            {segs.length > 1 &&
              segs.map((p, i) => (winners.has(p.id) && done ? <path key={p.id} d={path(i)} fill="none" stroke="#FAF9FF" strokeWidth={7} strokeLinejoin="round" className="animate-pulse" /> : null))}
            <circle cx={C} cy={C} r={R} fill="none" stroke="#000" strokeWidth={6} />
            {Array.from({ length: pegs }, (_, k) => {
              const a = ((k * plan.pegDeg - 90) * Math.PI) / 180;
              return <circle key={k} cx={C + (R - 8) * Math.cos(a)} cy={C + (R - 8) * Math.sin(a)} r={3.4} fill="#FAF9FF" stroke="#000" strokeWidth={1.5} />;
            })}
          </svg>
        </div>
        {/* Hub (does not rotate). */}
        <svg viewBox="0 0 320 320" className="pointer-events-none absolute inset-0 w-full" aria-hidden>
          <circle cx={C} cy={C} r={22} fill="#100D1C" stroke="#000" strokeWidth={4} />
          <circle cx={C} cy={C} r={10} fill={done ? winnerColor : "#D4FA45"} />
        </svg>
        {/* Landing flash. */}
        {celebrate && !reduce && <div aria-hidden className="animate-flash pointer-events-none absolute inset-0 rounded-full bg-white" />}
        <svg ref={pointerRef} viewBox="0 0 40 40" className="absolute -top-3 left-1/2 w-10" style={{ transform: "translateX(-50%)", transformOrigin: "50% 12%" }} aria-hidden>
          <path d="M4 4 L36 4 L20 34 Z" fill="#FAF9FF" stroke="#000" strokeWidth={4} strokeLinejoin="round" />
        </svg>
      </div>
      <p className="relative h-9 text-center font-display text-2xl font-bold" aria-live="polite">
        {done ? (
          names ? (
            <span key="done" className="animate-pop inline-block text-action">
              {names}!
            </span>
          ) : null
        ) : stage === "creep" ? (
          <span className="animate-pulse text-reward">Who&apos;s it gonna be…?</span>
        ) : stage === "spin" ? (
          <span className="text-fg">Spinning…</span>
        ) : (
          <span className="text-muted">Get ready…</span>
        )}
      </p>
    </div>
  );
}

function WheelAvatar({ avatar, x, y, size, clip }: { avatar: string; x: number; y: number; size: number; clip: string }) {
  const href = useAvatarSrc(avatar, 64);
  return <image href={href} x={x} y={y} width={size} height={size} clipPath={clip} preserveAspectRatio="xMidYMid slice" />;
}
