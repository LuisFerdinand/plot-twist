"use client";
import { Loader2, Wifi, WifiOff } from "lucide-react";
import { usePartyStore } from "@/stores/party-store";
import { cn } from "@/lib/utils";

export function ConnectionStatus({ className }: { className?: string }) {
  const c = usePartyStore((s) => s.connection);
  const label = c === "live" ? "Live" : c === "connecting" ? "Connecting" : c === "reconnecting" ? "Reconnecting" : "Offline";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-xs font-bold uppercase tracking-wide",
        c === "live" ? "border-action/50 text-action" : c === "offline" ? "border-danger text-danger" : "border-reward/60 text-reward",
        className,
      )}
      role="status"
      aria-live="polite"
    >
      {c === "live" ? <Wifi className="size-3.5" /> : c === "offline" ? <WifiOff className="size-3.5" /> : <Loader2 className="size-3.5 animate-spin" />}
      {label}
    </span>
  );
}
