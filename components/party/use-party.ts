"use client";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/client/api";
import type { PublicPlayer, RoomSnapshot } from "@/lib/server/snapshot";
import { usePartyStore } from "@/stores/party-store";

/** The live snapshot. Only call inside components rendered once a snapshot exists. */
export function useSnapshot(): RoomSnapshot {
  const s = usePartyStore((st) => st.snapshot);
  if (!s) throw new Error("useSnapshot used before the snapshot loaded");
  return s;
}

export function usePlayers() {
  const snap = useSnapshot();
  return useMemo(() => {
    const byId = new Map<string, PublicPlayer>(snap.players.map((p) => [p.id, p]));
    return {
      players: snap.players,
      byId,
      name: (id: string | null | undefined) => (id ? byId.get(id)?.nickname ?? "Someone who left" : "—"),
    };
  }, [snap.players]);
}

function reportError(e: unknown) {
  const msg = e instanceof ApiError ? e.message : "Couldn't reach the server. Check your connection.";
  toast.error(msg);
}

/**
 * Party commands. Every command goes through the server, which validates
 * identity, permission and phase. The UI then refreshes from the realtime
 * notification (or immediately, from the response).
 */
export function usePartyActions() {
  const roomId = usePartyStore((s) => s.roomId)!;
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (url: string, body: unknown): Promise<boolean> => {
      setBusy(true);
      try {
        await api(url, { body });
        // A tiny haptic "click" confirms the move landed (Android; ignored elsewhere).
        navigator.vibrate?.(12);
        window.dispatchEvent(new Event("pt:refetch"));
        return true;
      } catch (e) {
        reportError(e);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return useMemo(
    () => ({
      busy,
      game: (action: { type: string } & Record<string, unknown>) => run(`/api/rooms/${roomId}/action`, { scope: "game", action }),
      mission: (action: { type: string } & Record<string, unknown>) => run(`/api/rooms/${roomId}/action`, { scope: "mission", action }),
      host: (type: "next" | "skip-game" | "pause" | "extend-pause" | "resume" | "end-party") => run(`/api/rooms/${roomId}/action`, { scope: "host", type }),
      lobby: (cmd: { type: string } & Record<string, unknown>) => run(`/api/rooms/${roomId}/lobby`, cmd),
      start: () => run(`/api/rooms/${roomId}/start`, {}),
      report: (targetType: "card" | "answer" | "player", targetRef: string, reason: string) => run(`/api/rooms/${roomId}/report`, { targetType, targetRef, reason }),
    }),
    [busy, run, roomId],
  );
}
