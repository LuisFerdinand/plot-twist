"use client";
import { useEffect, useState } from "react";
import { serverNow } from "@/stores/party-store";

/** Renders a server-deadline countdown locally (no per-second network traffic). */
export function useCountdown(deadline: number | null | undefined) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(id);
  }, [deadline]);
  if (!deadline) return { remainingMs: null, seconds: null };
  const remainingMs = Math.max(0, deadline - now);
  return { remainingMs, seconds: Math.ceil(remainingMs / 1000) };
}
