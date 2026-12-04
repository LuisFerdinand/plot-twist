"use client";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { getMusicPref, getMusicVolume, musicEngine, setMusicPref, setMusicVolume, subscribeMusicPrefs } from "@/lib/audio/music-engine";
import { musicMood } from "@/lib/audio/music-mood";

/**
 * This device's music settings (separate from the sound-effects mute).
 * `defaultOn` applies until the player picks: hosts and TV displays default to
 * on, other phones to off, so a room full of phones doesn't play six copies.
 */
export function useMusicPrefs(defaultOn: boolean) {
  const pref = useSyncExternalStore(subscribeMusicPrefs, getMusicPref, () => null);
  const volume = useSyncExternalStore(subscribeMusicPrefs, getMusicVolume, () => 0.6);
  const enabled = pref === null ? defaultOn : pref === "1";
  const setEnabled = useCallback((on: boolean) => setMusicPref(on), []);
  const setVolume = useCallback((v: number) => setMusicVolume(v), []);
  return { enabled, volume, setEnabled, setVolume };
}

type PartyLike = Parameters<typeof musicMood>[0];

/** Keeps the music in step with the party: lobby, thinking, tense, and a stinger on results. */
export function usePartyMusic(party: PartyLike, enabled: boolean) {
  const mood = musicMood(party);
  const prevKey = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      musicEngine.setTarget(null);
      prevKey.current = mood.key;
      return;
    }
    const entering = prevKey.current !== null && prevKey.current !== mood.key;
    prevKey.current = mood.key;
    // The stinger only plays when results arrive live, not on a reload into them.
    if (mood.results && entering) musicEngine.playStinger(mood.track);
    else musicEngine.setTarget(mood.track);
  }, [enabled, mood.key, mood.track, mood.results]);

  useEffect(() => () => musicEngine.setTarget(null), []);
}
