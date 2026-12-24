import { describe, expect, it } from "vitest";
import { SEED_EXERCISES } from "@/data/exercises";
import type { Exercise, WorkoutSession } from "@/types/workout";
import { convertLoad, movementPattern, swapCandidates, swapInRoutine } from "./exercise-swapper";
import { lbsToKg } from "./calc";

const byId: Record<string, Exercise> = Object.fromEntries(SEED_EXERCISES.map((e) => [e.id, e]));
const bench = byId["bench-press-barbell"]!;

describe("movementPattern", () => {
  it("names the pattern from the exercise", () => {
    expect(movementPattern(bench)).toBe("horizontal-push");
    expect(movementPattern(byId["overhead-press-barbell"]!)).toBe("vertical-push");
    expect(movementPattern(byId["lat-pulldown-cable"]!)).toBe("vertical-pull");
    expect(movementPattern(byId["seated-row-cable"]!)).toBe("horizontal-pull");
    expect(movementPattern(byId["romanian-deadlift-barbell"]!)).toBe("hinge");
    expect(movementPattern(byId["leg-press-machine"]!)).toBe("squat");
    expect(movementPattern(byId["bicep-curl-dumbbell"]!)).toBe("isolation-biceps");
  });
});

describe("swapCandidates", () => {
  it("puts the same pattern and main muscle first, best match first", () => {
    const c = swapCandidates(bench, SEED_EXERCISES, "all");
    expect(c.length).toBeGreaterThan(0);
    expect(c.length).toBeLessThanOrEqual(5);
    expect(c[0]!.exercise.primaryMuscles[0]).toBe("chest");
    expect(c[0]!.reason.kind).toBe("pattern");
    expect(c.map((x) => x.exercise.id)).not.toContain("bench-press-barbell");
    expect([...c].sort((a, b) => b.match - a.match)).toEqual(c);
  });

  it("the equipment profile filters what is offered", () => {
    const dumbbell = swapCandidates(bench, SEED_EXERCISES, "home");
    expect(dumbbell.every((x) => ["dumbbell", "barbell", "kettlebell", "bodyweight", "band"].includes(x.exercise.equipment))).toBe(true);
    expect(dumbbell.map((x) => x.exercise.id)).toContain("bench-press-dumbbell");
    const machine = swapCandidates(bench, SEED_EXERCISES, "machine");
    expect(machine.map((x) => x.exercise.id)).toContain("chest-press-machine");
    const bw = swapCandidates(bench, SEED_EXERCISES, "bodyweight");
    expect(bw.map((x) => x.exercise.id)).toContain("push-up");
  });

  it("never offers a timed exercise for a rep exercise", () => {
    expect(swapCandidates(byId["cable-crunch"]!, SEED_EXERCISES, "all").map((x) => x.exercise.id)).not.toContain("plank");
  });
});

describe("convertLoad", () => {
  it("does not apply a per-hand ratio to a single shared dumbbell", () => {
    expect(convertLoad(80, bench, byId["pullover-dumbbell"]!, {sessions:[],unit:"kg"})).toEqual({weightKg:null,source:"none"});
  });
  it("does not reuse machine weights from another gym", () => {
    const machine = byId["chest-press-machine"]!;
    const old: WorkoutSession = {id:"old",name:"W",startedAt:1,status:"completed",locationId:"elsewhere",exercises:[{id:"e",exerciseId:machine.id,restSeconds:90,sets:[{id:"s",type:"normal",weightKg:150,reps:8,rpe:null,completed:true}]}]};
    expect(convertLoad(80,bench,machine,{sessions:[old],unit:"kg",locationId:"here"})).toEqual({weightKg:87.5,source:"ratio"});
  });
  const none: WorkoutSession[] = [];
  it("barbell to dumbbell is about 41% per hand, to machine 110%, to Smith 105%", () => {
    expect(convertLoad(80, bench, byId["bench-press-dumbbell"]!, { sessions: none, unit: "kg" })).toEqual({ weightKg: 32.5, source: "ratio" });
    expect(convertLoad(80, bench, byId["chest-press-machine"]!, { sessions: none, unit: "kg" })).toEqual({ weightKg: 87.5, source: "ratio" });
    expect(convertLoad(80, bench, byId["bench-press-smith-machine"]!, { sessions: none, unit: "kg" })).toEqual({ weightKg: 85, source: "ratio" });
  });

  it("uses the lifter's own last weight on the new exercise when there is one", () => {
    const done: WorkoutSession = {
      id: "w",
      name: "w",
      startedAt: 1,
      finishedAt: 2,
      status: "completed",
      exercises: [
        {
          id: "e",
          exerciseId: "bench-press-dumbbell",
          restSeconds: 90,
          sets: [
            { id: "a", type: "warmup", weightKg: 40, reps: 10, rpe: null, completed: true },
            { id: "b", type: "normal", weightKg: 30, reps: 8, rpe: null, completed: true },
          ],
        },
      ],
    };
    expect(convertLoad(80, bench, byId["bench-press-dumbbell"]!, { sessions: [done], unit: "kg" })).toEqual({ weightKg: 30, source: "history" });
  });

  it("bodyweight starts empty, pounds round to 5 lb", () => {
    expect(convertLoad(80, bench, byId["push-up"]!, { sessions: none, unit: "kg" })).toEqual({ weightKg: null, source: "none" });
    const lb = convertLoad(lbsToKg(185), bench, byId["bench-press-dumbbell"]!, { sessions: none, unit: "lbs" });
    expect(lb.weightKg).toBeCloseTo(lbsToKg(75), 5);
  });
});

describe("swapInRoutine", () => {
  const routine = [
    { id: "a", exerciseId: "bench", restSeconds: 90, variation: "wide", sets: [
      { id: "w", type: "warmup" as const, targetWeightKg: 40, targetReps: 8 },
      { id: "s", type: "normal" as const, targetWeightKg: 80, targetReps: 8 },
    ] },
    { id: "b", exerciseId: "row", restSeconds: 90, sets: [] },
  ];
  it("swaps the exercise, fills the new weight and clears the warm-up and variation", () => {
    const next = swapInRoutine(routine, "a", "db-bench", 30)!;
    expect(next[0]).toMatchObject({ id: "a", exerciseId: "db-bench" });
    expect(next[0]!.variation).toBeUndefined();
    expect(next[0]!.sets.map((s) => s.targetWeightKg)).toEqual([null, 30]);
    expect(next[1]).toBe(routine[1]);
  });
  it("only carries the routine’s own note on request", () => {
    const rows = [{...routine[0]!, notes:"Seat 3"}];
    expect(swapInRoutine(rows,"a","db-bench",30)![0].notes).toBeUndefined();
    expect(swapInRoutine(rows,"a","db-bench",30,true)![0].notes).toBe("Seat 3");
    expect(rows[0].notes).toBe("Seat 3");
  });
  it("is null when the routine does not have it", () => {
    expect(swapInRoutine(routine, "squat", "leg-press", 100)).toBeNull();
  });
});
