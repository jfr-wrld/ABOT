import { hasMeasure } from "./set-metrics";
import type { Exercise, MuscleGroup, PersonalRecord, WorkoutSet, WorkoutSession } from "@/types/workout";
import { startOfDay, startOfWeek } from "./analytics";
import { addToPRTable, estimate1RM, isWorkingSet, recordsBeaten, setLoadMode, setVolume, variantKey, type PRTable } from "./calc";
import { periodTotals } from "./progress";

type Point = { day: number; score: number; sessionId: string };
export type Metric = "Estimated 1RM" | "Reps" | "Duration" | "Distance";
export type Series = { metric: Metric; load?: number; exercise: Exercise; gym?: string; sessions: Point[]; points: Point[] };

/** Shared by the live logger and the historical charts. */
export function recordMeasures(set: WorkoutSet, exercise: Exercise,
  record: (metric: Metric, score: number, load?: number) => void) {
  if (!set.completed || set.type === "warmup" || setLoadMode(set, exercise) !== exercise.loadMode) return;
  if (exercise.logType === "distance_duration") {
    if (set.distanceM) record("Distance", set.distanceM);
    else if (set.durationSec) record("Duration", set.durationSec);
  } else if (exercise.logType === "duration") record("Duration", set.durationSec ?? 0);
  else if (set.reps) {
    record("Reps", set.reps, set.weightKg ?? 0);
    if (!exercise.isBodyweight && exercise.logType !== "reps_only" && set.weightKg && set.weightKg > 0 && set.reps <= 12) {
      record("Estimated 1RM", estimate1RM(set.weightKg, set.reps));
    }
  }
}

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
          if (!set.completed || set.type === "warmup") continue;
          const volume = isWorkingSet(set) ? setVolume(set, exercise) : 0;
          if (volume) for (const muscle of exercise.primaryMuscles) {
            const row = muscles.get(muscle) ?? new Map<number, number>();
            row.set(week, (row.get(week) ?? 0) + volume);
            muscles.set(muscle, row);
          }
          if (session.adaptedRoutine) continue;
          const record = (metric: Metric, score: number, load?: number) => {
            if (!(score > 0) || !Number.isFinite(score)) return;
            const key = JSON.stringify([variantKey(exercise.id, exercise, session.locationId), metric, load]);
            const series: Series = lifts.get(key) ?? {
              metric, load, exercise, gym: exercise.isMachineDependent ? session.locationId : undefined, sessions: [], points: [],
            };
            // Session comparisons retain every visit, while the chart keeps one best per day.
            const visit = series.sessions.at(-1);
            if (visit?.sessionId === session.id) {
              if (visit.score >= score) return;
              series.sessions.pop();
            }
            series.sessions.push({ day: session.startedAt, score, sessionId: session.id });
            const last = series.points.at(-1);
            if (last?.day === day && last.score >= score) return;
            if (last?.day === day) series.points.pop();
            series.points.push({ day, score, sessionId: session.id });
            lifts.set(key, series);
          };
          recordMeasures(set, exercise, record);
        }
      }
    }
    addToPRTable(baseline, session, byId);
  }
  const candidates = [...lifts].filter(([, s]) =>
    (s.metric !== "Reps" || !s.load || s.load < 0 || s.exercise.isBodyweight ||
      s.exercise.logType === "reps_only" || s.points.some(p => p.score > 12)))
    .sort(([, a], [, b]) => b.points.at(-1)!.day - a.points.at(-1)!.day);
  const trends = candidates.filter(([,s]) => s.sessions.length >= 2);
  const singles = candidates.filter(([,s]) => s.sessions.length === 1);
  return { lifts, records: records.reverse(), trends, singles, muscles: [...muscles] };
}

export function monthlyRecap(sessions: WorkoutSession[], byId: Record<string, Exercise>, month: number, now: number) {
  const start = new Date(month);
  const from = new Date(start.getFullYear(), start.getMonth(), 1).getTime();
  const to = Math.min(now + 1, new Date(start.getFullYear(), start.getMonth() + 1, 1).getTime());
  const days = new Set(sessions.filter(s => s.status === "completed" && s.startedAt >= from && s.startedAt < to).map(s => startOfDay(s.startedAt)));
  return { ...periodTotals(sessions, from, to, byId), days: days.size };
}

/** Preserve the logged order across repeated blocks. Keep other loads visible for context. */
export function comparisonSets(session: WorkoutSession, exercise: Exercise) {
  return session.exercises.flatMap(block => block.exerciseId !== exercise.id ? [] :
    block.sets.filter(set => set.completed && set.type !== "warmup" &&
      setLoadMode(set, exercise) === exercise.loadMode && hasMeasure(set, exercise.logType)));
}
