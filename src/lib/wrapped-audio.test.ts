import { expect, it } from "vitest";
import { chapterTime, COUNT_IN, mixWrappedScore, SAMPLE_RATE, settledTime, slideAt, summaryTime, timeline, wrappedSounds } from "./wrapped-audio";

it("keeps every Quick chapter in Full order and reaches the same settled frame", () => {
  const quick = timeline(false);
  const full = timeline(true);
  expect(quick.order).toEqual(full.order);
  expect(quick.starts).toHaveLength(14);
  expect(quick.starts[0]).toBeCloseTo(full.starts[0] - COUNT_IN);
  for (const [index, start] of quick.starts.entries()) {
    expect(slideAt(start, false)).toBe(index);
    const frame = chapterTime(settledTime(index, false), false);
    const reference = chapterTime(settledTime(index, true), true);
    expect(frame.pos).toBe(index);
    expect(frame.elapsed).toBeCloseTo(reference.elapsed);
    expect(frame.elapsed).toBeLessThan(frame.length - 0.28);
  }
  for (const edition of [true, false]) {
    expect(timeline(edition).order[slideAt(summaryTime(edition), edition)]).toBe(7);
  }
});

it("starts Quick at the original count-in without changing the recording speed", () => {
  const offset = Math.round(COUNT_IN * SAMPLE_RATE);
  const track = new Float32Array(61 * SAMPLE_RATE);
  const markers = [0, 1.53, 2.64, 9, 17, 26].map(time => Math.round(time * SAMPLE_RATE));
  for (const index of markers) track[offset + index] = 0.5;
  const quick = mixWrappedScore(track, false);
  const full = mixWrappedScore(track, true);
  expect(quick.length).toBe(27 * SAMPLE_RATE);
  expect(full.length).toBe(61 * SAMPLE_RATE);
  const quickEffects = wrappedSounds(false);
  const fullEffects = wrappedSounds(true);
  for (const index of markers) {
    expect(quick[index] - quickEffects[index] * 0.38).toBeCloseTo(0.43, 3);
    expect(full[offset + index] - fullEffects[offset + index] * 0.38).toBeCloseTo(0.43, 3);
  }
});
