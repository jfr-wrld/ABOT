export const COUNT_IN = 8.74;
const quick = { order: [0,1,2,3,4,5,6,7], starts: [3,6,9,12,15,18,21,24], seconds: 27 };
const extended = {
  order: [0,1,8,2,4,3,5,9,6,10,11,12,7,13],
  starts: [11.72,14.65,17.58,20.51,23.44,26.37,29.30,32.23,35.16,39.55,43.94,48.33,52.72,57.11],
  seconds: 61,
};
export const timeline = (full: boolean) => full ? extended : quick;
export function slideAt(seconds: number, full = false) {
  const { starts } = timeline(full);
  return starts.filter(at => seconds >= at).length - 1;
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

const scores: Partial<Record<string, Promise<Float32Array>>> = {};
export function loadWrappedScore(full = false) {
  const url = full ? "/abot-wrapped-full.mp3" : "/abot-wrapped-score.mp3";
  return scores[url] ??= (async () => {
    const effects = wrappedSounds(full);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Missing Wrapped music");
      const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
      const track = (await decoder.decodeAudioData(await response.arrayBuffer())).getChannelData(0);
      for (let i = 0; i < effects.length; i++) {
        effects[i] = Math.max(-1, Math.min(1, (track[i] ?? 0) * 0.86 + effects[i] * 0.38));
      }
    } catch {
      // The original effects can play offline even when this device cannot decode MP3.
      delete scores[url];
    }
    return effects;
  })();
}
