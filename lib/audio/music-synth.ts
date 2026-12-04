/**
 * Original, procedurally generated Plot Twist music. Nothing is downloaded:
 * each track is synthesised on the device into a sample buffer the first time
 * it is needed (a few tens of milliseconds), then looped gaplessly by the
 * music engine. Deterministic (seeded), pure and free of browser APIs, so it
 * can be unit tested.
 *
 * Loops wrap note tails and echoes around to the start, so the seam is silent.
 */

export type TrackName = "lobby" | "game" | "tense" | "victory";
export type RenderedTrack = { samples: Float32Array; sampleRate: number; loop: boolean };

export const MUSIC_SAMPLE_RATE = 22050;

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Bus {
  readonly data: Float32Array;
  constructor(
    readonly sr: number,
    readonly len: number,
    readonly loop: boolean,
  ) {
    this.data = new Float32Array(len);
  }
  add(i: number, v: number) {
    if (this.loop) this.data[((i % this.len) + this.len) % this.len] += v;
    else if (i >= 0 && i < this.len) this.data[i] += v;
  }
}

// ---------------------------------------------------------------- instruments

/** Karplus-Strong plucked string. */
function pluck(b: Bus, rng: () => number, t0: number, midi: number, dur: number, vol: number, bright = 0.5) {
  const period = Math.max(2, Math.round(b.sr / mtof(midi) - 0.5));
  const line = new Float32Array(period);
  let p = 0;
  for (let i = 0; i < period; i++) {
    p = p * (1 - bright) + (rng() * 2 - 1) * bright;
    line[i] = p;
  }
  const start = Math.floor(t0 * b.sr);
  const n = Math.floor(dur * b.sr);
  const rel = Math.min(n, Math.floor(0.03 * b.sr));
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const cur = line[idx];
    const nxt = line[(idx + 1) % period];
    line[idx] = (cur + nxt) * 0.4985;
    idx = (idx + 1) % period;
    const env = i > n - rel ? (n - i) / rel : 1;
    b.add(start + i, cur * vol * env);
  }
}

/** Marimba / bell: fundamental plus a fast-decaying high partial. */
function mallet(b: Bus, t0: number, midi: number, dur: number, vol: number, partial = 3.98, decay = 5) {
  const f = mtof(midi);
  const start = Math.floor(t0 * b.sr);
  const n = Math.floor(dur * b.sr);
  for (let i = 0; i < n; i++) {
    const t = i / b.sr;
    const a = Math.min(1, t / 0.002);
    const v = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * decay) + 0.35 * Math.sin(2 * Math.PI * f * partial * t) * Math.exp(-t * decay * 4);
    b.add(start + i, v * a * vol * Math.min(1, (n - i) / (0.02 * b.sr)));
  }
}

/** Round bass: triangle with a sine sub. */
function bass(b: Bus, t0: number, midi: number, dur: number, vol: number) {
  const f = mtof(midi);
  const start = Math.floor(t0 * b.sr);
  const n = Math.floor(dur * b.sr);
  const rel = Math.floor(0.05 * b.sr);
  for (let i = 0; i < n; i++) {
    const t = i / b.sr;
    const ph = f * t;
    const tri = 4 * Math.abs(ph - Math.floor(ph + 0.5)) - 1;
    const env = Math.min(1, t / 0.006) * (0.65 + 0.35 * Math.exp(-t * 8)) * Math.min(1, (n - i) / rel);
    b.add(start + i, (tri * 0.6 + Math.sin(2 * Math.PI * ph) * 0.6) * env * vol);
  }
}

/** Sawtooth voice through a one-pole low-pass whose cutoff follows an envelope. */
function saw(b: Bus, t0: number, midi: number, dur: number, vol: number, opts: { attack: number; release: number; cutoff: number; cutoffEnv?: number; detune?: number }) {
  const f = mtof(midi) * (1 + (opts.detune ?? 0));
  const start = Math.floor(t0 * b.sr);
  const n = Math.floor((dur + opts.release) * b.sr);
  const hold = dur * b.sr;
  let y = 0;
  for (let i = 0; i < n; i++) {
    const t = i / b.sr;
    const ph = f * t;
    const x = 2 * (ph - Math.floor(ph + 0.5));
    const cutoff = opts.cutoff + (opts.cutoffEnv ?? 0) * Math.exp(-t * 6);
    const a = 1 - Math.exp((-2 * Math.PI * cutoff) / b.sr);
    y += a * (x - y);
    const env = Math.min(1, t / opts.attack) * (i < hold ? 1 : Math.max(0, 1 - (i - hold) / (opts.release * b.sr)));
    b.add(start + i, y * env * vol);
  }
}

function pad(b: Bus, t0: number, notes: number[], dur: number, vol: number, cutoff = 900) {
  for (const m of notes) {
    saw(b, t0, m, dur, vol, { attack: 0.5, release: 0.6, cutoff, detune: 0.004 });
    saw(b, t0, m, dur, vol, { attack: 0.5, release: 0.6, cutoff, detune: -0.004 });
  }
}

function kick(b: Bus, t0: number, vol: number, low = 45) {
  const start = Math.floor(t0 * b.sr);
  const n = Math.floor(0.3 * b.sr);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / b.sr;
    ph += (2 * Math.PI * (low + 110 * Math.exp(-t * 30))) / b.sr;
    b.add(start + i, Math.sin(ph) * Math.exp(-t * 9) * vol);
  }
}

/** Noise hit: high-passed for hats, band-limited for snaps. */
function noiseHit(b: Bus, rng: () => number, t0: number, vol: number, decay: number, kind: "hat" | "snap") {
  const start = Math.floor(t0 * b.sr);
  const n = Math.floor((6 / decay) * b.sr);
  let prev = 0;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / b.sr;
    const x = rng() * 2 - 1;
    let v: number;
    if (kind === "hat") {
      v = x - prev;
      prev = x;
    } else {
      lp += 0.35 * (x - lp);
      v = lp - prev;
      prev = lp;
    }
    b.add(start + i, v * Math.exp(-t * decay) * vol);
  }
}

/** Filtered noise that swells from silence (riser / cymbal swell). */
function swell(b: Bus, rng: () => number, t0: number, dur: number, vol: number, fadeIn: boolean) {
  const start = Math.floor(t0 * b.sr);
  const n = Math.floor(dur * b.sr);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const x = rng() * 2 - 1;
    const p = i / n;
    const env = fadeIn ? p * p : Math.exp(-p * 4);
    b.add(start + i, (x - prev * 0.6) * env * vol);
    prev = x;
  }
}

/** Multi-tap echo (wraps around for loops). */
function echo(src: Bus, delay: number, feedback: number, taps = 4): Bus {
  const out = new Bus(src.sr, src.len, src.loop);
  const d = Math.floor(delay * src.sr);
  out.data.set(src.data);
  for (let k = 1; k <= taps; k++) {
    const g = Math.pow(feedback, k);
    for (let i = 0; i < src.len; i++) {
      const j = i - k * d;
      if (src.loop) out.data[i] += src.data[((j % src.len) + src.len) % src.len] * g;
      else if (j >= 0) out.data[i] += src.data[j] * g;
    }
  }
  return out;
}

function mix(len: number, peak: number, buses: Bus[]): Float32Array {
  const out = new Float32Array(len);
  for (const b of buses) for (let i = 0; i < len; i++) out[i] += b.data[i];
  let max = 0;
  for (let i = 0; i < len; i++) max = Math.max(max, Math.abs(out[i]));
  const g = max > 0 ? peak / max : 1;
  for (let i = 0; i < len; i++) out[i] = Math.tanh(out[i] * g * 1.1) / Math.tanh(1.1);
  return out;
}

// --------------------------------------------------------------------- tracks

/** Chill lobby loop: F major, 100 BPM, 8 bars. */
function lobby(sr: number): RenderedTrack {
  const beat = 60 / 100;
  const len = Math.round(32 * beat * sr);
  const rng = mulberry32(101);
  const mk = () => new Bus(sr, len, true);
  const [pads, arp, low, drums] = [mk(), mk(), mk(), mk()];
  const chords: Array<[number, number[]]> = [
    [41, [53, 57, 60, 64]],
    [45, [57, 60, 64, 67]],
    [46, [58, 62, 65, 69]],
    [43, [55, 58, 62, 65]],
  ];
  const pattern = [0, 1, 2, 3, 2, 1, 3, 2];
  for (let bar = 0; bar < 8; bar++) {
    const [root, notes] = chords[Math.floor(bar / 2)];
    const last = bar === 7;
    const tones = last ? [60, 64, 67, 70] : notes;
    const bassRoot = last ? 36 : root;
    const t = bar * 4 * beat;
    if (bar % 2 === 0) pad(pads, t, notes, 8 * beat - 0.3, 0.035);
    for (let s = 0; s < 8; s++) pluck(arp, rng, t + s * beat * 0.5, tones[pattern[s]] + 12, 0.9, s % 2 ? 0.12 : 0.16, 0.45);
    bass(low, t, bassRoot, beat * 1.4, 0.3);
    bass(low, t + 2.5 * beat, bassRoot, beat * 0.4, 0.22);
    bass(low, t + 3 * beat, bassRoot + 7, beat * 0.9, 0.24);
    kick(drums, t, 0.38);
    kick(drums, t + 2 * beat, 0.3);
    for (let s = 0; s < 4; s++) noiseHit(drums, rng, t + (s + 0.5) * beat, 0.05, 60, "hat");
    noiseHit(drums, rng, t + beat, 0.09, 30, "snap");
    noiseHit(drums, rng, t + 3 * beat, 0.09, 30, "snap");
  }
  return { samples: mix(len, 0.8, [pads, echo(arp, beat * 0.75, 0.32), low, drums]), sampleRate: sr, loop: true };
}

/** Playful "thinking" loop: D dorian, 96 BPM, marimba over a walking pizzicato bass. */
function game(sr: number): RenderedTrack {
  const beat = 60 / 96;
  const len = Math.round(32 * beat * sr);
  const rng = mulberry32(202);
  const mk = () => new Bus(sr, len, true);
  const [pads, lead, low, drums] = [mk(), mk(), mk(), mk()];
  const chords: number[][] = [
    [50, 53, 57, 60],
    [55, 59, 62, 65],
    [50, 53, 57, 60],
    [55, 59, 62, 65],
    [58, 62, 65, 69],
    [60, 64, 67, 72],
    [57, 60, 64, 67],
    [57, 61, 64, 67],
  ];
  const scale = [62, 65, 67, 69, 72, 74, 77, 79];
  // A two-bar motif, generated once and reused (shifted) so the melody repeats like a hook.
  const motif: Array<{ step: number; deg: number; len: number }> = [];
  for (let step = 0; step < 16; step++) {
    if (step === 0 || rng() < 0.42) motif.push({ step, deg: Math.floor(rng() * 6), len: rng() < 0.3 ? 2 : 1 });
  }
  for (let bar = 0; bar < 8; bar++) {
    const notes = chords[bar];
    const t = bar * 4 * beat;
    pad(pads, t, notes.slice(0, 3), 4 * beat - 0.2, 0.018, 700);
    const root = notes[0] - 12;
    [0, 7, 12, 7].forEach((iv, k) => pluck(low, rng, t + k * beat, root + iv - (root + iv > 52 ? 12 : 0), beat * 0.95, 0.34, 0.7));
    kick(drums, t, 0.3);
    for (let s = 0; s < 8; s++) noiseHit(drums, rng, t + s * beat * 0.5, s % 2 ? 0.045 : 0.025, 70, "hat");
    noiseHit(drums, rng, t + beat, 0.1, 28, "snap");
    noiseHit(drums, rng, t + 3 * beat, 0.1, 28, "snap");
  }
  for (let rep = 0; rep < 4; rep++) {
    const shift = rep === 2 ? 2 : rep === 3 ? 1 : 0;
    for (const n of motif) {
      const t = rep * 8 * beat + n.step * beat * 0.5;
      const deg = Math.min(scale.length - 1, n.deg + shift);
      mallet(lead, t, scale[deg], 0.6 + n.len * 0.2, 0.15);
    }
  }
  return { samples: mix(len, 0.78, [pads, echo(lead, beat * 0.5, 0.25, 3), low, drums]), sampleRate: sr, loop: true };
}

/** Tense loop for votes and reveals: A minor, 124 BPM, pulsing bass and a ticking clock. */
function tense(sr: number): RenderedTrack {
  const beat = 60 / 124;
  const len = Math.round(32 * beat * sr);
  const rng = mulberry32(303);
  const mk = () => new Bus(sr, len, true);
  const [pads, pulse, bells, drums] = [mk(), mk(), mk(), mk()];
  const chords: Array<[number, number[]]> = [
    [45, [57, 60, 64]],
    [41, [53, 57, 60]],
    [38, [50, 53, 57]],
    [40, [52, 56, 59]],
  ];
  for (let bar = 0; bar < 8; bar++) {
    const [root, notes] = chords[Math.floor(bar / 2)];
    const t = bar * 4 * beat;
    if (bar % 2 === 0) pad(pads, t, notes, 8 * beat - 0.4, 0.03, 650);
    for (let s = 0; s < 16; s++) {
      saw(pulse, t + s * beat * 0.25, root, beat * 0.16, s % 4 === 0 ? 0.16 : 0.1, { attack: 0.004, release: 0.04, cutoff: 280, cutoffEnv: 900 });
    }
    kick(drums, t, 0.34, 40);
    kick(drums, t + 0.5 * beat, 0.2, 40);
    kick(drums, t + 2 * beat, 0.3, 40);
    for (let s = 0; s < 8; s++) noiseHit(drums, rng, t + s * beat * 0.5, s % 2 ? 0.03 : 0.06, 110, "hat");
    if (bar % 2 === 0) {
      mallet(bells, t, 88, 1.2, 0.07, 2.76, 3);
      mallet(bells, t + 2 * beat, 89, 1.2, 0.07, 2.76, 3);
    }
  }
  swell(drums, rng, 7 * 4 * beat, 4 * beat, 0.08, true);
  return { samples: mix(len, 0.78, [pads, pulse, echo(bells, beat * 0.75, 0.4), drums]), sampleRate: sr, loop: true };
}

/** Short victory stinger: brass fanfare into a big C major chord. */
function victory(sr: number): RenderedTrack {
  const len = Math.round(3.6 * sr);
  const rng = mulberry32(404);
  const mk = () => new Bus(sr, len, false);
  const [brass, sparkle, drums] = [mk(), mk(), mk()];
  const horn = (t: number, m: number, d: number, v: number) => {
    saw(brass, t, m, d, v, { attack: 0.015, release: 0.12, cutoff: 900, cutoffEnv: 2600, detune: 0.003 });
    saw(brass, t, m, d, v * 0.7, { attack: 0.015, release: 0.12, cutoff: 900, cutoffEnv: 2600, detune: -0.003 });
  };
  [
    [0, 67, 0.1],
    [0.12, 72, 0.1],
    [0.24, 76, 0.1],
    [0.36, 79, 0.28],
    [0.7, 76, 0.1],
    [0.82, 79, 0.12],
  ].forEach(([t, m, d]) => horn(t, m, d, 0.13));
  for (const m of [48, 60, 64, 67, 72, 76, 79]) horn(1.0, m, 1.6, m === 48 ? 0.14 : 0.08);
  [84, 88, 91, 96, 91, 96].forEach((m, k) => mallet(sparkle, 1.0 + k * 0.09, m, 1.4, 0.06, 2.76, 3.5));
  kick(drums, 0, 0.35, 50);
  kick(drums, 1.0, 0.6, 45);
  noiseHit(drums, rng, 0.36, 0.12, 25, "snap");
  noiseHit(drums, rng, 0.82, 0.12, 25, "snap");
  swell(drums, rng, 1.0, 2.4, 0.09, false);
  const out = mix(len, 0.82, [brass, echo(sparkle, 0.18, 0.35, 3), drums]);
  const fade = Math.floor(0.25 * sr);
  for (let i = 0; i < fade; i++) out[len - 1 - i] *= i / fade;
  return { samples: out, sampleRate: sr, loop: false };
}

const RENDERERS: Record<TrackName, (sr: number) => RenderedTrack> = { lobby, game, tense, victory };

export function renderTrack(name: TrackName, sampleRate = MUSIC_SAMPLE_RATE): RenderedTrack {
  return RENDERERS[name](sampleRate);
}
