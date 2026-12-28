import { expect, it } from "vitest";
import { createCalibratedTracker, createTracker, movements, supported, type Movement, type Point } from "./tracker";
import { normalizeSession } from "@/data/normalize";

function pose(id: Movement, degrees: number, aspect = 1) {
  const points: Point[] = [];
  const [a, b, c] = movements[id].joint === "knee" ? [23,25,27] :
    movements[id].joint === "shoulder" ? [23,11,13] : [11,13,15];
  const rad = degrees * Math.PI / 180;
  for (const side of [0, 1]) {
    points[a+side] = { x: 0.5, y: 0.3, visibility: 1 };
    points[b+side] = { x: 0.5, y: 0.5, visibility: 1 };
    points[c+side] = { x: 0.5 + 0.2 * Math.sin(rad) / aspect, y: 0.5 - 0.2 * Math.cos(rad), visibility: 1 };
    if (movements[id].kind === "pull" || movements[id].kind === "press") {
      const x = 0.5 + (side ? 0.12 : -0.12) / aspect;
      const dx = (side ? 1 : -1) * 0.16 * Math.sin(rad) / aspect;
      points[11+side] = { x, y: 0.6, visibility: 1 };
      points[13+side] = { x: x + dx, y: 0.6 + 0.16 * Math.cos(rad), visibility: 1 };
      points[15+side] = { x: x + dx, y: 0.4 + 0.16 * Math.cos(rad), visibility: 1 };
    }
    if (movements[id].kind === "push") {
      points[23+side] = { x: 0.35, y: 0.3, visibility: 1 };
      points[27+side] = { x: 0.2, y: 0.3, visibility: 1 };
    }
  }
  return points;
}

for (const id of Object.keys(movements) as Movement[]) {
  it(id + " counts two complete movements and ignores a mid-rep start", () => {
    const track = createTracker(id);
    const up = id === "lateral-raise-dumbbell";
    const press = id === "shoulder-press-dumbbell";
    const rest = press ? 85 : up ? 10 : 175, peak = press ? 175 : up ? 90 : 60;
    let time = 0;
    function hold(value: number, frames = 7) {
      return Array.from({length: frames}, () => track(pose(id, value, 1.5), 1.5, time += 100)).at(-1)!;
    }
    hold(peak);
    expect(hold(rest).result).toBeUndefined();
    hold(peak);
    expect(hold(rest).result?.detected).toBe(1);
    hold(peak);
    const result = hold(rest).result!;
    expect(result.detected).toBe(2);
    expect(result.reps).toHaveLength(2);
    for (const rep of result.reps!) {
      expect(rep.range).toBeGreaterThan(70);
      expect(rep.outMs).toBeGreaterThan(0);
      expect(rep.backMs).toBeGreaterThan(0);
    }
    expect(result.range).toBeGreaterThan(70);
    expect(result.outMs + result.backMs).toBeGreaterThan(500);
    expect(result.spread).toBeLessThan(2);
  });
}

it("rejects a partial, a tracking gap, occlusion and an implausibly fast excursion", () => {
  const track = createTracker("bodyweight-squat");
  const rest = pose("bodyweight-squat", 178), low = pose("bodyweight-squat", 80);
  track(rest, 1, 0);
  for (let n = 1; n <= 8; n++) track(pose("bodyweight-squat", 130), 1, n * 100);
  expect(track(rest, 1, 900).result).toBeUndefined();
  track(low, 1, 1000);
  track(low, 1, 1100);
  expect(track([], 1, 1300).cue).toBe("frame");
  expect(track(rest, 1, 1800).result).toBeUndefined();
  track(low, 1, 1810);
  track(low, 1, 1830);
  track(rest, 1, 1880);
  expect(track(rest, 1, 1910).result).toBeUndefined();
  expect(supported("bench-press-barbell")).toBe(false);
});

it("uses both arms and reports different positions", () => {
  const track = createTracker("bicep-curl-dumbbell");
  const points = pose("bicep-curl-dumbbell", 170);
  points[16] = pose("bicep-curl-dumbbell", 60)[16];
  expect(track(points, 1, 100).cue).toBe("level");
  points[16].visibility = 0.2;
  expect(track(points, 1, 200).cue).toBe("frame");
});

it("only restores matching aggregate fields, never coordinates or malformed values", () => {
  const metrics = { detected: 4, range: 60, spread: 12, outMs: 600, backMs: 400 };
  const restore = (vision: unknown) => normalizeSession({ id:"a", startedAt: 1, exercises:[
    { id:"b", exerciseId:"push-up", sets:[{ id:"s", reps:4, weightKg:null, vision }] }
  ] })!.exercises[0].sets[0].vision;
  expect(restore({...metrics, points:[1]})).toEqual(metrics);
  expect(restore({...metrics, detected:3})).toBeUndefined();
  expect(restore({...metrics, range:181})).toBeUndefined();
});

it("does not count standing elbow flexion as a push-up", () => {
  const track = createTracker("push-up");
  const points = pose("push-up", 175);
  for (const side of [0, 1]) {
    points[23+side] = { x: 0.5, y: 0.6, visibility: 1 };
    points[27+side] = { x: 0.5, y: 0.9, visibility: 1 };
  }
  expect(track(points, 1, 100).cue).toBe("frame");
});

it("does not count a bilateral curl when only the average reaches the target", () => {
  const id = "bicep-curl-dumbbell";
  const track = createTracker(id);
  const uneven = pose(id, 40);
  uneven[16] = pose(id, 105)[16];
  track(pose(id, 175), 1, 0);
  for (let n = 1; n < 9; n++) track(uneven, 1, n * 100);
  for (let n = 9; n < 15; n++) expect(track(pose(id, 175), 1, n * 100).result).toBeUndefined();
});

for (const id of Object.keys(movements) as Movement[]) {
  it(id + " requires one continuous second at rest before counting", () => {
    const track = createCalibratedTracker(id);
    const points = pose(id, id === "shoulder-press-dumbbell" ? 85 : id === "lateral-raise-dumbbell" ? 10 : 175);
    if (id === "lateral-raise-dumbbell" || movements[id].kind === "curl") {
      expect(track(points, 1, 0).cue).toBe("front");
      for (const index of [12,14,16,24]) if (points[index]) points[index].x += 0.22;
    }
    for (let i = 0; i < 10; i++) expect(track(points, 1, i*100).cue).toBe("hold");
    expect(track(points, 1, 1000).cue).toBe("ready");
  });
}

it("rejects a frontal squat, cropped legs and motion during calibration", () => {
  const track = createCalibratedTracker("bodyweight-squat");
  const rest = pose("bodyweight-squat", 175);
  const front = structuredClone(rest);
  for (const i of [24,26,28]) front[i].x += 0.2;
  expect(track(front, 1, 0).cue).toBe("side");
  const cropped = structuredClone(rest);
  cropped[27].y = 0.99;
  expect(track(cropped, 1, 100).cue).toBe("center");
  expect(track(rest, 1, 200).calibration).toBe(0);
  expect(track(rest, 1, 500).calibration).toBe(0.3);
  const shifted = rest.map(p => ({ ...p, x: p.x + 0.1 }));
  expect(track(shifted, 1, 800).calibration).toBe(0);
  expect(track([], 1, 900).cue).toBe("frame");
  expect(track(shifted, 1, 1000).calibration).toBe(0);
});

it("retains complete reps across a dropout and ignores movement during recalibration", () => {
  const track = createCalibratedTracker("bodyweight-squat");
  const rest = pose("bodyweight-squat", 175), low = pose("bodyweight-squat", 80);
  let time = 0;
  const hold = (points: Point[], frames: number) =>
    Array.from({length: frames}, () => track(points, 1, time += 100)).at(-1)!;
  expect(hold(rest, 11).cue).toBe("ready");
  hold(low, 8);
  expect(hold(rest, 5).result?.detected).toBe(1);
  hold(low, 7);
  expect(hold([], 6).calibration).toBe(0);
  expect(hold(low, 6).cue).toBe("start");
  expect(hold(rest, 11).result?.detected).toBe(1);
  hold(low, 8);
  expect(hold(rest, 5).result?.detected).toBe(2);
});

for (const id of ["pull-up", "chin-up", "shoulder-press-dumbbell"] as const) {
  it(id + " rejects low hands, a wrong starting phase and a single moving arm", () => {
    const track = createCalibratedTracker(id);
    const press = id === "shoulder-press-dumbbell";
    const rest = pose(id, press ? 85 : 175);
    const peak = pose(id, press ? 175 : 65);
    const low = structuredClone(rest);
    low[15].y = 0.85;
    expect(track(low, 1, 0).cue).toBe("start");
    expect(track(peak, 1, 100).cue).toBe("start");
    let time = 100;
    const hold = (points: Point[], frames: number) =>
      Array.from({length: frames}, () => track(points, 1, time += 100)).at(-1)!;
    expect(hold(rest, 11).cue).toBe("ready");
    const uneven = structuredClone(peak);
    uneven[14] = rest[14];
    uneven[16] = rest[16];
    expect(hold(uneven, 8).cue).toBe("level");
    expect(hold(rest, 7).result).toBeUndefined();
    hold(peak, 8);
    expect(hold(rest, 7).result?.detected).toBe(1);
  });
}
