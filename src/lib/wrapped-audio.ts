export const COUNT_IN = 8.74;
const order = [0, 1, 8, 2, 4, 3, 5, 9, 6, 10, 11, 12, 7, 13];
const extended = {
  order,
  starts: [11.72, 14.65, 17.58, 20.51, 23.44, 26.37, 29.30, 32.23, 35.16, 39.55, 43.94, 48.33, 52.72, 57.11],
  seconds: 61,
};
const quick = {
  order,
  starts: [2.98, 4.45, 5.91, 7.74, 9.21, 11.04, 12.87, 14.33, 15.8, 17.26, 19.09, 20.92, 22.75, 25.31],
  seconds: 27,
};
export const timeline = (full: boolean) => full ? extended : quick;
export function slideAt(seconds: number, full = false) {
  const { starts } = timeline(full);
  return starts.filter(at => seconds >= at).length - 1;
}

function slideLength(index: number, edition: typeof extended) {
  return (edition.starts[index + 1] ?? edition.seconds) - edition.starts[index];
}

// Use Full's animation clock for both editions so counters and transitions always finish.
export function chapterTime(seconds: number, full: boolean) {
  const edition = timeline(full);
  const pos = slideAt(seconds, full);
  if (pos < 0) return { pos, elapsed: seconds, length: edition.starts[0] };
  const length = slideLength(pos, extended);
  const progress = (seconds - edition.starts[pos]) / slideLength(pos, edition);
  return { pos, elapsed: progress * length, length };
}

export function settledTime(index: number, full: boolean) {
  const edition = timeline(full);
  return edition.starts[index] + 0.84 * slideLength(index, edition);
}

export function summaryTime(full: boolean) {
  return settledTime(order.indexOf(7), full);
}

export const SAMPLE_RATE = 48000;

// One score for the preview and the file. Each cue has its own pitch, attack and tail.
export function wrappedSounds(full = false) {
  const { starts, seconds } = timeline(full);
  const samples = new Float32Array(seconds * SAMPLE_RATE);
  function tone(at: number, hz: number, tail: number, volume: number, sweep = 0) {
    const start = Math.round(at * SAMPLE_RATE);
    for (let i = 0; i < tail * SAMPLE_RATE && start + i < samples.length; i++) {
      const t = i / SAMPLE_RATE;
      const phase = 2 * Math.PI * (hz * t + sweep * (1 - Math.exp(-18 * t)) / 18);
      const env = Math.min(1, t / 0.006) * Math.exp(-6 * t / tail) * Math.min(1, (tail - t) * 100);
      samples[start + i] += volume * env * (Math.sin(phase) + 0.14 * Math.sin(2 * phase));
    }
  }
  const cue = (slide: number) => starts[slide] + 0.04;
  tone(cue(0), 130.81, 1, 0.4, 280);
  tone(cue(0) + 0.15, 523.25, 1.3, 0.23);
  [392, 523, 659, 784].forEach((f, i) => tone(cue(1) + i * 0.105, f, 0.42, 0.22));
  tone(cue(2), 98, 0.8, 0.45, 190);
  tone(cue(2) + 0.23, 196, 1, 0.36, 90);
  [988, 784, 659].forEach((f, i) => tone(cue(3) + i * 0.14, f, 1.15, 0.19, -90));
  [330, 440, 660].forEach((f, i) => tone(cue(4) + i * 0.18, f, 0.6, 0.16));
  tone(cue(5), 220, 1.2, 0.28, -80);
  [392, 587, 784].forEach((f, i) => tone(cue(6) + i * 0.09, f, 1.1, 0.2));
  [262, 392, 523, 659, 1047].forEach((f, i) => tone(cue(7) + i * 0.11, f, 2, 0.17));
  starts.slice(8).forEach((at, i) => {
    const f = [523, 330, 440, 659, 392, 262][i];
    tone(at, f, 1, 0.22, -90);
    tone(at + 0.18, f * 1.5, 1.3, 0.15);
  });
  return samples;
}

// Decode the same recording once, even if the user switches editions while it loads.
let scores: Promise<{ quick: Float32Array; full: Float32Array }> | undefined;

export function mixWrappedScore(track: Float32Array, full: boolean) {
  const mix = wrappedSounds(full);
  const offset = full ? 0 : Math.round(COUNT_IN * SAMPLE_RATE);
  for (let i = 0; i < mix.length; i++) {
    const gain = full ? 1 : Math.min(1, (mix.length - i) / (0.35 * SAMPLE_RATE));
    const sample = (track[offset + i] ?? 0) * 0.86 + mix[i] * 0.38;
    mix[i] = gain * Math.max(-1, Math.min(1, sample));
  }
  return mix;
}

async function decodeScores() {
  const response = await fetch("/abot-wrapped-full.mp3");
  if (!response.ok) throw new Error("Missing Wrapped music");
  const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const track = (await decoder.decodeAudioData(await response.arrayBuffer())).getChannelData(0);
  return { quick: mixWrappedScore(track, false), full: mixWrappedScore(track, true) };
}

export async function loadWrappedScore(full = false) {
  const pending = scores ??= decodeScores();
  try {
    const tracks = await pending;
    return full ? tracks.full : tracks.quick;
  } catch {
    if (scores === pending) scores = undefined;
    return wrappedSounds(full);
  }
}
