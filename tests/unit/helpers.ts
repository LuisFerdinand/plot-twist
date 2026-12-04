import { systemContentProvider } from "@/lib/content";
import { seededRng } from "@/lib/engine/rng";
import { DEFAULT_SCORING } from "@/lib/engine/scoring";
import { defaultRoomSettings, type RoomSettings } from "@/lib/engine/settings";
import type { Effect, EngineContext, EnginePlayer } from "@/lib/engine/types";

export function makePlayers(n: number, excluded: Record<number, string[]> = {}): EnginePlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Player ${i + 1}`,
    connected: true,
    excludedCategories: excluded[i] ?? [],
  }));
}

export function makeCtx(players: EnginePlayer[], opts: { seed?: number; now?: number; settings?: Partial<RoomSettings> } = {}): EngineContext {
  let id = 0;
  return {
    now: opts.now ?? 1_000_000,
    rng: seededRng(opts.seed ?? 42),
    players,
    settings: { ...defaultRoomSettings("Test"), ...opts.settings },
    scoring: DEFAULT_SCORING,
    content: systemContentProvider,
    newId: () => `id-${++id}`,
  };
}

/** Moves the clock to the given deadline (or past it). */
export function at<T extends EngineContext>(ctx: T, deadline: number | null): T {
  return { ...ctx, now: (deadline ?? ctx.now) + 1 };
}

export function expectOk<S>(r: { ok: true; state: S; effects: Effect[] } | { ok: false; error: string }) {
  if (!r.ok) throw new Error(`Expected ok, got: ${r.error}`);
  return r;
}
