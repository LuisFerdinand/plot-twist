"use client";
import { Coffee, Play, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCountdown } from "@/hooks/use-countdown";
import { cn } from "@/lib/utils";

/**
 * Shown to everyone while the host's break runs. The countdown is rendered
 * locally from the server deadline; the server auto-resumes when it ends.
 */
export function PauseBanner({
  until,
  host,
  className,
}: {
  until: number | null;
  host?: { busy: boolean; extend: () => void; resume: () => void };
  className?: string;
}) {
  const { seconds } = useCountdown(until);
  const left = seconds === null ? null : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div
      role="status"
      className={cn("mx-auto mb-4 flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-black bg-reward p-3 text-ink", className)}
    >
      <span className="flex items-center gap-2 font-display font-bold">
        <Coffee className="size-5" aria-hidden />
        {left === null ? "The host paused the party" : seconds === 0 ? "Back in a moment…" : "Quick break"}
        {left !== null && seconds !== 0 && (
          <span className="rounded-full border-2 border-black bg-ink px-2 py-0.5 font-mono text-sm text-reward" aria-label={`${seconds} seconds until the game resumes`}>
            {left}
          </span>
        )}
      </span>
      {host && (
        <span className="flex gap-2">
          {left !== null && (
            <Button size="sm" variant="surface" className="text-fg" onClick={host.extend} disabled={host.busy}>
              <Plus /> 1 min
            </Button>
          )}
          <Button size="sm" variant="surface" className="text-fg" onClick={host.resume} disabled={host.busy}>
            <Play /> Resume now
          </Button>
        </span>
      )}
    </div>
  );
}
