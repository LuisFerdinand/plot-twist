"use client";
import Link from "next/link";
import { Bot, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import { cn } from "@/lib/utils";

const SPEEDS = [
  { label: "Slow", eagerness: 0.35 },
  { label: "Normal", eagerness: 0.7 },
  { label: "Fast", eagerness: 1 },
] as const;

interface TickResult {
  phase: string | null;
  log: { bot: string; did: string; ok: boolean }[];
}

/**
 * Admin playtest driver. Opened as `/party/[id]?playtest=1` from the admin
 * Playtest tab, it runs the room's server-side bots from this tab so one
 * person can play a full game. The bot endpoint is admin-only: for anyone
 * else the first tick 404s and this control removes itself.
 */
export function PlaytestBots({ roomId, partyOver }: { roomId: string; partyOver: boolean }) {
  const [enabled, setEnabled] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("playtest"));
  const [paused, setPaused] = useState(false);
  // Set by the admin Playtest page (ADMIN_RETURN_KEY): the console path may be private.
  const [adminHref] = useState(() => {
    try {
      return (typeof window !== "undefined" && sessionStorage.getItem("pt:admin-return")) || "/";
    } catch {
      return "/";
    }
  });
  const [speed, setSpeed] = useState(1);
  const [last, setLast] = useState<string | null>(null);
  const eagerness = useRef<number>(SPEEDS[1].eagerness);
  useEffect(() => {
    eagerness.current = SPEEDS[speed].eagerness;
  }, [speed]);
  const running = enabled && !paused && !partyOver;

  useEffect(() => {
    if (!running) return;
    let alive = true;
    void (async () => {
      while (alive) {
        const t0 = Date.now();
        try {
          const r = await api<TickResult>("/api/admin/bots", { body: { roomId, action: "tick", eagerness: eagerness.current } });
          if (!alive) break;
          const moved = r.log.filter((l) => l.ok);
          if (moved.length) setLast(`${moved[moved.length - 1].bot.replace(" (bot)", "")}: ${moved[moved.length - 1].did.replace(/^game:/, "")}`);
        } catch (e) {
          if (e instanceof ApiError && (e.status === 404 || e.status === 403)) {
            setEnabled(false);
            break;
          }
        }
        await new Promise((res) => setTimeout(res, Math.max(400, 1500 - (Date.now() - t0))));
      }
    })();
    return () => {
      alive = false;
    };
  }, [running, roomId]);

  if (!enabled) return null;
  return (
    <div className="fixed bottom-4 left-4 z-40 flex max-w-[calc(100vw-6.5rem)] items-center gap-1.5 rounded-2xl border-2 border-black bg-surface p-1.5 pr-2 shadow-hard-sm" role="group" aria-label="Playtest bots">
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        disabled={partyOver}
        className={cn("grid size-9 shrink-0 place-items-center rounded-xl border-2 border-black text-ink disabled:opacity-50", running ? "bg-action" : "bg-reward")}
        aria-label={running ? "Pause bots" : "Run bots"}
        aria-pressed={running}
      >
        {running ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <button
        type="button"
        onClick={() => setSpeed((s) => (s + 1) % SPEEDS.length)}
        className="h-9 shrink-0 rounded-xl border-2 border-line px-2 font-display text-[11px] font-bold uppercase tracking-wide text-muted hover:text-fg"
        aria-label={`Bot speed: ${SPEEDS[speed].label}. Tap to change.`}
      >
        {SPEEDS[speed].label}
      </button>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="flex items-center gap-1 font-display text-xs font-bold">
          <Bot className="size-3.5 text-info" aria-hidden /> {partyOver ? "Playtest done" : running ? "Bots playing" : "Bots paused"}
        </span>
        <span className="truncate font-mono text-[10px] text-muted" aria-live="polite">
          {partyOver ? (
            <Link href={adminHref} className="underline underline-offset-2">
              Back to admin
            </Link>
          ) : (
            (last ?? "waiting for a move…")
          )}
        </span>
      </span>
    </div>
  );
}
