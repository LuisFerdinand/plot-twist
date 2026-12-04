"use client";
import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { usePartyStore } from "@/stores/party-store";

/**
 * Shows only after the link has been down for a moment (brief blips on mobile
 * networks are normal), and reassures players that the server keeps the game.
 */
export function ConnectionBanner() {
  const connection = usePartyStore((s) => s.connection);
  const down = connection === "reconnecting" || connection === "offline";
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVisible(down), down ? 2500 : 0);
    return () => clearTimeout(t);
  }, [down]);
  if (!visible) return null;
  const offline = connection === "offline";
  return (
    <div
      role="status"
      aria-live="polite"
      className={`mx-auto mb-4 flex max-w-2xl animate-pop items-center gap-3 rounded-2xl border-2 border-black p-3 text-ink shadow-hard-sm ${offline ? "bg-danger" : "bg-reward"}`}
    >
      {offline ? <WifiOff className="size-5 shrink-0" /> : <RefreshCw className="size-5 shrink-0 motion-safe:animate-spin" />}
      <span className="text-sm font-bold">
        {offline ? "Connection lost. We'll catch you up the moment you're back." : "Reconnecting… the game keeps your spot."}
      </span>
    </div>
  );
}
