#!/usr/bin/env node
/**
 * The promo's sound: soft effects only, no music, synthesised here (no samples). The tap tick,
 * set latch and record chord follow the app's own sounds (src/lib/sound-effects.ts, DESIGN.md
 * "Sound and vibration"); whooshes are filtered noise. Cue times follow src/promo/timeline.json and the scenes.
 * Writes public/promo/sfx.wav (48 kHz stereo).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const TL = JSON.parse(readFileSync(join(import.meta.dirname, "../src/promo/timeline.json"), "utf8"));
const SR = 48_000;
const DURATION = TL.duration;
const N = DURATION * SR;
const L = new Float32Array(N);
const R = new Float32Array(N);

let seed = 0x2545f491;
const rand = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return ((seed >>> 0) / 4294967296) * 2 - 1;
};

function put(at, buf, gain = 1, pan = 0) {
  const s = Math.round(at * SR);
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < buf.length; i++) {
    const j = s + i;
    if (j < 0 || j >= N) continue;
    L[j] += buf[i] * gl;
    R[j] += buf[i] * gr;
  }
}

/** A tone gliding from `from` to `to`, quick attack, exponential release. */
function tone({ type = "sine", from, to = from, dur, attack = 0.003, curve = 5 }) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    ph += (from * Math.pow(to / from, k)) / SR;
    const x = ph % 1;
    const w = type === "tri" ? 1 - 4 * Math.abs(((ph + 0.25) % 1) - 0.5) : Math.sin(2 * Math.PI * x);
    out[i] = w * Math.min(1, i / (attack * SR)) * Math.exp(-curve * k);
  }
  return out;
}

/** Band-passed noise swept from f0 to f1, shaped by a rise and fall: a whoosh. */
function whoosh({ dur, f0, f1, q = 1.2, peak = 0.5 }) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const f = f0 * Math.pow(f1 / f0, k);
    const w0 = (2 * Math.PI * f) / SR;
    const alpha = Math.sin(w0) / (2 * q);
    const b0 = alpha, b2 = -alpha, a0 = 1 + alpha, a1 = -2 * Math.cos(w0), a2 = 1 - alpha;
    const x = rand();
    const y = (b0 / a0) * x + (b2 / a0) * x2 - (a1 / a0) * y1 - (a2 / a0) * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    const env = k < peak ? Math.pow(k / peak, 2) : Math.pow(1 - (k - peak) / (1 - peak), 2.2);
    out[i] = y * env;
  }
  return out;
}

const tick = (at, g = 0.32, pan = 0) => put(at, tone({ type: "tri", from: 1400, to: 300, dur: 0.012, curve: 2 }), g, pan);
const latch = (at, g = 0.3) => {
  put(at, tone({ type: "tri", from: 600, dur: 0.05, curve: 4 }), g);
  put(at + 0.045, tone({ type: "tri", from: 900, dur: 0.07, curve: 4 }), g);
};
const pop = (at, g = 0.28, pan = 0) => {
  put(at, tone({ from: 220, to: 520, dur: 0.09, curve: 6 }), g, pan);
  put(at, tone({ type: "tri", from: 1800, to: 900, dur: 0.02, curve: 3 }), g * 0.4, pan);
};
const swish = (at, dur = 0.45, g = 0.22, f0 = 600, f1 = 3200, pan = 0) => put(at, whoosh({ dur, f0, f1 }), g, pan);
const thump = (at, g = 0.4) => put(at, tone({ from: 120, to: 55, dur: 0.35, curve: 7 }), g);

// Old cues (the first cut's clock) are placed through timeline.json's segments; a cue whose
// moment was cut is dropped. New scenes give film times directly.
const N_ = (old) => {
  for (const [a, b, c, d] of TL.segments) if (d > c && old >= c && old < d) return a + ((old - c) / (d - c)) * (b - a);
  return null;
};
const at = (old, fn) => {
  const t = N_(old);
  if (t !== null) fn(t);
};

// Act one: notes fly in and scatter; bars drop, the app stalls; the slot spins; fog and a search.
for (const t of [0.7, 1.15, 1.9, 2.45, 3.05, 3.5]) swish(t, 0.45, 0.12, 700, 2600, rand() * 0.6);
for (const t of [0.95, 1.4, 2.15, 2.7, 3.3, 3.75]) put(t, tone({ from: 180, to: 120, dur: 0.12, curve: 6 }), 0.12);
swish(4.35, 0.9, 0.26, 3000, 400);
for (let i = 0; i < 6; i++) put(4.5 + i * 0.09, tone({ from: 160 - i * 8, to: 90, dur: 0.14, curve: 6 }), 0.1, rand() * 0.8);
pop(6.1, 0.24);
[7.35, 7.15, 6.95, 6.75].forEach((t, i) => put(t, tone({ type: "tri", from: 900 - i * 120, to: 200, dur: 0.18, curve: 4 }), 0.14, i / 2 - 0.75));
pop(7.6, 0.3);
swish(8.05, 0.6, 0.16, 300, 1600);
for (let i = 0; i < 10; i++) put(8.3 + i * 0.1, tone({ type: "tri", from: 1200, dur: 0.01, curve: 2 }), 0.06);
swish(9.65, 1.0, 0.14, 5000, 1200);
swish(11.35, 0.6, 0.18, 300, 1800, -0.5);
thump(11.6, 0.3);
for (let i = 0; i < 17; i++) tick(11.7 + i * 0.05, 0.12);
tick(12.55, 0.35);
pop(12.8, 0.3);
swish(14.55, 0.6, 0.16, 300, 1600);
for (let i = 0; i < 8; i++) put(14.75 + i * 0.07, tone({ from: 300 + i * 30, dur: 0.08, curve: 5 }), 0.06);
swish(15.7, 0.8, 0.14, 2400, 500);
swish(16.1, 1.4, 0.08, 800, 1600, -0.4);
for (let i = 0; i < 4; i++) pop(17.95 + i * 0.08, 0.16, i % 2 ? 0.4 : -0.4);
for (let i = 0; i < 4; i++) put(18.45 + i * 0.04, tone({ type: "tri", from: 2600, to: 1800, dur: 0.04, curve: 3 }), 0.1, i % 2 ? 0.5 : -0.5);
at(2.95, (t) => tick(t, 0.4));
at(3.05, (t) => swish(t, 0.35, 0.3, 4000, 9000));
at(3.05, (t) => { for (let i = 0; i < 18; i++) put(t + i * 0.05, tone({ from: 2400 + rand() * 900, dur: 0.05, curve: 6 }), 0.05, rand() * 0.8); });
at(3.2, (t) => swish(t, 1.0, 0.24, 300, 2600));
at(4.15, (t) => thump(t, 0.45));
at(4.18, (t) => latch(t, 0.3));
at(4.6, (t) => swish(t, 0.75, 0.2, 200, 900));
at(5.4, (t) => swish(t, 0.7, 0.18, 900, 200));
at(5.9, (t) => swish(t, 1.0, 0.24, 180, 1200));

// Library.
for (const o of [7.35, 7.85, 9.9, 11.7, 12.1]) at(o, (t) => tick(t, 0.34));
at(8.2, (t) => swish(t, 1.8, 0.1, 1500, 4000));
at(10.3, (t) => swish(t, 1.6, 0.1, 1500, 4000));
at(8.3, (t) => pop(t, 0.26, -0.4));
at(10.35, (t) => pop(t, 0.26, 0.4));
at(11.75, (t) => pop(t, 0.26, -0.4));
at(12.2, (t) => swish(t, 1.1, 0.2, 250, 1600));

// Last week's weight lit, then the +2.5 taps, the line, the set ticked.
pop(31.9, 0.22, -0.2);
tick(32.2, 0.25);
for (const o of [14.15, 14.75, 15.35]) at(o, (t) => tick(t, 0.4));
at(15.0, (t) => put(t, tone({ from: 330, to: 660, dur: 2.2, curve: 1.2, attack: 0.3 }), 0.05));
at(16.25, (t) => latch(t, 0.34));

// Rest: the pill drops, opens; two swipes; the whip pan.
at(17.4, (t) => swish(t, 0.5, 0.16, 2000, 600));
at(18.7, (t) => put(t, tone({ from: 440, to: 660, dur: 0.6, curve: 3, attack: 0.08 }), 0.08));
at(21.3, (t) => swish(t, 0.5, 0.12, 1200, 3000, 0.3));
at(22.6, (t) => swish(t, 0.5, 0.12, 1200, 3000, 0.3));
at(24.25, (t) => swish(t, 0.6, 0.32, 300, 5000));

// Progress: in from the right, down to the volume card, the ring, on to the phase page.
swish(48.3, 0.9, 0.14, 250, 1400);
pop(49.7, 0.22);
swish(50.95, 0.6, 0.14, 600, 2400, 0.3);

// Phase: the indicator on each word.
at(25.5, (t) => pop(t, 0.2, 0.3));
for (const t of [51.9, 52.45, 52.95, 53.85]) tick(t, 0.36, 0.2);

// Offline: the switch, two sets ticked, the browser slides in.
at(31.85, (t) => tick(t, 0.45, 0.5));
at(31.9, (t) => put(t, tone({ type: "tri", from: 880, dur: 0.08, curve: 4 }), 0.12, 0.5));
at(32.25, (t) => latch(t, 0.32));
at(32.95, (t) => latch(t, 0.32));
at(33.7, (t) => swish(t, 0.9, 0.18, 300, 1800, 0.4));

// Data: browser away, airplane off, import, backup, export.
swish(61.49, 0.8, 0.16, 1800, 300, 0.4);
tick(61.85, 0.4, 0.5);
swish(61.75, 0.5, 0.12, 600, 2400);
for (const t of [62.2, 64.35, 66.75]) pop(t, 0.24, -0.4);
swish(63.3, 0.7, 0.16, 400, 2200, -0.4);
tick(63.4, 0.36);
latch(63.95, 0.26);
tick(66.8, 0.36);
swish(66.95, 0.7, 0.16, 2200, 500, 0.4);

// Appearance: theme switches, colours, icon.
swish(67.85, 0.5, 0.12, 600, 2400);
for (const t of [68.0, 68.65, 71.5]) tick(t, 0.36, -0.3);
for (const t of [68.05, 68.7, 71.55, 72.2]) swish(t, 0.55, 0.13, 300, 1500);
swish(69.1, 0.5, 0.12, 600, 2400);
swish(70.9, 0.5, 0.12, 600, 2400);
for (const t of [69.4, 69.9, 70.4]) tick(t, 0.38);

// Share: tap, the frame grows, three swipes, the Video switch, the flip, the streak.
at(38.35, (t) => tick(t, 0.4));
at(38.45, (t) => swish(t, 0.75, 0.22, 200, 1800));
for (const o of [39.55, 40.35, 41.25]) at(o, (t) => swish(t, 0.4, 0.14, 1400, 3500, -0.3));
at(41.2, (t) => tick(t, 0.36));
at(43.0, (t) => swish(t, 0.6, 0.24, 400, 2400));
[440, 554, 659, 880].forEach((f, i) => put(77.6 + i * 0.07, tone({ from: f, dur: 0.5, curve: 4 }), 0.1));

// Close: the card folds into the mark, beta, the address with its shine, the feedback line.
at(45.35, (t) => swish(t, 0.7, 0.2, 2400, 300));
thump(78.45, 0.4);
latch(78.5, 0.26);
pop(80.85, 0.28);
pop(82.6, 0.3);
[523, 659, 784, 1047].forEach((f, i) => put(82.7 + i * 0.06, tone({ from: f, dur: 1.2, curve: 3.5 }), 0.07));
swish(83.3, 0.8, 0.1, 3000, 7000);
pop(85.35, 0.24);

// Under the voice the effects sit lower, easing in and out over 0.15 s.
for (let i = 0; i < N; i++) {
  const t = i / SR;
  let duck = 1;
  for (const [a, b] of TL.voLines) {
    const k = Math.min(1, Math.max(0, (t - a + 0.15) / 0.15)) * Math.min(1, Math.max(0, (b + 0.15 - t) / 0.15));
    duck = Math.min(duck, 1 - 0.45 * k);
  }
  L[i] *= duck;
  R[i] *= duck;
}

// Soft limiter and 16-bit stereo WAV.
const pcm = Buffer.alloc(44 + N * 4);
pcm.write("RIFF", 0);
pcm.writeUInt32LE(36 + N * 4, 4);
pcm.write("WAVEfmt ", 8);
pcm.writeUInt32LE(16, 16);
pcm.writeUInt16LE(1, 20);
pcm.writeUInt16LE(2, 22);
pcm.writeUInt32LE(SR, 24);
pcm.writeUInt32LE(SR * 4, 28);
pcm.writeUInt16LE(4, 32);
pcm.writeUInt16LE(16, 34);
pcm.write("data", 36);
pcm.writeUInt32LE(N * 4, 40);
const lim = (v) => Math.tanh(v * 1.2) / Math.tanh(1.2);
for (let i = 0; i < N; i++) {
  pcm.writeInt16LE(Math.round(lim(L[i]) * 32000), 44 + i * 4);
  pcm.writeInt16LE(Math.round(lim(R[i]) * 32000), 46 + i * 4);
}
writeFileSync(join(import.meta.dirname, "../public/promo/sfx.wav"), pcm);
console.log("public/promo/sfx.wav");
