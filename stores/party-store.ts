"use client";
import { create } from "zustand";
import type { Reaction } from "@/lib/realtime/reactions";
import type { RoomSnapshot } from "@/lib/server/snapshot";

export type ConnectionState = "connecting" | "live" | "reconnecting" | "offline";

interface FloatingReaction {
  id: string;
  reaction: Reaction;
  playerId: string;
}

interface PartyStore {
  roomId: string | null;
  snapshot: RoomSnapshot | null;
  /** serverNow - clientNow, in ms */
  offset: number;
  connection: ConnectionState;
  fatal: { status: number; message: string } | null;
  reactions: FloatingReaction[];
  reset(roomId: string): void;
  setSnapshot(s: RoomSnapshot, rttMs: number): void;
  setConnection(c: ConnectionState): void;
  setFatal(f: PartyStore["fatal"]): void;
  addReaction(r: FloatingReaction): void;
  removeReaction(id: string): void;
}

export const usePartyStore = create<PartyStore>((set, get) => ({
  roomId: null,
  snapshot: null,
  offset: 0,
  connection: "connecting",
  fatal: null,
  reactions: [],
  reset: (roomId) => set({ roomId, snapshot: null, connection: "connecting", fatal: null, reactions: [] }),
  setSnapshot: (s, rttMs) => {
    const current = get().snapshot;
    // Ignore stale snapshots that arrive out of order.
    if (current && s.version < current.version && s.room.id === current.room.id) return;
    const sample = s.serverNow + rttMs / 2 - Date.now();
    const offset = current ? get().offset * 0.6 + sample * 0.4 : sample;
    // Structural sharing: unchanged branches keep their identity, so components
    // (and memos) that read them don't re-render on every refetch. When only the
    // clock moved, the snapshot object itself is kept.
    const next = current ? shareEqual(current, { ...s, serverNow: current.serverNow }) : s;
    if (next === current) {
      set({ offset, fatal: null });
      return;
    }
    set({ snapshot: { ...next, serverNow: s.serverNow }, offset, fatal: null });
  },
  setConnection: (connection) => set({ connection }),
  setFatal: (fatal) => set({ fatal }),
  addReaction: (r) => set((st) => ({ reactions: [...st.reactions.slice(-15), r] })),
  removeReaction: (id) => set((st) => ({ reactions: st.reactions.filter((r) => r.id !== id) })),
}));

/**
 * Returns `next`, reusing every subtree of `prev` that is deep-equal, and `prev`
 * itself when nothing differs (the approach TanStack Query calls replaceEqualDeep).
 */
export function shareEqual<T>(prev: T, next: T): T {
  if (Object.is(prev, next)) return prev;
  if (typeof prev !== "object" || typeof next !== "object" || prev === null || next === null) return next;
  const pa = Array.isArray(prev);
  if (pa !== Array.isArray(next)) return next;
  if (pa) {
    const a = prev as unknown[];
    const b = next as unknown[];
    let same = a.length === b.length;
    const out = b.map((v, i) => {
      const r = shareEqual(a[i], v);
      if (r !== a[i]) same = false;
      return r;
    });
    return (same ? prev : out) as T;
  }
  const a = prev as Record<string, unknown>;
  const b = next as Record<string, unknown>;
  const keys = Object.keys(b);
  let same = keys.length === Object.keys(a).length;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const r = shareEqual(a[k], b[k]);
    out[k] = r;
    if (r !== a[k] || !(k in a)) same = false;
  }
  return (same ? prev : out) as T;
}

/** Current server time estimate. */
export function serverNow(): number {
  return Date.now() + usePartyStore.getState().offset;
}

if (typeof window !== "undefined" && process.env.NODE_ENV === "development") {
  (window as unknown as { __ptStore?: typeof usePartyStore }).__ptStore = usePartyStore;
}
