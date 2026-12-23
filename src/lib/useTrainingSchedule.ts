"use client";

import { useMemo } from "react";
import { useRoutineStore } from "@/store/useRoutineStore";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useReminderStore } from "@/store/useReminderStore";
import { projectWeek } from "./flexible-schedule";
import { useNow } from "./useNow";

export function useTrainingSchedule() {
  const schedule = useReminderStore(s => s.schedule);
  const sessions = useWorkoutStore(s => s.sessions);
  const routines = useRoutineStore(s => s.routines);
  const now = useNow(60_000, !!schedule.flexibleFrom);
  return useMemo(() => {
    if (!schedule.flexibleFrom) return schedule;
    const available = new Set(routines.filter(r => r.exercises.length).map(r => r.id));
    return projectWeek(schedule, sessions, now, available);
  }, [schedule, sessions, routines, now]);
}
