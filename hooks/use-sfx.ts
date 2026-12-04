"use client";
import { useCallback, useSyncExternalStore } from "react";
import { duckMusic } from "@/lib/audio/music-engine";
import { isAudioUnlocked } from "@/lib/audio/unlock";

export type Sfx = "click" | "pop" | "tick" | "whoosh" | "reveal" | "win" | "buzz" | "join" | "peg" | "land";

type HowlCtor = typeof import("howler").Howl;
const cache = new Map<Sfx, InstanceType<HowlCtor>>();
let HowlRef: HowlCtor | null = null;
const MUTE_KEY = "pt:muted";
/** The wheel's peg ticks are quieter so a fast spin doesn't drown everything. */
const VOLUME: Partial<Record<Sfx, number>> = { peg: 0.35, land: 0.8 };

const muteListeners = new Set<() => void>();
function subscribeMute(l: () => void) {
  muteListeners.add(l);
  return () => muteListeners.delete(l);
}

async function load(name: Sfx) {
  if (!HowlRef) HowlRef = (await import("howler")).Howl;
  let h = cache.get(name);
  if (!h) {
    h = new HowlRef({ src: [`/sounds/${name}.wav`], volume: VOLUME[name] ?? 0.6, preload: true });
    cache.set(name, h);
  }
  return h;
}

export function useSfx(enabled = true) {
  const muted = useSyncExternalStore(subscribeMute, () => localStorage.getItem(MUTE_KEY) === "1", () => false);
  const play = useCallback(
    (name: Sfx) => {
      // Never autoplay: audio unlocks only after the first user interaction.
      if (!enabled || muted || !isAudioUnlocked()) return;
      void load(name).then((h) => {
        h.play();
        if (name !== "peg") duckMusic();
      });
    },
    [enabled, muted],
  );
  const toggleMute = useCallback(() => {
    localStorage.setItem(MUTE_KEY, localStorage.getItem(MUTE_KEY) === "1" ? "0" : "1");
    muteListeners.forEach((l) => l());
  }, []);
  /** Preloads sounds so the first play has no decode delay (e.g. the wheel's ticks). */
  const preload = useCallback((...names: Sfx[]) => names.forEach((n) => void load(n)), []);
  return { play, muted, toggleMute, preload };
}

export function haptic(pattern: number | number[] = 12) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(pattern);
}
