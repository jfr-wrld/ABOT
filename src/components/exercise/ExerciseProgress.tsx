"use client";

import { useMemo, useState } from "react";
import { useT } from "@/i18n";
import { Select } from "@/components/ui/Select";
import { ExerciseGoal, goalLoad, goalValue } from "@/components/progress/ExerciseGoal";
import { Chart, SessionComparison } from "@/components/progress/Performance";
import { variantKey } from "@/lib/calc";
import { targetsFor } from "@/lib/exercise-goals";
import { trainingInsights, type Metric } from "@/lib/training-insights";
import { useSettingsStore } from "@/store/useSettingsStore";
import type { Exercise, WorkoutSession, WeightUnit } from "@/types/workout";

export function ExerciseProgress({exercise, done, gym, unit, now, range, from}: {
  range: React.ReactNode; from: number;
  exercise: Exercise; done: WorkoutSession[]; gym?: string; unit: WeightUnit; now: number;
}) {
  const t = useT();
  const goals = useSettingsStore(s => s.exerciseGoals);
  const firstDay = useSettingsStore(s => s.firstDayOfWeek);
  const [picked,setPicked] = useState("");
  const variant = variantKey(exercise.id,exercise,gym);
  const { lifts, trends, singles } = useMemo(() => {
    const logs = done.map(s => ({...s, exercises:s.exercises.filter(e=>e.exerciseId === exercise.id)}));
    return trainingInsights(logs,{[exercise.id]:exercise},-Infinity,now,firstDay);
  },[done,exercise,now,firstDay]);

  const choices = new Map<string,{metric: Metric; load?: number | null}>();
  for (const target of targetsFor(variant,goals)) choices.set(target.id,target);
  for (const [id,series] of [...trends,...singles]) choices.set(id,series);
  const base: Metric = exercise.logType === "duration" ? "Duration" :
    exercise.logType === "distance_duration" ? "Distance" :
    exercise.isBodyweight || exercise.logType === "reps_only" ? "Reps" : "Estimated 1RM";
  const load = base === "Reps" ? 0 : null;
  const fallback = JSON.stringify([variant,base,load]);
  if (!choices.has(fallback)) choices.set(fallback,{metric:base,load});
  const id = choices.has(picked) ? picked : choices.keys().next().value ?? fallback;
  const {metric} = choices.get(id)!;
  // Keep the selected metric and its goal available even in an empty period.
  const full = lifts.get(id);
  const windowed = full && Number.isFinite(from) ? {
    ...full,
    points: full.points.filter(p => p.day >= from),
    sessions: full.sessions.filter(p => p.day >= from),
  } : full;
  const series = windowed?.sessions.length ? windowed : undefined;
  const options = [...choices].map(([value,item]) => ({
    value, label:t(item.metric) + goalLoad(item.load,unit,t),
  }));
  return <section aria-label={t("Exercise progress")} className="space-y-2">
    {options.length > 1 && <Select className="w-full" aria-label={t("Metric")} value={id} options={options} onChange={setPicked} />}
    {range}
    {full && !series && <p role="status" className="text-sm text-text-muted">{t("No sets in this range yet.")}</p>}
    {series && series.points.length > 1 ?
      <Chart key={`chart:${id}:${from}`} series={series} name={exercise.name} showName={false} unit={unit} now={now} /> :
      series ? <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs text-text-muted">
        <span>{t("One point so far.")}</span>
        <strong className="num text-sm text-text">{t(metric)} · {goalValue(series.points[0].score,metric,unit,t)}</strong>
      </div> : null}
    {series && series.sessions.length >= 2 && <SessionComparison key={`compare:${id}:${from}`}
      data={{completed:done, unit}} series={series} />}
    <ExerciseGoal key={id+unit} id={id} series={series} metric={metric} unit={unit} />
  </section>;
}
