import { expect, it } from "vitest";
import { SEED_EXERCISES_BY_ID as library } from "@/data/exercises";
import type { Routine, WorkoutSession } from "@/types/workout";
import { DEFAULT_SCHEDULE } from "./notifications/schedule";
import { reviewRoutines, routineTime, scheduledRoutines } from "./routine-review";
import { timeWorkout } from "./time-workout";

const block = (id: string, exerciseId = "bench-press-barbell") => ({
  id, exerciseId, restSeconds: 90, sets: (["warmup", "normal", "normal"] as const).map((type, i) => ({
    id: id + i, type, targetWeightKg: null, targetReps: 8,
  })),
});
const r: Routine = { id: "a", name: "A", createdAt: 0, updatedAt: 0, exercises: [block("1")] };
const now = 9e9;
function log(day: number, minutes: number): WorkoutSession {
  const startedAt = now - day * 86400000;
  return {
    id: String(day), name: "A", routineId: r.id, startedAt, finishedAt: startedAt + minutes * 60000,
    status: "completed", exercises: r.exercises.map(e => ({ ...e, sets: e.sets.map(s => ({
      ...s, weightKg: 60, reps: 8, completed: true, rpe: null,
    })) })),
  };
}

it("counts scheduled slots, ignoring disabled days, stale references and warm-ups", () => {
  const assigned = { on: true, routineId: "a" };
  const schedule = { ...DEFAULT_SCHEDULE, enabled: true, days: { ...DEFAULT_SCHEDULE.days,
    1: assigned, 3: assigned, 4: { ...assigned, on: false }, 6: { ...assigned, routineId: "deleted" },
  }};
  const week = scheduledRoutines(schedule, [r]);
  expect(week.slots).toEqual([r, r]);
  expect(week.unassigned).toBe(1);
  expect(scheduledRoutines({ ...schedule, enabled: false }, [r]).slots).toEqual([]);
  expect(reviewRoutines(week.slots, library)).toMatchObject({
    total: 4, muscles: [["chest", 4]], balance: { push: 4 }, overlaps: [],
  });
});

it("reports overlaps once per routine, without rewriting or merging any blocks", () => {
  const mixed = { ...r, exercises: [block("1"), block("2"), block("3","bench-press-dumbbell"), block("4","missing")] };
  const original = structuredClone(mixed);
  const report = reviewRoutines([mixed, mixed], library);
  expect(report.overlaps.map(o => o.duplicate)).toEqual([true, false]);
  expect(report.unknown).toBe(4);
  expect(report.total).toBe(16);
  expect(mixed).toEqual(original);
});

it("uses the last five matching full sessions and removes pauses", () => {
  const logs = [log(6, 100), log(1, 20), log(3, 30), log(4, 40), log(2, 35), log(5, 50)];
  logs[3].pausedMs = 15 * 60000;
  expect(routineTime(r, logs, now)).toEqual({ minutes: 30, count: 5 });
  expect(routineTime(r, logs.slice(2, 4), now)).toEqual({ minutes: 28, count: 2 });
  const partial = log(1, 10);
  partial.exercises[0].sets[1].completed = false;
  const ignored = [partial, log(-1, 10), { ...log(2, 15), timeBudgetMin: 15 as const },
    { ...log(2, 15), adaptedRoutine: true }, { ...log(3, 5), routineId: "b" }];
  expect(routineTime(r, ignored, now).count).toBe(0);
  expect(routineTime({ ...r, exercises: [block("1","squat-barbell")] }, logs, now).count).toBe(0);
});

it("reserves only one rest per superset round", () => {
  const pair = { ...r, exercises: [block("1"), block("2")].map(e => ({ ...e, supersetId: "pair" })) };
  const estimate = routineTime(pair, [], now);
  expect(estimate.minutes).toBe(16);
  expect(estimate.minutes).toBe(timeWorkout(pair, null, library).minutes);
});
