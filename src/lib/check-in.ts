import { startOfDay, startOfWeek } from "./analytics";
import type { WorkoutSession } from "@/types/workout";

export type Rating = 1 | 2 | 3;
export interface CheckIn {
  at: number;
  sleep: Rating;
  energy: Rating;
  soreness: Rating;
}

export function normalizeCheckIn(value: unknown): CheckIn | null {
  if (!value || typeof value !== "object") return null;
  const { at, sleep, energy, soreness } = value as Partial<CheckIn>;
  const valid = (n: unknown): n is Rating => n === 1 || n === 2 || n === 3;
  return typeof at === "number" && at > 0 && Number.isFinite(at) && valid(sleep) && valid(energy) && valid(soreness)
    ? { at, sleep, energy, soreness } : null;
}

export function checkInToday(value: CheckIn | null, now: number) {
  return value && startOfDay(value.at) === startOfDay(now) ? value : null;
}

export function trainingChoice({ sleep, energy, soreness }: Omit<CheckIn, "at">) {
  if (soreness === 3 || (energy === 1 && sleep === 1)) return "rest";
  if (sleep === 1 || energy === 1 || soreness === 2) return "lighter";
  return "usual";
}

export function weeklyChallenge(sessions: WorkoutSession[], now: number, firstDay: 0 | 1) {
  const from = startOfWeek(now, firstDay);
  const days = new Set<number>();
  let total = 0;
  for (const session of sessions) {
    if (session.status !== "completed" || session.startedAt > now ||
        !session.exercises.some(e => e.sets.some(s => s.completed && s.type !== "warmup"))) continue;
    total++;
    if (session.startedAt >= from) days.add(startOfDay(session.startedAt));
  }
  const milestones = [1, 5, 10, 25, 50, 100, 250, 500, 1000];
  return { total, days: days.size, milestone: milestones.filter(n => n <= total).at(-1) ?? 0 };
}
