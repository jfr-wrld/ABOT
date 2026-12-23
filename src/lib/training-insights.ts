import type { Exercise, MuscleGroup, PersonalRecord, WorkoutSession } from "@/types/workout";
import { startOfDay, startOfWeek } from "./analytics";
import { addToPRTable, estimate1RM, isWorkingSet, recordsBeaten, setLoadMode, setVolume, variantKey, type PRTable } from "./calc";
import { periodTotals } from "./progress";

type Point = { day: number; score: number; sessionId: string };
type Series = { exercise: Exercise; gym?: string; points: Point[] };

export function steadyStrength(points: Point[], now: number): boolean {
  const recent = points.slice(-4);
  if (recent.length < 4 || recent[3].day - recent[0].day < 14 * 86400000 - 3600000) return false;
  const values = recent.map(p => p.score);
  return Math.max(...values) <= Math.min(...values) * 1.02 &&
    recent.every((p, i) => (recent[i + 1]?.day ?? now) - p.day <= 21 * 86400000 + 3600000);
}

export function trainingInsights(sessions: WorkoutSession[], byId: Record<string, Exercise>, from: number, now: number, firstDay: 0 | 1) {
  const completed = sessions.filter(s => s.status === "completed" && s.startedAt <= now).sort((a,b) => a.startedAt - b.startedAt);
  const baseline: PRTable = {};
  const records: PersonalRecord[] = [];
  const lifts = new Map<string, Series>();
  const muscles = new Map<MuscleGroup, Map<number, number>>();
  for (const session of completed) {
    if (session.startedAt >= from) {
      records.push(...recordsBeaten(session, [], byId, baseline));
      const week = startOfWeek(session.startedAt, firstDay);
      const day = startOfDay(session.startedAt);
      for (const block of session.exercises) {
        const exercise = byId[block.exerciseId];
        if (!exercise) continue;
        for (const set of block.sets) {
          if (!isWorkingSet(set)) continue;
          const volume = setVolume(set, exercise);
          for (const muscle of exercise.primaryMuscles) {
            if (!volume) continue;
            const row = muscles.get(muscle) ?? new Map<number, number>();
            row.set(week, (row.get(week) ?? 0) + volume);
            muscles.set(muscle, row);
          }
          if (exercise.isBodyweight || !set.weightKg || set.weightKg <= 0 || !set.reps || set.reps > 12 ||
            session.adaptedRoutine || setLoadMode(set, exercise) !== exercise.loadMode) continue;
          const key = variantKey(exercise.id, exercise, session.locationId);
          const series: Series = lifts.get(key) ?? { exercise, gym: exercise.isMachineDependent ? session.locationId : undefined, points: [] };
          const score = estimate1RM(set.weightKg, set.reps);
          const last = series.points.at(-1);
          if (last?.day === day && last.score >= score) continue;
          if (last?.day === day) series.points.pop();
          series.points.push({ day, score, sessionId: session.id });
          lifts.set(key, series);
        }
      }
    }
    addToPRTable(baseline, session, byId);
  }
  const trends = [...lifts].filter(([, s]) => s.points.length >= 2)
    .sort(([, a], [, b]) => b.points.at(-1)!.day - a.points.at(-1)!.day);
  return { records: records.reverse(), trends, muscles: [...muscles] };
}

export function monthlyRecap(sessions: WorkoutSession[], byId: Record<string, Exercise>, month: number, now: number) {
  const start = new Date(month);
  const from = new Date(start.getFullYear(), start.getMonth(), 1).getTime();
  const to = Math.min(now + 1, new Date(start.getFullYear(), start.getMonth() + 1, 1).getTime());
  const days = new Set(sessions.filter(s => s.status === "completed" && s.startedAt >= from && s.startedAt < to).map(s => startOfDay(s.startedAt)));
  return { ...periodTotals(sessions, from, to, byId), days: days.size };
}
