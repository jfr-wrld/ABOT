import type { Exercise, MuscleGroup, Routine, WorkoutSession } from "@/types/workout";
import type { WorkoutSchedule } from "./notifications/schedule";
import { sessionDurationSec } from "./calc";
import { movementPattern } from "./exercise-swapper";
import { BUCKET_OF, type Bucket } from "./training-focus";
import { plannedMinutes } from "./time-workout";

type Block = Routine["exercises"][number] | WorkoutSession["exercises"][number];

// Routine IDs survive edits. Compare the work actually completed, including pairings,
// so an old version or a partially completed workout cannot shorten today's estimate.
function structure(blocks: Block[]) {
  const groups = new Map<string, number>();
  return JSON.stringify(blocks.map(block => {
    if (block.supersetId && !groups.has(block.supersetId)) groups.set(block.supersetId, groups.size);
    return [block.exerciseId, block.variation, block.restSeconds, block.supersetId ? groups.get(block.supersetId) : null,
      block.sets.filter(s => !("completed" in s) || s.completed).map(s => s.type === "warmup")];
  }));
}

export function routineTime(routine: Routine, sessions: WorkoutSession[], now: number) {
  const layout = structure(routine.exercises);
  const recent = sessions.filter(s => s.routineId === routine.id && s.status === "completed" &&
    !s.adaptedRoutine && !s.timeBudgetMin && s.finishedAt != null && s.finishedAt <= now &&
    s.finishedAt > s.startedAt && s.exercises.some(e => e.sets.some(set => set.completed && set.type !== "warmup")))
    .sort((a,b) => b.startedAt - a.startedAt);
  const samples: number[] = [];
  for (const session of recent) {
    if (structure(session.exercises) !== layout) continue;
    const seconds = sessionDurationSec(session, now);
    if (seconds < 60) continue;
    samples.push(seconds);
    if (samples.length === 5) break;
  }
  if (!samples.length) return { minutes: plannedMinutes(routine), count: 0 };
  samples.sort((a,b) => a - b);
  const middle = Math.floor(samples.length / 2);
  const median = samples.length % 2 ? samples[middle]! : (samples[middle-1]! + samples[middle]!) / 2;
  return { minutes: Math.round(median / 60), count: samples.length };
}

export function scheduledRoutines(schedule: WorkoutSchedule, routines: Routine[]) {
  const byId = new Map(routines.map(r => [r.id, r]));
  const days = schedule.enabled ? Object.values(schedule.days).filter(d => d.on) : [];
  const slots = days.flatMap(day => {
    const r = day.routineId && byId.get(day.routineId);
    return r && r.exercises.length ? [r] : [];
  });
  return { slots, unassigned: days.length - slots.length };
}

export function reviewRoutines(slots: Routine[], byId: Record<string, Exercise>) {
  const muscles = new Map<MuscleGroup, number>();
  const balance: Record<Bucket, number> = { push: 0, pull: 0, legs: 0, core: 0 };
  const overlaps: { routine: Routine; names: string[]; duplicate: boolean }[] = [];
  const seen = new Set<string>();
  let total = 0;
  let unknown = 0;
  for (const routine of slots) {
    const patterns = new Map<string, Map<string, string>>();
    const entries = new Map<string, number>();
    for (const block of routine.exercises) {
      const work = block.sets.filter(s => s.type !== "warmup").length;
      if (!work) continue;
      total += work;
      const ex = byId[block.exerciseId];
      if (!ex?.primaryMuscles.length) { unknown += work; continue; }
      for (const muscle of new Set(ex.primaryMuscles)) muscles.set(muscle, (muscles.get(muscle) ?? 0) + work);
      const buckets = new Set(ex.primaryMuscles.map(m => BUCKET_OF[m]));
      for (const bucket of buckets) if (bucket) balance[bucket] += work;
      if (seen.has(routine.id)) continue;
      const key = JSON.stringify([ex.id, block.variation]);
      const count = (entries.get(key) ?? 0) + 1;
      entries.set(key, count);
      if (count === 2) overlaps.push({ routine, names: [ex.name], duplicate: true });
      const pattern = movementPattern(ex);
      if (pattern.startsWith("isolation-") || ex.logType !== "weight_reps") continue;
      const family = pattern + ":" + ex.primaryMuscles[0];
      const group = patterns.get(family) ?? new Map<string, string>();
      group.set(ex.id, ex.name);
      patterns.set(family, group);
    }
    for (const group of patterns.values()) {
      if (group.size >= 2) overlaps.push({ routine, names: [...group.values()], duplicate: false });
    }
    seen.add(routine.id);
  }
  return { total, unknown, balance, overlaps, muscles: [...muscles].sort((a,b) => b[1] - a[1]) };
}
