/**
 * Browsers block audio until the user interacts with the page. Sound effects
 * and music both wait for the first pointer or key press: nothing autoplays.
 */
let unlocked = false;
/** Mobile browsers only grant audio on some of these (touchend, click), so listen to all. */
export const GESTURES = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;
const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  // A tap earlier in this tab (e.g. the button that opened the party) already counts.
  unlocked = navigator.userActivation?.hasBeenActive ?? false;
  const unlock = () => {
    unlocked = true;
    for (const e of GESTURES) window.removeEventListener(e, unlock, true);
    listeners.forEach((l) => l());
    listeners.clear();
  };
  for (const e of GESTURES) window.addEventListener(e, unlock, true);
}

export function isAudioUnlocked() {
  return unlocked;
}

/** Runs `cb` once audio is allowed (immediately if it already is). */
export function onAudioUnlock(cb: () => void): () => void {
  if (unlocked) {
    cb();
    return () => {};
  }
  listeners.add(cb);
  return () => listeners.delete(cb);
}
