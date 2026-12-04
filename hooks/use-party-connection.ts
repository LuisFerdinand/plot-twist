"use client";
import { useEffect } from "react";
import { api, ApiError } from "@/lib/client/api";
import type { RealtimeMessage } from "@/lib/realtime/events";
import type { Reaction } from "@/lib/realtime/reactions";
import type { RoomSnapshot } from "@/lib/server/snapshot";
import { serverNow, usePartyStore } from "@/stores/party-store";

interface Options {
  roomId: string;
  /** Public display mode: token-authenticated, public state only. */
  displayToken?: string;
}

/**
 * Keeps the party snapshot fresh:
 *  - realtime events (long-poll over the outbox) trigger a coalesced refetch
 *  - de-duplicates events and drops stale snapshots (monotonic versions)
 *  - refetches on reconnect / tab focus
 *  - asks the server to advance when the phase deadline passes (server validates)
 *  - heartbeats for presence; slow safety-net poll only while realtime is down
 */
export function usePartyConnection({ roomId, displayToken }: Options) {
  useEffect(() => {
    // Per-effect state: each mount (incl. React's dev double-mount) owns its own flags.
    const fetching = { current: false };
    const dirty = { current: false };
    const timer: { current: ReturnType<typeof setTimeout> | null } = { current: null };
    const seen: { current: string[] } = { current: [] };
    const store = usePartyStore.getState();
    store.reset(roomId);
    let disposed = false;
    const stateUrl = displayToken
      ? `/api/display/${roomId}/state?token=${encodeURIComponent(displayToken)}`
      : `/api/rooms/${roomId}/state`;

    async function refetch() {
      if (disposed) return;
      if (fetching.current) {
        dirty.current = true;
        return;
      }
      fetching.current = true;
      try {
        const t0 = performance.now();
        const snap = await api<RoomSnapshot>(stateUrl);
        if (!disposed) usePartyStore.getState().setSnapshot(snap, performance.now() - t0);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 403 || err.status === 404 || err.status === 401)) {
          usePartyStore.getState().setFatal({ status: err.status, message: err.message });
        }
      } finally {
        fetching.current = false;
        if (dirty.current) {
          dirty.current = false;
          void refetch();
        }
      }
    }

    function schedule() {
      if (timer.current) return;
      timer.current = setTimeout(() => {
        timer.current = null;
        void refetch();
      }, 120);
    }

    function onMessage(msg: RealtimeMessage) {
      if (seen.current.includes(msg.id)) return;
      seen.current = [...seen.current.slice(-199), msg.id];
      if (msg.name === "REACTION") {
        const reaction = msg.data?.reaction as Reaction | undefined;
        if (reaction) usePartyStore.getState().addReaction({ id: msg.id, reaction, playerId: String(msg.data?.playerId ?? "") });
        return;
      }
      const current = usePartyStore.getState().snapshot;
      if (msg.version > 0 && current && msg.version <= current.version && msg.name !== "PRIVATE_UPDATED") return;
      schedule();
    }

    void refetch();

    // ---- realtime transport: long-poll over the event outbox (free, serverless-safe) ----
    const authQs = `roomId=${roomId}${displayToken ? `&display=${encodeURIComponent(displayToken)}` : ""}`;
    const pollAbort = new AbortController();
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      let cursor = "0";
      let failures = 0;
      while (!disposed) {
        try {
          const res = await api<{ cursor: string; events: RealtimeMessage[] }>(`/api/realtime/poll?${authQs}&since=${cursor}`, {
            signal: pollAbort.signal,
          });
          if (disposed) return;
          const s = usePartyStore.getState();
          if (s.connection !== "live") {
            s.setConnection("live");
            // Catch up on anything missed while the link was down.
            if (failures > 0) void refetch();
          }
          failures = 0;
          cursor = res.cursor;
          for (const m of res.events) onMessage(m);
          // Background tabs poll gently; foreground tabs re-poll immediately.
          if (document.visibilityState === "hidden") await pause(4_000);
        } catch (err) {
          if (disposed) return;
          if (err instanceof ApiError && (err.status === 403 || err.status === 404 || err.status === 401)) {
            usePartyStore.getState().setFatal({ status: err.status, message: err.message });
            return;
          }
          failures++;
          usePartyStore.getState().setConnection(failures >= 3 ? "offline" : "reconnecting");
          await pause(Math.min(8_000, 500 * 2 ** failures));
        }
      }
    })();
    const closeTransport = () => pollAbort.abort();

    // ---- presence heartbeat + safety net ----
    const heartbeat = displayToken
      ? null
      : setInterval(() => {
          void api(`/api/rooms/${roomId}/heartbeat`, { body: {} }).catch(() => undefined);
        }, 20_000);
    const safety = setInterval(() => {
      if (usePartyStore.getState().connection !== "live") void refetch();
    }, 8_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    const onOnline = () => void refetch();
    const onLocalRefetch = () => void refetch();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("pt:refetch", onLocalRefetch);

    // ---- deadline-driven advancement ----
    let advancedFor: number | null = null;
    let attempts = 0;
    const deadlineTick = setInterval(() => {
      const snap = usePartyStore.getState().snapshot;
      const party = snap?.party;
      // While the host's break runs, its end is the deadline that needs nudging.
      const deadline = (party?.paused ? party.pausedUntil : party?.deadline) ?? null;
      if (!deadline) return;
      if (serverNow() < deadline + 250) return;
      if (advancedFor === deadline && attempts >= 3) return;
      if (advancedFor !== deadline) {
        advancedFor = deadline;
        attempts = 0;
      }
      attempts++;
      const jitter = Math.random() * 400;
      setTimeout(() => {
        const url = displayToken ? stateUrl : `/api/rooms/${roomId}/advance`;
        const req = displayToken ? api(url) : api(url, { body: {} });
        void req.catch(() => undefined).finally(() => void refetch());
      }, jitter + (attempts - 1) * 1500);
    }, 500);

    return () => {
      disposed = true;
      closeTransport();
      if (heartbeat) clearInterval(heartbeat);
      clearInterval(safety);
      clearInterval(deadlineTick);
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pt:refetch", onLocalRefetch);
    };
  }, [roomId, displayToken]);
}
