import { summarize, type VisionResult } from "./analysis";
export type { VisionResult } from "./analysis";

// Screen-space thresholds for counting a full excursion, not standards of safe form.
const squat = { kind: "squat", joint: "knee", rest: 158, peak: 112 } as const;
const push = { kind: "push", joint: "elbow", rest: 152, peak: 110 } as const;
const curl = { kind: "curl", joint: "elbow", rest: 145, peak: 78 } as const;
const pull = { kind: "pull", joint: "elbow", rest: 150, peak: 90 } as const;

export const movements = {
  "bodyweight-squat": squat,
  "squat-barbell": squat,
  "front-squat-barbell": squat,
  "goblet-squat": squat,
  "reverse-lunge-dumbbell": { kind: "lunge", joint: "knee", rest: 155, peak: 115 },
  "push-up": push,
  "diamond-push-up": push,
  "bicep-curl-dumbbell": curl,
  "bicep-curl-barbell": curl,
  "hammer-curl-dumbbell": curl,
  "ez-bar-curl": curl,
  "pull-up": pull,
  "chin-up": pull,
  "shoulder-press-dumbbell": { kind: "press", joint: "elbow", rest: 105, peak: 152 },
  "lateral-raise-dumbbell": { kind: "raise", joint: "shoulder", rest: 25, peak: 68 },
} as const;

function usesBothArms(id: Movement) {
  const rule = movements[id];
  return rule.joint !== "knee" && rule.kind !== "push";
}

export type Movement = keyof typeof movements;
export const supported = (id: string): id is Movement => Object.hasOwn(movements, id);
export type Point = { x: number; y: number; visibility?: number };
export type Cue = "side" | "front" | "center" | "hold" | "start" | "frame" | "ready" | "moving" | "return" | "partial" | "level" | "line" | "fast" | "steady";
export type Reading = { countdown?: number; calibration?: number; angle?: number; cue: Cue; result?: VisionResult };

export function visible(p?: Point): p is Point {
  return !!p && (p.visibility ?? 0) >= 0.6 && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1;
}

function angle(points: Point[], aspect: number, a: number, b: number, c: number) {
  const x = points[a], y = points[b], z = points[c];
  if (!visible(x) || !visible(y) || !visible(z)) return;
  const ax = (x.x - y.x) * aspect, ay = x.y - y.y;
  const bx = (z.x - y.x) * aspect, by = z.y - y.y;
  if (Math.min(Math.hypot(ax, ay), Math.hypot(bx, by)) < 0.04) return;
  return Math.atan2(Math.abs(ax * by - ay * bx), ax * bx + ay * by) * 180 / Math.PI;
}

function measure(id: Movement, points: Point[], aspect: number, side: number) {
  const at = (a: number, b: number, c: number) => angle(points, aspect, a + side, b + side, c + side);
  if (movements[id].kind === "push") {
    const shoulder = points[11 + side], ankle = points[27 + side];
    if (!visible(shoulder) || !visible(ankle) || at(11, 23, 27) == null ||
        Math.abs(shoulder.x - ankle.x) * aspect <= Math.abs(shoulder.y - ankle.y)) return;
  }
  if (movements[id].kind === "pull" || movements[id].kind === "press") {
    const shoulder = points[11 + side], elbow = points[13 + side], wrist = points[15 + side];
    if (!visible(shoulder) || !visible(elbow) || !visible(wrist) ||
        wrist.y >= shoulder.y || wrist.y >= elbow.y) return;
  }
  switch (movements[id].joint) {
    case "knee": return at(23, 25, 27);
    case "elbow": return at(11, 13, 15);
    case "shoulder": return at(23, 11, 13);
  }
}

export function createTracker(id: Movement) {
  const rule = movements[id];
  const rising = rule.peak > rule.rest;
  const bilateral = usesBothArms(id);
  let side: number | undefined;
  let last = -Infinity, filtered: number | undefined;
  let ready = false, started: number | undefined, peakTime = 0, peak = 0, baseline = 0;
  let result: VisionResult | undefined;
  function reset() {
    ready = false;
    side = undefined;
    filtered = started = undefined;
  }
  return (points: Point[], aspect: number, time: number): Reading => {
    if (time - last > 450) reset();
    const left = measure(id, points, aspect, 0), right = measure(id, points, aspect, 1);
    // Lock the visible side until the repetition ends. A lost limb cannot finish another limb's rep.
    if (side === undefined) {
      const confidence = (s: number) => (rule.joint === "knee" ? [23,25,27] : [11,13,15])
        .reduce((v, i) => v + (points[i + s]?.visibility ?? 0), 0);
      side = left == null || (right != null && confidence(1) > confidence(0)) ? 1 : 0;
    }
    const posture = movements[id].kind === "push" ? angle(points, aspect, 11+side, 23+side, 27+side) : undefined;
    let raw = side ? right : left;
    if (bilateral) raw = left != null && right != null ? (left + right) / 2 : undefined;
    if (raw == null || (movements[id].kind === "push" && posture == null)) {
      if (started == null) side = undefined;
      return { cue: "frame", result };
    }
    last = time;
    filtered = filtered == null ? raw : 0.65 * raw + 0.35 * filtered;
    const value = rising ? filtered : 180 - filtered;
    const rest = rising ? rule.rest : 180 - rule.rest;
    const target = rising ? rule.peak : 180 - rule.peak;
    let cue: Cue = "ready";
    // Both arms must cross each boundary together, regardless of the displayed mean.
    const less = bilateral ? (rising ? Math.min(left!, right!) : 180 - Math.max(left!, right!)) : value;
    const more = bilateral ? (rising ? Math.max(left!, right!) : 180 - Math.min(left!, right!)) : value;
    if (value <= rest && more <= rest) {
      if (started != null) {
        if (peak < target) cue = "partial";
        else if (time - started < 450 || peakTime <= started || time <= peakTime) cue = "fast";
        else if (time - started <= 15000 && (result?.detected ?? 0) < 999) {
          const total = Math.round(time - started);
          const outMs = Math.min(total - 1, Math.max(1, Math.round(peakTime - started)));
          result = summarize([...(result?.reps ?? []), {
            range: Math.round(peak - baseline), outMs, backMs: total - outMs,
          }]);
          cue = "steady";
        }
        started = undefined;
        side = undefined;
        ready = false;
      }
      baseline = ready ? Math.min(baseline, value) : value;
      ready = true;
    } else if (!ready) cue = "return";
    else {
      if (started == null && value >= rest + 5) {
        started = time;
        peak = Math.min(value, less);
        peakTime = time;
      }
      if (started != null && Math.min(value, less) > peak) { peak = Math.min(value, less); peakTime = time; }
      cue = started != null && peak >= target ? "return" : "moving";
    }
    if (bilateral && Math.abs(left! - right!) > 25) cue = "level";
    if (posture != null && posture < 150) cue = "line";
    return { angle: Math.round(filtered), cue, result };
  };
}

export function createCalibratedTracker(id: Movement) {
  const track = createTracker(id);
  const front = usesBothArms(id);
  const knee = movements[id].joint === "knee";
  const joints = knee ? [23,25,27] : movements[id].kind === "push" ? [11,13,15,23,27]
    : movements[id].kind === "raise" ? [11,13,23] : [11,13,15];
  let anchor: { time: number; side: number; points: Point[] } | undefined;
  let last = -Infinity;
  let calibrated = false;
  let result: VisionResult | undefined;
  return (points: Point[], aspect: number, time: number): Reading => {
    if (time - last > 450) {
      anchor = undefined;
      calibrated = false;
    }
    const wait = (cue: Cue): Reading => {
      anchor = undefined;
      return { cue, calibration: calibrated ? undefined : 0, result };
    };
    if (!calibrated && movements[id].kind === "push" && [0,1].some(s => {
      const shoulder = points[11+s], ankle = points[27+s];
      return visible(shoulder) && visible(ankle) && Math.abs(shoulder.y-ankle.y) >= Math.abs(shoulder.x-ankle.x)*aspect;
    })) return wait("start");
    if (!calibrated && (movements[id].kind === "pull" || movements[id].kind === "press") &&
        [0,1].some(s => visible(points[11+s]) && visible(points[15+s]) && points[15+s].y >= points[11+s].y)) {
      return wait("start");
    }
    const angles = [0,1].map(side => measure(id, points, aspect, side));
    if (front ? angles.some(a => a == null) : angles.every(a => a == null)) return wait("frame");
    const side = angles[0] == null ? 1 : 0;
    const indices = front ? joints.flatMap(i => [i,i+1]) : joints.map(i => i+side);
    const base = knee ? 23 : 11;
    const a = points[base], b = points[base+1];
    const distance = (x: Point, y: Point) => Math.hypot((x.x-y.x)*aspect, x.y-y.y);
    if (!calibrated) {
      if (indices.some(i => Math.min(points[i].x, points[i].y, 1-points[i].x, 1-points[i].y) < 0.05)) return wait("center");
      if (visible(a) && visible(b)) {
        const width = distance(a,b);
        const length = distance(points[base+side], points[base+2+side]);
        if (front && width < length * 0.7) return wait("front");
        if (!front && width > length * (knee ? 0.42 : 0.8)) return wait("side");
      }
      if (angles.some(value => value != null && (movements[id].peak > movements[id].rest
        ? value > movements[id].rest : value < movements[id].rest))) return wait("start");
      if (movements[id].kind === "curl" && [0,1].some(s => points[15+s].y <= points[13+s].y)) return wait("start");
      if (knee && points[27+side].y - points[23+side].y < 0.7 * distance(points[27+side], points[23+side])) return wait("start");
      const previous = anchor;
      if (!previous || previous.side !== side || indices.some(i => distance(previous.points[i],points[i]) > 0.055)) {
        anchor = { time, side, points };
      }
      last = time;
      const progress = (time - anchor!.time) / 1000;
      if (progress < 1) return { calibration: progress, cue: "hold", result };
      calibrated = true;
    }
    const reading = track(points, aspect, time);
    if (reading.cue !== "frame") last = time;
    result = reading.result;
    return reading;
  };
}
