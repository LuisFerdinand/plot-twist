"use client";
import { useCallback, useSyncExternalStore } from "react";

export type Sfx = "click" | "pop" | "tick" | "whoosh" | "reveal" | "win" | "buzz" | "join";

type HowlCtor = typeof import("howler").Howl;
const cache = new Map<Sfx, InstanceType<HowlCtor>>();
let HowlRef: HowlCtor | null = null;
let unlocked = false;
const MUTE_KEY = "pt:muted";

if (typeof window !== "undefined") {
  // Never autoplay: audio unlocks only after the first user interaction.
  const unlock = () => {
    unlocked = true;
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

const muteListeners = new Set<() => void>();
function subscribeMute(l: () => void) {
  muteListeners.add(l);
  return () => muteListeners.delete(l);
}

async function load(name: Sfx) {
  if (!HowlRef) HowlRef = (await import("howler")).Howl;
  let h = cache.get(name);
  if (!h) {
    h = new HowlRef({ src: [`/sounds/${name}.wav`], volume: 0.6, preload: true });
    cache.set(name, h);
  }
  return h;
}

export function useSfx(enabled = true) {
  const muted = useSyncExternalStore(subscribeMute, () => localStorage.getItem(MUTE_KEY) === "1", () => false);
  const play = useCallback(
    (name: Sfx) => {
      if (!enabled || muted || !unlocked) return;
      void load(name).then((h) => h.play());
    },
    [enabled, muted],
  );
  const toggleMute = useCallback(() => {
    localStorage.setItem(MUTE_KEY, localStorage.getItem(MUTE_KEY) === "1" ? "0" : "1");
    muteListeners.forEach((l) => l());
  }, []);
  return { play, muted, toggleMute };
}

export function haptic(pattern: number | number[] = 12) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(pattern);
}
