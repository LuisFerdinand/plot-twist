/**
 * Deterministic wheel-spin choreography. Every client computes the same
 * rotation from the same server data (segment count, target index, duration
 * and the server-chosen `startAt`), so all screens land on the same segment
 * at the same moment. The result itself is decided by the server; this module
 * only decides how the wheel gets there.
 *
 * Angles are in degrees. The pointer sits at the top; rotation is clockwise, so
 * segments pass under the pointer in descending index order.
 */

export type SpinPlan = {
  n: number;
  slice: number;
  /** Degrees between tick pegs on the rim (always divides a slice). */
  pegDeg: number;
  windupMs: number;
  spinMs: number;
  windupDeg: number;
  finalRotation: number;
};

const FULL_TURNS = 7;
const WINDUP_MS = 550;
const WINDUP_DEG = 16;
/** Fraction of the spin spent accelerating. */
const RAMP = 0.08;
/** Deceleration curve exponent: higher = longer, slower creep at the end. */
const DECAY = 1.6;
const AREA = RAMP / 2 + (1 - RAMP) / (DECAY + 1);

/** Stable 0..1 value from the server's start time (same on every client). */
export function spinSeed(startAt: number): number {
  const h = Math.imul(Math.floor(Math.abs(startAt)) % 2147483647 | 0, 2654435761) >>> 0;
  return h / 4294967296;
}

export function planSpin(n: number, targetIndex: number, durationMs: number, seed: number): SpinPlan {
  const count = Math.max(1, n);
  const slice = 360 / count;
  const pegsPerSlice = Math.max(1, Math.ceil(12 / count));
  // Near-miss landing: stop either just after creeping into the target, or
  // right at its far edge, a hair away from the next segment.
  const edge = count === 1 ? 0.5 : seed < 0.5 ? 0.14 + seed * 0.28 : 0.58 + (seed - 0.5) * 0.56;
  const target = Math.min(Math.max(0, targetIndex), count - 1);
  const pointerAngle = (target + 1 - edge) * slice;
  const base = (((360 - pointerAngle) % 360) + 360) % 360;
  const windupMs = Math.min(WINDUP_MS, durationMs * 0.12);
  return {
    n: count,
    slice,
    pegDeg: slice / pegsPerSlice,
    windupMs,
    spinMs: Math.max(1, durationMs - windupMs),
    windupDeg: WINDUP_DEG,
    finalRotation: 360 * FULL_TURNS + base,
  };
}

/** Normalised distance covered at spin progress s (0..1): short ramp-up, then a long decay. */
export function spinEase(s: number): number {
  const x = Math.min(1, Math.max(0, s));
  if (x < RAMP) return (x * x) / (2 * RAMP) / AREA;
  const u = (x - RAMP) / (1 - RAMP);
  return (RAMP / 2 + ((1 - RAMP) / (DECAY + 1)) * (1 - Math.pow(1 - u, DECAY + 1))) / AREA;
}

/** Wheel rotation (deg) at `elapsed` ms after startAt. */
export function rotationAt(plan: SpinPlan, elapsed: number): number {
  if (elapsed <= 0) return 0;
  if (elapsed < plan.windupMs) {
    const t = elapsed / plan.windupMs;
    return -plan.windupDeg * (0.5 - 0.5 * Math.cos(Math.PI * t));
  }
  const s = (elapsed - plan.windupMs) / plan.spinMs;
  if (s >= 1) return plan.finalRotation;
  return -plan.windupDeg + (plan.finalRotation + plan.windupDeg) * spinEase(s);
}

/** Spin progress 0..1 after the wind-up (0 before it). */
export function spinProgress(plan: SpinPlan, elapsed: number): number {
  return Math.min(1, Math.max(0, (elapsed - plan.windupMs) / plan.spinMs));
}

/** Angle on the wheel (0..360, clockwise from the top of segment 0) under the pointer. */
export function pointerAngle(rotation: number): number {
  return (((-rotation) % 360) + 360) % 360;
}

/** Index of the segment under the pointer. */
export function segmentAt(plan: SpinPlan, rotation: number): number {
  return Math.min(plan.n - 1, Math.floor(pointerAngle(rotation) / plan.slice));
}

/** Monotonic peg counter: changes by one each time a peg passes the pointer. */
export function pegIndex(plan: SpinPlan, rotation: number): number {
  return Math.floor(rotation / plan.pegDeg);
}
