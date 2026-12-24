import type { Exercise, WorkoutSession } from "@/types/workout";
import { countSets, sessionDurationSec, sessionVolume } from "./calc";
import { startOfWeek } from "./analytics";

export interface PeriodTotals {
  workouts: number;
  volumeKg: number;
  durationSec: number;
  sets: number;
}

/** First instant of the range that ends with the current week and spans `weeks` weeks. */
export function rangeStart(weeks: number, now: number, firstDay: 0 | 1): number {
  const d = new Date(startOfWeek(now, firstDay));
  d.setDate(d.getDate() - (weeks - 1) * 7);
  return d.getTime();
}

/** Totals of finished workouts that started in [from, to). */
export function periodTotals(
  sessions: WorkoutSession[],
  from: number,
  to: number,
  byId?: Record<string, Exercise>,
): PeriodTotals {
  const out: PeriodTotals = { workouts: 0, volumeKg: 0, durationSec: 0, sets: 0 };
  for (const s of sessions) {
    if (s.status !== "completed" || s.startedAt < from || s.startedAt >= to) continue;
    out.workouts++;
    out.volumeKg += sessionVolume(s, byId);
    out.durationSec += sessionDurationSec(s);
    out.sets += countSets(s).completed;
  }
  return out;
}

/**
 * Change against the previous period as a whole percent. Null when there is nothing to compare
 * with, so the UI says "first period on record" instead of an invented +100%.
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Same weekday and local clock in the earlier window, including across DST changes. */
export function previousCutoff(now: number, weeks: number) {
  const date = new Date(now);
  date.setDate(date.getDate() - weeks * 7);
  return date.getTime() + 1;
}

/** Multiple workouts on one local day count once. Match the weekly challenge's eligibility. */
export function consistency(sessions: WorkoutSession[], from: number, to: number, firstDay: 0 | 1) {
  const days = new Set<number>();
  const weeks = new Map<number, number>();
  for (const s of sessions) {
    if (s.status !== "completed" || s.startedAt < from || s.startedAt >= to ||
        !s.exercises.some(e => e.sets.some(st => st.completed && st.type !== "warmup"))) continue;
    const day = new Date(s.startedAt).setHours(0, 0, 0, 0);
    if (days.has(day)) continue;
    days.add(day);
    const week = startOfWeek(day, firstDay);
    weeks.set(week, (weeks.get(week) ?? 0) + 1);
  }
  return { days: days.size, weeks, dates: days };
}

/** Today's session can only add a day if no qualifying set has been logged today. */
export function weeklyReview(sessions: WorkoutSession[], now: number, firstDay: 0 | 1, goal: number, weeks: number) {
  const from = rangeStart(weeks, now, firstDay);
  const current = consistency(sessions, from, now + 1, firstDay);
  const thisWeek = startOfWeek(now, firstDay);
  const trained = current.weeks.get(thisWeek) ?? 0;
  const today = new Date(now);
  const remaining = 7 - ((today.getDay() - firstDay + 7) % 7) -
    Number(current.dates.has(today.setHours(0,0,0,0)));
  const met = [...current.weeks].filter(([week, count]) => week < thisWeek && count >= goal).length;
  return { ...current, trained, remaining, reachable: trained + remaining >= goal, met: goal ? met : 0 };
}
