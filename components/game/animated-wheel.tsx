"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAvatarSrc } from "./player-avatar";
import { serverNow } from "@/stores/party-store";
import type { PublicPlayer } from "@/lib/server/snapshot";

const SEGMENT_COLORS = ["#9C70FF", "#FF70AF", "#58DCEB", "#FFD166", "#D4FA45", "#FF8066"];

/**
 * Spin wheel synced to a server-chosen start time and result. Every client
 * renders the same spin from (startAt, durationMs, targetIds): the result is
 * decided by the server before the wheel ever moves.
 */
export function AnimatedWheel({
  players,
  wheel,
}: {
  players: PublicPlayer[];
  wheel: { startAt: number; durationMs: number; targetIds: string[] };
}) {
  const segs = players.length ? players : [];
  const n = Math.max(1, segs.length);
  const slice = 360 / n;
  const targetIndex = Math.max(0, segs.findIndex((p) => p.id === wheel.targetIds[0]));
  // Pointer at top (−90°). Final rotation lands the target slice centre under it.
  const finalRotation = useMemo(() => 360 * 6 + (360 - (targetIndex * slice + slice / 2)), [targetIndex, slice]);
  const [rotation, setRotation] = useState(0);
  const [done, setDone] = useState(false);
  const raf = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ease = (t: number) => 1 - Math.pow(1 - t, 4);
    const tick = () => {
      const elapsed = serverNow() - wheel.startAt;
      const t = reduce ? (elapsed >= 0 ? 1 : 0) : Math.max(0, Math.min(1, elapsed / wheel.durationMs));
      setRotation(finalRotation * ease(t));
      if (t >= 1) {
        setDone(true);
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [wheel.startAt, wheel.durationMs, finalRotation]);

  const R = 150;
  const C = 160;
  const path = (i: number) => {
    const a0 = ((i * slice - 90) * Math.PI) / 180;
    const a1 = (((i + 1) * slice - 90) * Math.PI) / 180;
    const large = slice > 180 ? 1 : 0;
    return `M${C},${C} L${C + R * Math.cos(a0)},${C + R * Math.sin(a0)} A${R},${R} 0 ${large} 1 ${C + R * Math.cos(a1)},${C + R * Math.sin(a1)} Z`;
  };
  const winner = segs[targetIndex];

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-full max-w-[320px]">
        <svg viewBox="0 0 320 320" className="w-full drop-shadow-[6px_6px_0_#000]" role="img" aria-label={done && winner ? `The wheel picked ${winner.nickname}` : "The wheel is spinning"}>
          <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: "160px 160px" }}>
            {segs.length === 1 ? (
              <circle cx={C} cy={C} r={R} fill={SEGMENT_COLORS[0]} stroke="#000" strokeWidth={4} />
            ) : (
              segs.map((p, i) => <path key={p.id} d={path(i)} fill={SEGMENT_COLORS[i % SEGMENT_COLORS.length]} stroke="#000" strokeWidth={4} />)
            )}
            {segs.map((p, i) => {
              const mid = ((i * slice + slice / 2 - 90) * Math.PI) / 180;
              const r = n <= 2 ? 70 : 100;
              const x = C + r * Math.cos(mid);
              const y = C + r * Math.sin(mid);
              const s = n > 10 ? 30 : 42;
              return (
                <g key={p.id}>
                  <clipPath id={`wc-${p.id}`}>
                    <circle cx={x} cy={y} r={s / 2} />
                  </clipPath>
                  <circle cx={x} cy={y} r={s / 2 + 3} fill="#000" />
                  <WheelAvatar avatar={p.avatar} x={x - s / 2} y={y - s / 2} size={s} clip={`url(#wc-${p.id})`} />
                </g>
              );
            })}
          </g>
          <circle cx={C} cy={C} r={22} fill="#100D1C" stroke="#000" strokeWidth={4} />
          <circle cx={C} cy={C} r={10} fill="#D4FA45" />
        </svg>
        <svg viewBox="0 0 40 40" className="absolute -top-3 left-1/2 w-10 -translate-x-1/2" aria-hidden>
          <path d="M4 4 L36 4 L20 34 Z" fill="#FAF9FF" stroke="#000" strokeWidth={4} strokeLinejoin="round" />
        </svg>
      </div>
      <p className="h-8 font-display text-2xl font-bold" aria-live="polite">
        {done && winner ? (
          <span className="animate-pop inline-block text-action">
            {wheel.targetIds
              .map((id) => segs.find((p) => p.id === id)?.nickname)
              .filter(Boolean)
              .join(" & ")}
            !
          </span>
        ) : (
          <span className="text-muted">Spinning…</span>
        )}
      </p>
    </div>
  );
}

function WheelAvatar({ avatar, x, y, size, clip }: { avatar: string; x: number; y: number; size: number; clip: string }) {
  const href = useAvatarSrc(avatar, 64);
  return <image href={href} x={x} y={y} width={size} height={size} clipPath={clip} preserveAspectRatio="xMidYMid slice" />;
}
