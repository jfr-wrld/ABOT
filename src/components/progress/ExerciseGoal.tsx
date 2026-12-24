"use client";

import { useId, useState } from "react";
import { useT } from "@/i18n";
import { Button } from "@/components/ui/Button";
import { parseGoal } from "@/lib/exercise-goals";
import { clockText, distanceUnit, toDistance } from "@/lib/set-metrics";
import { formatWeight, toInput } from "@/lib/units";
import type { Metric, Series } from "@/lib/training-insights";
import type { WeightUnit } from "@/types/workout";
import { useSettingsStore } from "@/store/useSettingsStore";

export function goalValue(n: number, metric: Metric, unit: WeightUnit, t: ReturnType<typeof useT>) {
  if (metric === "Estimated 1RM") return formatWeight(n,unit);
  if (metric === "Duration") return clockText(n);
  if (metric === "Distance") return toDistance(n,unit).toLocaleString(t.locale) + " " + distanceUnit(unit);
  return t.n(n,"{n} rep","{n} reps");
}

export function goalLoad(load: number | null | undefined, unit: WeightUnit, t: ReturnType<typeof useT>) {
  if (!load) return "";
  return " · " + (load < 0 ? t("Assisted") + " " : "") + formatWeight(Math.abs(load),unit);
}

export function ExerciseGoal({ id, series, unit, metric, title }: {
  id: string; series?: Series; unit: WeightUnit; metric: Metric; title?: string;
}) {
  const inputId = useId();
  const t = useT();
  const goal = useSettingsStore(s => s.exerciseGoals[id]);
  const [draft, setDraft] = useState<string | null>(null);
  const best = series ? Math.max(...series.points.map(p => p.score)) : 0;
  const display = (n: number) => metric === "Estimated 1RM" ? toInput(n, unit) :
    metric === "Distance" ? toDistance(n,unit) : n;
  const label = metric === "Estimated 1RM" ? unit : metric === "Distance" ? distanceUnit(unit) :
    metric === "Duration" ? t("Seconds") : t("Reps");
  const format = (n: number) => goalValue(n,metric,unit,t);
  const gap = goal - best;
  const remaining = gap > 0 && display(gap) === 0
    ? "< " + (metric === "Estimated 1RM" && unit === "lbs" ? 0.1 : 0.01).toLocaleString(t.locale) + " " + label
    : gap > 0 ? format(gap) : "";
  const value = draft === null ? null : parseGoal(draft,metric,unit);
  function save(next: number | null) {
    const store = useSettingsStore.getState();
    const exerciseGoals = {...store.exerciseGoals};
    if (next === null) delete exerciseGoals[id];
    else exerciseGoals[id] = next;
    store.update({exerciseGoals});
    setDraft(null);
  }
  if (draft === null && !goal) return <Button className="w-full" onClick={() => setDraft("")}>{t("Set exercise goal")}</Button>;
  return <section className="space-y-2 rounded-xl bg-well p-3 shadow-[var(--sink)]" aria-label={t("Exercise goal")}>
    {draft === null && goal ? <>
      <div className="flex items-center justify-between gap-2">
        <strong className="min-w-0 break-words">{title ?? t("Exercise goal")}{!title && " · " + t(metric)}</strong>
        <Button onClick={() => setDraft(String(display(goal)))}>{t("Edit")}</Button>
      </div>
      <p className="num">{title ? t(metric) : t("Best in range")} · {series && format(best) + " / "}{format(goal)}</p>
      {series ? <>
      <progress aria-label={t("Exercise goal")} className="block h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-surface-2 [&::-webkit-progress-value]:bg-accent-solid" value={Math.min(best,goal)} max={goal} />
      <p className="text-xs">{best >= goal ? t("Goal reached") : t("{value} to go", {value:remaining})}</p>
      </> : <p className="text-xs text-text-muted">{t("No result in this period")}</p>}
    </> : <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (value) save(value); }}>
      {title && <strong className="block break-words">{title}</strong>}
      <label className="block font-semibold" htmlFor={inputId}>{t("Exercise goal")} · {t(metric)} ({label})</label>
      <input id={inputId} value={draft ?? ""} inputMode={metric === "Duration" || metric === "Reps" ? "numeric" : "decimal"}
        className="h-11 w-full rounded-xl bg-surface px-3 text-base" onChange={e => setDraft(e.target.value)} />
      {draft && !value && <p role="alert">{metric === "Duration" || metric === "Reps" ? t("Enter a positive whole number.") : t("Enter a positive number with up to two decimals.")}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" type="submit" disabled={!value || (!!goal && display(goal) === Number(draft?.replace(",",".")))}>{t("Save")}</Button>
        <Button onClick={() => setDraft(null)}>{t("Cancel")}</Button>
        {!!goal && <Button variant="ghost" onClick={() => save(null)}>{t("Remove")}</Button>}
      </div>
    </form>}
  </section>;
}
