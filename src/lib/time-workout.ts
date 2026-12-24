import type { Exercise, Routine, RoutineExercise } from "@/types/workout";

export type WorkoutMinutes = 15 | 20 | 30 | 45;
export type Block = RoutineExercise[];

function blocksOf(routine: Routine) {
  const groups = new Map<string, Block>();
  for (const ex of routine.exercises) {
    const key = ex.supersetId ? "group:" + ex.supersetId : "single:" + ex.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(ex);
  }
  return [...groups.values()];
}

// Reserve five minutes to get ready, one minute per station and 45 seconds per set.
// Partners take turns in a superset, with one rest after the round.
function seconds(block: Block) {
  let total = block.length * 60;
  const rests: number[] = [];
  for (const ex of block) {
    total += ex.sets.length * 45;
    ex.sets.forEach((_, i) => { rests[i] = Math.max(rests[i] ?? 0, ex.restSeconds); });
  }
  return total + rests.reduce((a, b) => a + b, 0);
}

export function plannedMinutes(routine: Routine) {
  const blocks = blocksOf(routine);
  return blocks.length ? Math.ceil((300 + blocks.reduce((sum, block) => sum + seconds(block), 0)) / 60) : 0;
}

function rounds(block: Block, count: number) {
  return block.map(ex => {
    let work = 0;
    return { ...ex, sets: ex.sets.filter(s => s.type === "warmup" || ++work <= count) };
  });
}

export function timeWorkout(routine: Routine, minutes: WorkoutMinutes | null, byId: Record<string, Exercise>, priority?: string) {
  const blocks = blocksOf(routine);
  const compound = (block: Block) => block.some(e => byId[e.exerciseId]?.category === "compound");
  const main = blocks.find(block => block.some(e => e.id === priority)) ?? blocks.find(compound) ?? blocks[0];
  const ordered = blocks.slice().sort((a, b) => Number(b === main) - Number(a === main) || Number(compound(b)) - Number(compound(a)));
  const limit = minutes === null ? Infinity : minutes * 60;
  const selected = new Map<Block, Block>();
  let elapsed = blocks.length ? 300 : 0;

  function fit(block: Block, candidate: Block, required = false) {
    const before = selected.get(block);
    const next = elapsed + seconds(candidate) - (before ? seconds(before) : 0);
    if (!required && next > limit) return false;
    elapsed = next;
    selected.set(block, candidate);
    return true;
  }

  // Keep the main lift first in the budget, then distribute the remaining rounds.
  for (const block of ordered) {
    if (block === main && fit(block, block)) continue;
    fit(block, rounds(block, 1), block === main);
  }
  for (let n = 2; elapsed < limit; n++) {
    let grew = false;
    for (const [block, current] of selected) {
      const more = rounds(block, n);
      if (more.some((e, i) => e.sets.length > current[i]!.sets.length) && fit(block, more)) grew = true;
    }
    if (!grew) break;
  }
  const kept = new Map([...selected.values()].flat().map(ex => [ex.id, ex]));
  const exercises = routine.exercises.flatMap(e => kept.has(e.id) ? [kept.get(e.id)!] : []);
  return {
    routine: { ...routine, exercises }, blocks, main,
    minutes: Math.ceil(elapsed / 60), over: elapsed > limit,
    sets: exercises.reduce((n, e) => n + e.sets.length, 0),
  };
}

/** A one-session copy. A new movement must never inherit the original equipment's load. */
export function adaptSession(routine: Routine, reduction: 0 | 25 | 50, swaps?: ReadonlyMap<string, string>): Routine {
  const exercises = routine.exercises.map(block => {
    const replacement = swaps?.get(block.id);
    const work = block.sets.filter(set => set.type !== "warmup").length;
    const keep = Math.max(1, Math.round(work * (1 - reduction / 100)));
    let index = 0;
    const sets = block.sets.filter(set => set.type === "warmup" || ++index <= keep);
    if (!replacement) return { ...block, sets };
    return {
      ...block, exerciseId: replacement, variation: undefined, notes: undefined,
      sets: sets.map(set => ({ ...set, targetWeightKg: null })),
    };
  });
  return { ...routine, exercises };
}
