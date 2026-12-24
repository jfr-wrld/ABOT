"use client";

import { useMemo, useState } from "react";
import { useT } from "@/i18n";
import { goalProgress, sessionGoals } from "@/lib/exercise-goals";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { goalValue, goalLoad } from "@/components/progress/ExerciseGoal";
import type { Exercise, WeightUnit, WorkoutSession } from "@/types/workout";

export function LiveGoal({exercise,unit}: {exercise: Exercise; unit: WeightUnit}) {
  const t = useT();
  const goals = useSettingsStore(s => s.exerciseGoals);
  const active = useWorkoutStore(s => Object.keys(goals).length ? s.active : null);
  if (!active) return null;
  const rows = goalProgress(active,exercise,goals);
  if (!rows.length) return null;
  const lines = rows.map(({id,score,target,metric,load}) => (
    <div key={id} className="flex flex-wrap items-center justify-between gap-1 py-1 text-xs">
      <span className="text-text-muted">{t(metric)}{goalLoad(load,unit,t)}</span>
      <strong className="num">{score >= target && <span className="text-accent-text">✓ {t("Goal reached")} · </span>}
        {score ? goalValue(score,metric,unit,t) : "—"} / {goalValue(target,metric,unit,t)}</strong>
    </div>
  ));
  return <div className="rounded-xl bg-well px-3 py-1 shadow-[var(--sink)]" role="status" aria-label={t("Exercise goal")}>
    {lines.length === 1 ? lines : <details>
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
        {t("Goals")} · {rows.filter(g=>g.score >= g.target).length} / {rows.length}
      </summary>
      {lines}
    </details>}
  </div>;
}

export function WorkoutGoals({session,byId,unit}: {
  session: WorkoutSession; byId: Record<string,Exercise>; unit:WeightUnit;
}) {
  const t = useT();
  const current = useSettingsStore(s=>s.exerciseGoals);
  const [now] = useState(() => Date.now());
  const goals = useMemo(()=>sessionGoals(session,byId,current,now),[session,byId,current,now]);
  if (!goals.length) return null;
  return <details className="panel px-4 text-sm">
    <summary className="min-h-11 cursor-pointer py-3 font-semibold">
      {t.n(goals.length,"{n} goal reached","{n} goals reached")}
      {!session.goalsAtFinish && <span className="text-xs text-text-muted"> · {t("Current goals")}</span>}
    </summary>
    <ul className="divide-y divide-line border-t border-line">
      {goals.map(({id,exercise,load,metric,score,target}) => <li key={id} className="py-2">
        <strong className="break-words">{exercise.name}{goalLoad(load,unit,t)}</strong>
        <p className="num text-xs text-text-muted">{t(metric)} · {goalValue(score,metric,unit,t)} / {goalValue(target,metric,unit,t)}</p>
      </li>)}
    </ul>
  </details>;
}
