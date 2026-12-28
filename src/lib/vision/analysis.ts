export type VisionRep = { range: number; outMs: number; backMs: number };
export type VisionResult = VisionRep & { detected: number; spread: number; reps?: VisionRep[] };

export function summarize(reps: VisionRep[]): VisionResult {
  const ranges = reps.map(r => r.range);
  const mean = (key: keyof VisionRep) => Math.round(reps.reduce((sum, r) => sum + r[key], 0) / reps.length);
  return {
    detected: reps.length, reps, range: mean("range"), outMs: mean("outMs"), backMs: mean("backMs"),
    spread: Math.max(...ranges) - Math.min(...ranges),
  };
}

export const duration = (rep: VisionRep) => rep.outMs + rep.backMs;

export function changes(reps: VisionRep[]) {
  const times = reps.map(duration);
  const variation = Math.max(...times) - Math.min(...times);
  if (reps.length < 4) return { variation, slower: 0, shorter: 0 };
  const delta = (measure: (rep: VisionRep) => number) => {
    const first = measure(reps[0]) + measure(reps[1]);
    const last = measure(reps[reps.length - 2]) + measure(reps[reps.length - 1]);
    return first ? (last - first) * 100 / first : 0;
  };
  const time = delta(duration), range = delta(r => r.range);
  return { variation, slower: time >= 20 ? Math.round(time) : 0, shorter: range <= -15 ? Math.round(-range) : 0 };
}
