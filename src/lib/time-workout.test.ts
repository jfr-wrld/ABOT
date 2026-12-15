import { expect, it } from "vitest";
import { timeWorkout } from "./time-workout";
import { ROUTINE_TEMPLATES, templateToRoutine } from "./seed-routines";
import { SEED_EXERCISES_BY_ID as library } from "@/data/exercises";

it("fits every template without changing stored routines or breaking supersets", () => {
  for (const template of ROUTINE_TEMPLATES) {
    const original = templateToRoutine(template);
    const snapshot = structuredClone(original);
    expect(timeWorkout(original, null, library).routine).toEqual(original);
    for (const minutes of [20, 30, 45] as const) {
      const plan = timeWorkout(original, minutes, library);
      expect(plan.minutes).toBeLessThanOrEqual(minutes);
      expect(plan.sets).toBeGreaterThan(0);
      for (const ex of plan.routine.exercises) {
        expect(ex.restSeconds).toBe(original.exercises.find(e => e.id === ex.id)?.restSeconds);
        if (ex.supersetId) {
          const partners = original.exercises.filter(e => e.supersetId === ex.supersetId);
          expect(plan.routine.exercises.filter(e => e.supersetId === ex.supersetId)).toHaveLength(partners.length);
        }
      }
    }
    expect(original).toEqual(snapshot);
  }
});

it("keeps the chosen movement, warns when even one round with warm-ups exceeds the budget", () => {
  const routine = templateToRoutine(ROUTINE_TEMPLATES[0]!);
  const last = routine.exercises.at(-1)!;
  expect(timeWorkout(routine, 20, library, last.id).routine.exercises).toContainEqual(last);
  last.sets[0]!.type = "warmup";
  last.restSeconds = 600;
  const plan = timeWorkout(routine, 20, library, last.id);
  expect(plan.over).toBe(true);
  expect(plan.routine.exercises[0]?.sets.map(s => s.type)).toEqual(["warmup", "normal"]);
});
