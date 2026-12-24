import type { Exercise, SetType, WorkoutSet } from "@/types/workout";

/** Keep the Finish preview and the bulk action in agreement for timed and rep sets. */
export function readyToComplete(set: WorkoutSet) {
  return !set.completed && ((set.reps ?? 0) > 0 || (set.durationSec ?? 0) > 0 || (set.distanceM ?? 0) > 0);
}

/** Display numbers for a list of sets: warm-ups get none, every other set counts 1, 2, 3. */
export function setNumbers(sets: { type: SetType }[]): (number | null)[] {
  let n = 0;
  return sets.map((s) => (s.type === "warmup" ? null : ++n));
}

/**
 * The built-in library (`seed`, see useExerciseStore.loadSeed), then exercises the user owns (custom and adopted catalog copies), then catalog
 * entries not already owned. An owned copy wins over the catalog row with the same id.
 */
export function buildExerciseIndex(
  seed: Exercise[],
  custom: Exercise[],
  catalog: Exercise[] = [],
): { list: Exercise[]; byId: Record<string, Exercise> } {
  const owned = new Set(custom.map((e) => e.id));
  const list = [...seed, ...custom, ...catalog.filter((e) => !owned.has(e.id))].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const byId: Record<string, Exercise> = {};
  for (const e of list) byId[e.id] = e;
  return { list, byId };
}
