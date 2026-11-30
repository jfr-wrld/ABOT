#!/usr/bin/env node
/**
 * The promo's sound: soft effects only, no music, synthesised here (no samples). The tap tick,
 * set latch and record chord follow the app's own sounds (src/lib/sound-effects.ts, DESIGN.md
 * "Sound and vibration"); whooshes are filtered noise. Cue times match src/promo/Promo.tsx.
 * Writes public/promo/sfx.wav (48 kHz stereo).
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const SR = 48_000;
const DURATION = 50;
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

// Hook: two lines pop, a snap, the burst, the swirl in, the mark locks, two ripples.
pop(0.25, 0.3);
pop(1.45, 0.3);
tick(2.95, 0.4);
swish(3.05, 0.35, 0.3, 4000, 9000);
for (let i = 0; i < 18; i++) put(3.05 + i * 0.05, tone({ from: 2400 + rand() * 900, dur: 0.05, curve: 6 }), 0.05, rand() * 0.8);
swish(3.2, 1.0, 0.24, 300, 2600);
thump(4.15, 0.45);
latch(4.18, 0.3);
swish(4.6, 0.75, 0.2, 200, 900);
swish(5.4, 0.7, 0.18, 900, 200);
swish(5.9, 1.0, 0.24, 180, 1200);

// Library.
for (const at of [7.35, 7.85, 9.9, 11.7, 12.1]) tick(at, 0.34);
swish(8.2, 1.4, 0.1, 1500, 4000);
swish(10.3, 1.2, 0.1, 1500, 4000);
pop(8.3, 0.26, -0.4);
pop(10.35, 0.26, 0.4);
pop(11.75, 0.26, -0.4);
swish(12.2, 0.9, 0.2, 250, 1600);

// Workout: three +2.5 taps, a rising line, the set ticked.
for (const at of [14.15, 14.75, 15.35]) tick(at, 0.4);
put(15.0, tone({ from: 330, to: 660, dur: 1.6, curve: 1.2, attack: 0.3 }), 0.05);
latch(16.25, 0.34);

// Rest: the pill drops, opens; two swipes; the whip pan.
swish(17.4, 0.5, 0.16, 2000, 600);
put(18.7, tone({ from: 440, to: 660, dur: 0.6, curve: 3, attack: 0.08 }), 0.08);
swish(21.3, 0.5, 0.12, 1200, 3000, 0.3);
swish(22.6, 0.5, 0.12, 1200, 3000, 0.3);
swish(24.25, 0.6, 0.32, 300, 5000);

// Phase: the indicator slides from chip to chip.
pop(25.5, 0.2, 0.3);
for (const at of [26.2, 27.3, 28.4, 29.5]) tick(at, 0.36, 0.2);

// Offline: the switch, two sets ticked, the browser slides in.
tick(31.85, 0.45, 0.5);
put(31.9, tone({ type: "tri", from: 880, dur: 0.08, curve: 4 }), 0.12, 0.5);
latch(32.25, 0.32);
latch(32.95, 0.32);
swish(33.7, 0.9, 0.18, 300, 1800, 0.4);

// Share: tap, the frame grows, three swipes, the Video switch, the flip, the streak.
swish(37.2, 0.7, 0.14, 250, 1200, -0.4);
tick(38.35, 0.4);
swish(38.45, 0.75, 0.22, 200, 1800);
for (const at of [39.55, 40.35, 41.25]) swish(at, 0.45, 0.14, 1400, 3500, -0.3);
tick(41.2, 0.36);
swish(43.0, 0.75, 0.24, 400, 2400);
[440, 554, 659, 880].forEach((f, i) => put(43.9 + i * 0.07, tone({ from: f, dur: 0.5, curve: 4 }), 0.1));

// Close: the card folds into the mark, the address lands.
swish(45.35, 0.85, 0.2, 2400, 300);
thump(46.05, 0.4);
latch(46.1, 0.26);
pop(47.1, 0.3);
[523, 659, 784, 1047].forEach((f, i) => put(47.2 + i * 0.06, tone({ from: f, dur: 1.2, curve: 3.5 }), 0.07));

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
