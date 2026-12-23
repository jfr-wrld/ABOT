import type { Weekday, WorkoutSchedule } from "./notifications/schedule";
import type { WorkoutSession } from "@/types/workout";

type Log = Pick<WorkoutSession, "startedAt" | "status" | "routineId">;

function midnight(at: number) {
  const date = new Date(at);
  return date.setHours(0, 0, 0, 0);
}

/** Project the next seven slots without writing guesses into the saved week or history.
 * A completed session can deliberately jump to the original weekday's routine.
 * Repeated IDs use their next occurrence in the cycle, not always the first. */
export function projectWeek(base: WorkoutSchedule, sessions: readonly Log[], now: number, available: ReadonlySet<string>) {
  const since = base.flexibleFrom;
  if (!base.enabled || since == null || midnight(since) > midnight(now)) return base;
  const first = new Date(since).getDay();
  const slots: Weekday[] = [];
  const cycle: string[] = [];
  for (let i = 0; i < 7; i++) {
    const wd = ((first + i) % 7) as Weekday;
    const day = base.days[wd];
    if (day.on && day.routineId) {
      slots.push(wd);
      if (available.has(day.routineId)) cycle.push(day.routineId);
    }
  }
  if (!cycle.length) return base;
  const today = new Date(now).getDay();
  const start = midnight(now);
  const tomorrow = new Date(start);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const logs = sessions.filter(s => s.status === "completed" && s.startedAt >= since && s.startedAt < tomorrow.getTime() &&
    s.routineId && cycle.includes(s.routineId)).sort((a, b) => a.startedAt - b.startedAt);
  let cursor = 0;
  let completedToday: string | undefined;
  for (const log of logs) {
    const next = cycle.indexOf(log.routineId!, cursor);
    cursor = ((next < 0 ? cycle.indexOf(log.routineId!) : next) + 1) % cycle.length;
    if (log.startedAt >= start) completedToday = log.routineId;
  }
  const days = { ...base.days };
  for (let i = 0; i < 7; i++) {
    const wd = ((today + i) % 7) as Weekday;
    if (!slots.includes(wd)) continue;
    // An unrelated workout occupies today on Home but does not consume a program slot.
    if (i === 0 && !completedToday && sessions.some(s => s.status === "completed" &&
      s.startedAt >= start && s.startedAt < tomorrow.getTime())) {
      days[wd] = { on: true, routineId: cycle[cursor]! };
      continue;
    }
    const routineId = i === 0 && completedToday ? completedToday : cycle[cursor++ % cycle.length]!;
    days[wd] = { on: true, routineId };
  }
  return { ...base, days };
}
