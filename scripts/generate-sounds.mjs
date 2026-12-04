// Synthesises the small Plot Twist sound effects into public/sounds as WAV.
// Original, procedurally generated audio — no third-party samples.
import { mkdir, writeFile } from "node:fs/promises";

const RATE = 22050;

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.max(-1, Math.min(1, s)) * 32767, i * 2));
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const env = (t, dur, a = 0.005, r = 0.6) => (t < a ? t / a : Math.max(0, 1 - (t - a) / (dur * r)));
const square = (p) => (Math.sin(p) >= 0 ? 1 : -1);

function tone({ freqs, dur, type = "sine", vol = 0.4, slide = 0 }) {
  const n = Math.floor(RATE * dur);
  const out = new Float32Array(n);
  const seg = dur / freqs.length;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const k = Math.min(freqs.length - 1, Math.floor(t / seg));
    const f = freqs[k] * (1 + slide * (t / dur));
    phase += (2 * Math.PI * f) / RATE;
    const local = t - k * seg;
    const v = type === "square" ? square(phase) * 0.5 : type === "tri" ? (2 / Math.PI) * Math.asin(Math.sin(phase)) : Math.sin(phase);
    out[i] = v * vol * env(local, seg, 0.004, 0.9);
  }
  return out;
}

function noise(dur, vol = 0.25, sweep = true) {
  const n = Math.floor(RATE * dur);
  const out = new Float32Array(n);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const alpha = sweep ? 0.05 + 0.6 * (t / dur) : 0.3;
    last = last + alpha * (Math.random() * 2 - 1 - last);
    out[i] = last * vol * Math.sin(Math.PI * (t / dur));
  }
  return out;
}

// Wheel peg: a short woody click (pitched blip + noise transient).
function peg() {
  const dur = 0.035;
  const n = Math.floor(RATE * dur);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    phase += (2 * Math.PI * (1900 - 9000 * t)) / RATE;
    const e = Math.exp(-t * 140);
    out[i] = (Math.sin(phase) * 0.55 + (Math.random() * 2 - 1) * 0.35 * Math.exp(-t * 600)) * e * 0.5;
  }
  return out;
}

// Wheel landing: a low boom under a bright major-chord shimmer.
function land() {
  const dur = 1.1;
  const n = Math.floor(RATE * dur);
  const out = new Float32Array(n);
  let boom = 0;
  const bells = [1046.5, 1318.5, 1568, 2093];
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    boom += (2 * Math.PI * (45 + 110 * Math.exp(-t * 18))) / RATE;
    let v = Math.sin(boom) * Math.exp(-t * 6) * 0.7;
    bells.forEach((f, k) => {
      const tk = t - k * 0.035;
      if (tk > 0) v += Math.sin(2 * Math.PI * f * tk) * Math.exp(-tk * 4.5) * 0.12 * Math.min(1, tk / 0.004);
    });
    v += (Math.random() * 2 - 1) * Math.exp(-t * 40) * 0.25;
    out[i] = Math.tanh(v * 1.2) * 0.75;
  }
  return out;
}

const sounds = {
  click: tone({ freqs: [880], dur: 0.06, type: "tri", vol: 0.35 }),
  pop: tone({ freqs: [520, 1040], dur: 0.12, type: "sine", vol: 0.45 }),
  tick: tone({ freqs: [1400], dur: 0.03, type: "square", vol: 0.15 }),
  whoosh: noise(0.45, 0.5),
  reveal: tone({ freqs: [392, 523, 659, 784], dur: 0.48, type: "tri", vol: 0.4 }),
  win: tone({ freqs: [523, 659, 784, 1046, 784, 1046], dur: 0.9, type: "square", vol: 0.22 }),
  buzz: tone({ freqs: [180, 140], dur: 0.35, type: "square", vol: 0.25 }),
  join: tone({ freqs: [660, 990], dur: 0.18, type: "sine", vol: 0.4 }),
  peg: peg(),
  land: land(),
};

await mkdir("public/sounds", { recursive: true });
for (const [name, samples] of Object.entries(sounds)) await writeFile(`public/sounds/${name}.wav`, wav(samples));
console.log(`Wrote ${Object.keys(sounds).length} sounds to public/sounds`);
