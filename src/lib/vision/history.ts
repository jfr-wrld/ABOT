import type { WorkoutSession } from "@/types/workout";
import { duration } from "./analysis";

// Combine repeated blocks once per session, weighting each measured rep equally.
export function visionHistory(sessions: WorkoutSession[], exerciseId: string, through: number) {
  return sessions.flatMap(session => {
    if (session.status !== "completed" || session.startedAt > through) return [];
    let count = 0, range = 0, time = 0;
    for (const block of session.exercises) {
      if (block.exerciseId !== exerciseId) continue;
      for (const set of block.sets) {
        const v = set.vision;
        if (!set.completed || set.type === "warmup" || !v || v.detected !== set.reps) continue;
        count += v.detected;
        range += v.range * v.detected;
        time += duration(v) * v.detected;
      }
    }
    return count ? [{ id: session.id, date: session.startedAt, range: Math.round(range/count), ms: time/count, count }] : [];
  }).sort((a,b) => b.date - a.date).slice(0,5);
}
