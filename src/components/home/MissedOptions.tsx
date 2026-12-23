"use client";

import { useState } from "react";
import { useT } from "@/i18n";
import { useReminderStore } from "@/store/useReminderStore";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useRoutineStore } from "@/store/useRoutineStore";
import { projectWeek } from "@/lib/flexible-schedule";
import type { Weekday } from "@/lib/notifications/schedule";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { TimeWorkout } from "@/components/routines/TimeWorkout";
import type { Routine } from "@/types/workout";

export function MissedOptions({ day, now, routine }: { day: number; now: number; routine: Routine }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { schedule, update } = useReminderStore();
  const sessions = useWorkoutStore(s => s.sessions);
  const routines = useRoutineStore(s => s.routines);
  const active = useWorkoutStore(s => !!s.active);
  if (active) return null;
  const names = new Map(routines.filter(r => r.exercises.length).map(r => [r.id, r.name]));
  const projected = projectWeek({ ...schedule, flexibleFrom: day }, sessions, now, new Set(names.keys()));
  const changes = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now);
    date.setDate(date.getDate() + i);
    const wd = date.getDay() as Weekday;
    const before = schedule.days[wd].routineId;
    const after = projected.days[wd].routineId;
    if (!before || !after || before === after || !names.has(after)) return null;
    return <li key={wd} className="py-2">
      <p className="text-xs text-text-muted">{date.toLocaleDateString(t.locale, { weekday: "short", day: "numeric", month: "short" })}</p>
      {names.get(before) ?? t("Rest")} → <strong>{names.get(after)}</strong>
    </li>;
  });
  return <div className="relative">
    <Button className="w-full" onClick={() => setOpen(true)}>{t("Make up this workout")}</Button>
    <Sheet open={open} title={routine.name} onClose={() => setOpen(false)}>
      <p className="text-sm">{t("Train today without backdating your session.")}</p>
      <TimeWorkout name={routine.name} routine={routine} onStarted={() => setOpen(false)} />
      {schedule.flexibleFrom ? <p className="mt-3 text-sm">{t("Miss a workout? Continue it on your next training day.")}</p> :
        changes.some(Boolean) && <div className="mt-3 border-t border-line pt-3">
          <h3 className="font-semibold">{t("Flexible schedule")}</h3>
          <p className="mt-1 text-sm text-text-muted">{t("Continue from the missed day. Future slots follow completed workouts. Turn this off in reminder settings.")}</p>
          <ul className="my-2 divide-y divide-line text-sm">{changes}</ul>
          <Button className="w-full" variant="primary" onClick={() => {
            update({ flexibleFrom: day });
            setOpen(false);
          }}>{t("Enable flexible schedule")}</Button>
        </div>}
    </Sheet>
  </div>;
}
