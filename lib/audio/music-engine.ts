/**
 * Background music player (Web Audio). One shared engine per tab:
 *
 * - Nothing plays before the user's first tap or key press (see ./unlock).
 * - Tracks are synthesised in a Web Worker on first use (no downloads) and
 *   looped gaplessly; switching tracks crossfades.
 * - Sound effects duck the music for a moment (`duckMusic`).
 * - The device's music on/off and volume are saved in localStorage, separate
 *   from the sound-effects mute.
 * - Audio suspends while the tab is hidden, to save battery.
 */
import { GESTURES, isAudioUnlocked, onAudioUnlock } from "./unlock";
import type { RenderedTrack, TrackName } from "./music-synth";

const ON_KEY = "pt:music";
const VOL_KEY = "pt:music-vol";
const DEFAULT_VOLUME = 0.6;
const CROSSFADE_S = 1.4;
/** Matches MUSIC_SAMPLE_RATE in ./music-synth (kept here so the synth stays out of the main bundle). */
const SAMPLE_RATE = 22050;

// ------------------------------------------------------------------ prefs

const prefListeners = new Set<() => void>();
export function subscribeMusicPrefs(l: () => void) {
  prefListeners.add(l);
  return () => {
    prefListeners.delete(l);
  };
}
const notify = () => prefListeners.forEach((l) => l());

/** "1" | "0" | null (never chosen: the caller's default applies). */
export function getMusicPref(): string | null {
  return localStorage.getItem(ON_KEY);
}
export function setMusicPref(on: boolean) {
  localStorage.setItem(ON_KEY, on ? "1" : "0");
  if (on) engine.prime();
  notify();
}
export function getMusicVolume(): number {
  const v = Number(localStorage.getItem(VOL_KEY));
  return localStorage.getItem(VOL_KEY) !== null && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_VOLUME;
}
export function setMusicVolume(v: number) {
  localStorage.setItem(VOL_KEY, String(Math.min(1, Math.max(0, v))));
  engine.applyVolume();
  notify();
}

// ----------------------------------------------------------------- engine

type Playing = { name: TrackName; src: AudioBufferSourceNode; gain: GainNode };
type Ctor = typeof AudioContext;

class MusicEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ducker: GainNode | null = null;
  private buffers = new Map<TrackName, AudioBuffer>();
  private pending = new Map<TrackName, Promise<AudioBuffer | null>>();
  private worker: Worker | null | undefined;
  private waiters = new Map<TrackName, (t: RenderedTrack | null) => void>();
  private current: Playing | null = null;
  private stinger: AudioBufferSourceNode | null = null;
  private target: TrackName | null = null;
  private waitingForUnlock = false;

  /** What should be playing (null = silence). Safe to call before audio is unlocked. */
  setTarget(name: TrackName | null) {
    this.target = name;
    if (!isAudioUnlocked()) {
      if (name && !this.waitingForUnlock) {
        this.waitingForUnlock = true;
        onAudioUnlock(() => {
          this.waitingForUnlock = false;
          this.prime();
          this.sync();
        });
      }
      return;
    }
    this.sync();
  }

  /** Plays the victory stinger, then `next` once it finishes. */
  playStinger(next: TrackName) {
    this.target = next;
    if (!isAudioUnlocked() || !this.prime()) return this.setTarget(next);
    const ctx = this.ctx!;
    this.fadeOut(0.25);
    void this.load("victory").then((buf) => {
      if (!buf || this.target !== next) return this.sync();
      this.stinger?.stop();
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ducker!);
      src.onended = () => {
        if (this.stinger === src) this.stinger = null;
        this.sync();
      };
      this.stinger = src;
      src.start();
    });
  }

  /** Briefly lowers the music so a sound effect cuts through. */
  duck() {
    const ctx = this.ctx;
    if (!ctx || !this.ducker || ctx.state !== "running") return;
    const g = this.ducker.gain;
    const now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.3, now + 0.04);
    g.setTargetAtTime(1, now + 0.35, 0.18);
  }

  applyVolume() {
    if (!this.ctx || !this.master) return;
    const v = getMusicVolume();
    this.master.gain.setTargetAtTime(v * v * 0.7, this.ctx.currentTime, 0.05);
  }

  /** Creates/resumes the audio context. Call from inside a user gesture when possible (iOS). */
  prime(): boolean {
    if (typeof window === "undefined") return false;
    if (!this.ctx) {
      const C: Ctor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
      if (!C) return false;
      this.ctx = new C();
      this.master = this.ctx.createGain();
      this.ducker = this.ctx.createGain();
      this.ducker.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.applyVolume();
      // Some mobile browsers start (or later put) the context in "suspended"; any tap resumes it.
      const resume = () => {
        if (this.ctx?.state === "suspended" && document.visibilityState === "visible" && this.target) void this.ctx.resume();
      };
      for (const e of GESTURES) window.addEventListener(e, resume, true);
      document.addEventListener("visibilitychange", () => {
        if (!this.ctx) return;
        if (document.visibilityState === "hidden") void this.ctx.suspend();
        else if (this.target) void this.ctx.resume();
      });
    }
    if (this.ctx.state === "suspended" && document.visibilityState === "visible") void this.ctx.resume();
    return true;
  }

  private sync() {
    if (!isAudioUnlocked()) return;
    if (this.target === null) {
      this.fadeOut(0.8);
      this.stinger?.stop();
      this.stinger = null;
      if (this.ctx && this.ctx.state === "running") {
        const ctx = this.ctx;
        setTimeout(() => this.target === null && ctx.state === "running" && void ctx.suspend(), 1000);
      }
      return;
    }
    if (!this.prime()) return;
    if (this.stinger) return; // the stinger's onended calls sync again
    const name = this.target;
    if (this.current?.name === name) return;
    this.fadeOut(CROSSFADE_S);
    void this.load(name).then((buf) => {
      if (!buf || this.target !== name || this.current?.name === name || this.stinger) return;
      const ctx = this.ctx!;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1, ctx.currentTime + CROSSFADE_S);
      gain.connect(this.ducker!);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(gain);
      src.start();
      this.current = { name, src, gain };
      // Warm up the other loops in the background so later switches are instant.
      for (const other of ["lobby", "game", "tense", "victory"] as TrackName[]) void this.load(other);
    });
  }

  private fadeOut(seconds: number) {
    const cur = this.current;
    if (!cur || !this.ctx) return;
    this.current = null;
    const now = this.ctx.currentTime;
    cur.gain.gain.cancelScheduledValues(now);
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, now);
    cur.gain.gain.linearRampToValueAtTime(0, now + seconds);
    cur.src.stop(now + seconds + 0.05);
    cur.src.onended = () => cur.gain.disconnect();
  }

  private load(name: TrackName): Promise<AudioBuffer | null> {
    const ready = this.buffers.get(name);
    if (ready) return Promise.resolve(ready);
    let p = this.pending.get(name);
    if (!p) {
      p = this.render(name).then((t) => {
        if (!t || !this.ctx) return null;
        const buf = this.ctx.createBuffer(1, t.samples.length, t.sampleRate);
        buf.getChannelData(0).set(t.samples);
        this.buffers.set(name, buf);
        return buf;
      });
      this.pending.set(name, p);
    }
    return p;
  }

  private render(name: TrackName): Promise<RenderedTrack | null> {
    if (this.worker === undefined) {
      try {
        this.worker = new Worker(new URL("./music-worker.ts", import.meta.url), { type: "module" });
        this.worker.onmessage = (e: MessageEvent<RenderedTrack & { name: TrackName }>) => {
          this.waiters.get(e.data.name)?.(e.data);
          this.waiters.delete(e.data.name);
        };
        this.worker.onerror = () => {
          this.worker = null;
          this.waiters.forEach((w) => w(null));
          this.waiters.clear();
        };
      } catch {
        this.worker = null;
      }
    }
    if (this.worker) {
      const w = this.worker;
      return new Promise((resolve) => {
        this.waiters.set(name, (t) => (t ? resolve(t) : this.renderInline(name).then(resolve)));
        w.postMessage({ name, sampleRate: SAMPLE_RATE });
      });
    }
    return this.renderInline(name);
  }

  /** Fallback when workers are unavailable: render on the main thread after a frame. */
  private renderInline(name: TrackName): Promise<RenderedTrack | null> {
    return import("./music-synth").then(
      (m) => new Promise((resolve) => setTimeout(() => resolve(m.renderTrack(name, SAMPLE_RATE)), 16)),
      () => null,
    );
  }
}

const engine = new MusicEngine();

export const musicEngine = engine;

/** Called by the sound-effects player so effects cut through the music. */
export function duckMusic() {
  engine.duck();
}
