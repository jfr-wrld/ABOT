import { afterEach, describe, expect, it } from "vitest";
import { SEED_EXERCISES } from "@/data/exercises";
import type { Exercise, WorkoutSession, WorkoutSet } from "@/types/workout";
import { coachConfidence, suggestOverload } from "./progressive-overload";
import { lbsToKg } from "./calc";
import { setPhaseSource, type ActivePhaseConfig } from "./phase-engine";

const byId: Record<string, Exercise> = Object.fromEntries(SEED_EXERCISES.map((e) => [e.id, e]));
const DAY = 86_400_000;
let n = 0;
const set = (kg: number | null, reps: number, rpe: number | null = null, type: WorkoutSet["type"] = "normal"): WorkoutSet => ({
  id: `s${n++}`,
  type,
  weightKg: kg,
  reps,
  rpe,
  completed: true,
});
const session = (daysAgo: number, exerciseId: string, sets: WorkoutSet[]): WorkoutSession => ({
  id: `w${n++}`,
  name: "w",
  startedAt: Date.now() - daysAgo * DAY,
  finishedAt: Date.now() - daysAgo * DAY + 3_600_000,
  status: "completed",
  exercises: [{ id: `e${n++}`, exerciseId, restSeconds: 90, sets }],
});
const kg = { unit: "kg" as const };

describe("load upgrades", () => {
  it("keeps the assistance amount when suggesting more bodyweight reps", () => {
    expect(suggestOverload(byId["pull-up"], [session(2,"pull-up",[set(-20,8),set(-20,8)])],kg)).toMatchObject({kind:"reps",weightKg:-20,reps:9});
  });
  it("a clean squat session adds 2.5 kg at the same reps", () => {
    const s = suggestOverload(byId["squat-barbell"], [session(3, "squat-barbell", [set(40, 10, null, "warmup"), set(100, 5, 8), set(100, 5, 8), set(100, 5, 8.5)])], kg);
    expect(s).toMatchObject({ kind: "load", weightKg: 102.5, reps: 5, deltaKg: 2.5, basedOn: 1 });
  });

  it("an easy one (RPE 7 or less) adds 5 kg on a lower-body compound", () => {
    const s = suggestOverload(byId["deadlift-barbell"], [session(3, "deadlift-barbell", [set(140, 5, 7), set(140, 5, 6.5)])], kg);
    expect(s).toMatchObject({ kind: "load", weightKg: 145, deltaKg: 5 });
  });

  it("pounds users get 5 lb and 10 lb jumps", () => {
    const start = lbsToKg(225);
    const s = suggestOverload(byId["squat-barbell"], [session(3, "squat-barbell", [set(start, 5), set(start, 5)])], { unit: "lbs" });
    expect(s!.weightKg).toBeCloseTo(lbsToKg(230), 5);
  });

  it("a missed rep or RPE over 8.5 suggests nothing", () => {
    expect(suggestOverload(byId["squat-barbell"], [session(3, "squat-barbell", [set(100, 5), set(100, 4)])], kg)).toBeNull();
    expect(suggestOverload(byId["squat-barbell"], [session(3, "squat-barbell", [set(100, 5, 9), set(100, 5, 9)])], kg)).toBeNull();
  });
});

describe("double progression for upper body and isolation", () => {
  it("adds a rep at the same weight under 12 reps (two when easy)", () => {
    expect(suggestOverload(byId["bench-press-barbell"], [session(2, "bench-press-barbell", [set(80, 8), set(80, 8)])], kg)).toMatchObject({
      kind: "reps",
      weightKg: 80,
      reps: 9,
      deltaReps: 1,
    });
    expect(suggestOverload(byId["bench-press-barbell"], [session(2, "bench-press-barbell", [set(80, 8, 7), set(80, 8, 7)])], kg)!.reps).toBe(10);
  });

  it("at 12 reps adds the smallest jump and starts again at 8", () => {
    const s = suggestOverload(byId["lateral-raise-dumbbell"], [session(2, "lateral-raise-dumbbell", [set(10, 12), set(10, 12), set(10, 12)])], kg);
    expect(s).toMatchObject({ kind: "load", weightKg: 11, reps: 8, deltaKg: 1, deltaReps: -4 });
    const bench = suggestOverload(byId["bench-press-barbell"], [session(2, "bench-press-barbell", [set(80, 12), set(80, 12)])], kg);
    expect(bench).toMatchObject({ kind: "load", weightKg: 82.5, reps: 8 });
  });

  it("bodyweight work adds reps with no weight", () => {
    expect(suggestOverload(byId["pull-up"], [session(2, "pull-up", [set(null, 8), set(null, 8)])], kg)).toMatchObject({ kind: "reps", weightKg: null, reps: 9 });
  });
});

describe("deload", () => {
  it("volume falling three sessions in a row takes 10% off, rounded down", () => {
    const s = suggestOverload(
      byId["squat-barbell"],
      [
        session(9, "squat-barbell", [set(100, 5), set(100, 5), set(100, 5)]),
        session(6, "squat-barbell", [set(100, 5), set(100, 5), set(100, 4)]),
        session(3, "squat-barbell", [set(100, 5), set(100, 4), set(100, 3)]),
      ],
      kg,
    );
    expect(s).toMatchObject({ kind: "deload", weightKg: 90, deltaKg: -10, basedOn: 3 });
  });

  it("two grinding sessions at RPE 9.5+ with missed reps deload", () => {
    const s = suggestOverload(
      byId["bench-press-barbell"],
      [session(6, "bench-press-barbell", [set(82.5, 6, 9.5), set(82.5, 4, 10)]), session(3, "bench-press-barbell", [set(82.5, 6, 10), set(82.5, 5, 10)])],
      kg,
    );
    expect(s).toMatchObject({ kind: "deload", weightKg: 72.5 });
  });

  it("only looks at the last three sessions, and skips the workout in progress", () => {
    const old = [9, 8, 7].map((d) => session(d + 10, "squat-barbell", [set(100, 5), set(100, 2)]));
    const recent = session(1, "squat-barbell", [set(100, 5), set(100, 5)]);
    expect(suggestOverload(byId["squat-barbell"], [...old, recent], kg)!.kind).toBe("load");
    expect(suggestOverload(byId["squat-barbell"], [...old, recent], { unit: "kg", excludeSessionId: recent.id })!.kind).toBe("deload");
  });
});

it("no history, or a timed exercise, gives no suggestion", () => {
  expect(suggestOverload(byId["squat-barbell"], [], kg)).toBeNull();
  expect(suggestOverload(byId["plank"], [session(1, "plank", [{ ...set(null, 0), durationSec: 60 }])], kg)).toBeNull();
});

describe("body phase calibration", () => {
  const phase = (phaseType: ActivePhaseConfig["phaseType"]): ActivePhaseConfig => ({
    id: "p",
    phaseType,
    title: "",
    startDate: "2026-11-01",
    durationWeeks: 8,
    startWeightKg: 80,
    targetWeightKg: 80,
    heightCm: 180,
    age: 30,
    biologicalSex: "male",
    activityMultiplier: 1.375,
    weeklyRatePercent: 0,
    isActive: true,
  });
  afterEach(() => setPhaseSource(() => null));

  it("cutting: a hard session holds the weight instead of suggesting nothing", () => {
    setPhaseSource(() => phase("CUTTING"));
    const s = suggestOverload(byId["squat-barbell"], [session(3, "squat-barbell", [set(100, 5, 9), set(100, 5, 9)])], kg);
    expect(s).toMatchObject({ kind: "hold", weightKg: 100, reps: 5, deltaKg: 0 });
  });

  it("cutting: fatigue drops one set instead of 10% off the bar", () => {
    setPhaseSource(() => phase("CUTTING"));
    const history = [9, 6, 3].map((d, i) => session(d, "squat-barbell", [set(100, 5 - i), set(100, 4 - i, null, "failure")]));
    expect(suggestOverload(byId["squat-barbell"], history, kg)).toMatchObject({ kind: "trim", weightKg: 100 });
  });

  it("lean bulk: a clean bench session adds 2.5 kg at the same reps, plus a set when fresh", () => {
    setPhaseSource(() => phase("BULKING"));
    const hist = [session(2, "bench-press-barbell", [set(80, 8), set(80, 8)])];
    expect(suggestOverload(byId["bench-press-barbell"], hist, kg)).toMatchObject({ kind: "load", weightKg: 82.5, reps: 8, label: "Surplus overload" });
    expect(suggestOverload(byId["bench-press-barbell"], hist, { ...kg, fresh: true })?.extraSet).toBe(true);
    expect(suggestOverload(byId["bench-press-barbell"], hist, kg)?.extraSet).toBeUndefined();
  });

  it("strength peak: 8 reps become a 5-rep load from the e1RM", () => {
    setPhaseSource(() => phase("STRENGTH_PEAK"));
    const s = suggestOverload(byId["bench-press-barbell"], [session(2, "bench-press-barbell", [set(80, 8), set(80, 8)])], kg);
    // e1RM 80 × (1 + 8/30) = 101.3; ÷ (1 + 5/30) = 86.9, down to 85.
    expect(s).toMatchObject({ kind: "load", weightKg: 85, reps: 5, label: "Strength peak" });
  });
});

describe("coach evidence", () => {
  const id = "bench-press-barbell";
  const lift = (days: number) => session(days, id, [set(80, 8, 8), set(80, 8, 8)]);
  const target = (logs: WorkoutSession[]) => suggestOverload(byId[id], logs, { ...kg, now: Date.now() })!;
  it("shows only the eligible sessions, limiting confidence on a break or a single day", () => {
    const s = target([lift(-1), lift(1), lift(3), lift(6), lift(9)]);
    expect(s.history).toHaveLength(3);
    expect(s.history[0]).toEqual(s.last);
    expect(coachConfidence(s).level).toBe("High confidence");
    expect(coachConfidence(target([lift(1), lift(1)])).level).toBe("Limited confidence");
    expect(coachConfidence(target([lift(12), lift(15), lift(20)])).level).toBe("Limited confidence");
    expect(coachConfidence(target([lift(1), lift(2)])).level).toBe("Moderate confidence");
    expect(suggestOverload(byId[id], [lift(-1)], { ...kg, now: Date.now() })).toBeNull();
  });
  it("does not double the rep increase on partial RPE or mistake a short session for falling performance", () => {
    const partial = session(1, id, [set(80, 8, 6), set(80, 8)]);
    const result = target([partial, lift(3), lift(5)]);
    expect(result.reps).toBe(9);
    expect(coachConfidence(result).level).toBe("Moderate confidence");
    const short = { ...session(1, id, [set(80, 8)]), timeBudgetMin: 15 as const };
    const full = session(5, id, [set(80, 8), set(80, 8), set(80, 8)]);
    expect(target([short, lift(3), full]).kind).toBe("reps");
  });
});

describe("routine block coaching", () => {
  const id = "bench-press-barbell";
  const opts = { ...kg, routineId:"press", routineBlockId:"light", repeated:true };
  function visit(day:number) {
    const log = session(day,id,[set(80,5,10,"failure")]);
    log.routineId = "press";
    const first = log.exercises[0]!;
    first.routineBlockId = "heavy";
    log.exercises.push({...first,id:"light-"+day,routineBlockId:"light",
      sets:[set(20,12,6,"warmup"),set(55,10,8),set(30,15,9,"dropset")]});
    if (day % 2) log.exercises.reverse();
    return log;
  }
  it("isolates the prescription, confidence and volume across reorder and other routines", () => {
    const logs = [visit(2),visit(4),visit(7),{...visit(1),routineId:"other"}];
    const result = suggestOverload(byId[id],logs,opts)!;
    expect(result).toMatchObject({kind:"reps",weightKg:55,reps:11,basedOn:3});
    for (const row of result.history) expect(row).toMatchObject({topReps:[10],avgRpe:8,volume:550,failed:false});
    expect(coachConfidence(result).level).toBe("High confidence");
  });
  it("does not substitute a sibling, another routine, or ambiguous legacy sets", () => {
    const older = session(2,id,[set(80,5),set(55,10)]);
    expect(suggestOverload(byId[id],[older,{...visit(1),routineId:"other"}],opts)).toBeNull();
    expect(suggestOverload(byId[id],[visit(1)],{...opts,routineBlockId:"missing"})).toBeNull();
    expect(suggestOverload(byId[id],[visit(1)],{...opts,routineBlockId:null})).toBeNull();
  });
});
