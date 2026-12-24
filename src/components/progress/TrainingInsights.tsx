"use client";

import { useMemo, useState } from "react";
import { Performance, PeriodReview } from "./Performance";
import { ExerciseGoal, goalLoad } from "./ExerciseGoal";
import { goalIdentity } from "@/lib/exercise-goals";
import { useSettingsStore } from "@/store/useSettingsStore";
import Link from "next/link";
import { useT } from "@/i18n";
import { historyPath } from "@/lib/routes";
import { monthlyRecap, trainingInsights } from "@/lib/training-insights";
import { formatWeight, toInput } from "@/lib/units";
import { useLocationStore } from "@/store/useLocationStore";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Select } from "@/components/ui/Select";
import { muscleLabel } from "@/components/exercise/MuscleTags";
import type { useProgressData } from "./useProgressData";

type Props = { data: ReturnType<typeof useProgressData> };
const tabs = ["Exercise trends", "Goals", "Compare periods", "Consistency", "PR timeline", "Muscle volume", "Monthly recap"] as const;
const shortTabs = ["Trends","Goals","Compare periods","Consistency","PR","Muscle volume","Monthly recap"] as const;
const kinds = { heaviest_weight: "Heaviest", best_set_volume: "Best set volume", best_1rm: "Best e1RM" };

export function TrainingInsights({ data }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const hasGoals = useSettingsStore(s => Object.keys(s.exerciseGoals).length > 0);
  if (!data.completed.length && !hasGoals && !open) return null;
  return <>
    <Button aria-haspopup="dialog" onClick={() => setOpen(true)}>{t("Training insights")}</Button>
    <Sheet open={open} onClose={() => setOpen(false)} title={t("Training insights")}>
      {open && <Insights data={data} />}
    </Sheet>
  </>;
}

function Insights({ data }: Props) {
  const { completed, byId, from, now, firstDay, unit, buckets, weeks } = data;
  const gyms = useLocationStore(s => s.locations);
  const t = useT();
  const goals = useSettingsStore(s => s.exerciseGoals);
  const keys = Object.keys(goals);
  const [tab, setTab] = useState<typeof tabs[number]>(!completed.length && keys.length ? "Goals" : "Exercise trends");
  const [month, setMonth] = useState<number>();
  const [limit, setLimit] = useState(20);
  const { lifts, trends, singles, records, muscles } = useMemo(() => trainingInsights(completed, byId, from, now, firstDay),
    [completed, byId, from, now, firstDay]);
  const months = useMemo(() => [...new Set([now, ...completed.map(s => s.startedAt)].filter(at => at <= now).map(at => {
    const date = new Date(at);
    return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
  }))].sort((a,b) => b - a), [completed, now]);
  const current = month ?? months[0]!;
  const recap = useMemo(() => tab === "Monthly recap" ? monthlyRecap(completed, byId, current, now) : null,
    [tab, completed, byId, current, now]);
  const date = (at: number) => new Date(at).toLocaleDateString(t.locale, { day: "numeric", month: "short" });
  const gym = (id?: string) => id ? " · " + (gyms.find(g => g.id === id)?.name ?? t("Gym")) : "";
  const peak = Math.max(1, ...muscles.flatMap(([,row]) => [...row.values()]));
  return <div className="space-y-3 pb-4 text-sm">
    <div className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      {tabs.map((name,i) => <button type="button" key={name} aria-label={t(name)} className={"min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold " + (name === tab ? "bg-well shadow-[var(--sink)] text-text" : "text-text-muted")}
        aria-pressed={tab === name} onClick={e => {
          setTab(name);
          e.currentTarget.scrollIntoView({block:"nearest",inline:"center"});
        }}>{t(shortTabs[i]!)}</button>)}
    </div>
    {tab !== "Monthly recap" && tab !== "Exercise trends" && tab !== "Consistency" && <p className="text-xs text-text-muted">{t("Last {n} weeks", { n: weeks })} · {date(from)} – {date(now)}</p>}
    {tab === "Goals" && (keys.length ? keys.map(id => {
      const { exercise, gymId, metric, load } = goalIdentity(id,byId);
      const title = (exercise?.name ?? t("Removed exercise")) + gym(gymId) + goalLoad(load,unit,t);
      return <ExerciseGoal key={id + unit} id={id} series={lifts.get(id)} metric={metric} title={title} unit={unit} />;
    }) : <p>{t("Set a goal from Exercise trends.")}</p>)}
    {tab === "Exercise trends" && <Performance data={data} trends={[...trends,...singles]} gym={gym} />}
    {(tab === "Compare periods" || tab === "Consistency") && <PeriodReview data={data} compare={tab === "Compare periods"} />}
    {tab === "PR timeline" && <>
      {!records.length && <p>{t("No records beaten in this period. The first session sets the baseline.")}</p>}
      {records.slice(0,limit).map(r => <Link className="block border-t border-line pt-2" key={r.sessionId + r.setId + r.kind} href={historyPath(r.sessionId)}>
        <strong>{byId[r.exerciseId]?.name ?? r.exerciseId}</strong>
        <p className="num">{date(r.achievedAt)} · {t(kinds[r.kind])} · {formatWeight(r.value, unit)}</p>
        <p className="text-xs text-text-muted">{formatWeight(r.weightKg, unit)} × {r.reps}</p>
      </Link>)}
      {records.length > limit && <Button onClick={() => setLimit(limit + 20)}>{t("Show more")}</Button>}
    </>}
    {tab === "Muscle volume" && <>
      <p className="text-xs text-text-muted">{t("Weekly volume per primary muscle. A set can count toward several muscles.")}</p>
      {!muscles.length ? <p>{t("No loaded sets in this period.")}</p> :
        <div className="overflow-x-auto" role="region" aria-label={t("Muscle volume")} tabIndex={0}><table className="num w-full border-separate border-spacing-1 text-xs">
          <thead><tr><th>{unit}</th>{buckets.map(b => <th className="min-w-14" key={b.weekStart}>{date(b.weekStart)}</th>)}</tr></thead>
          <tbody>{muscles.map(([m,row]) => <tr key={m}><th className="sticky left-0 bg-surface py-3 text-left">{muscleLabel(m,t)}</th>
            {buckets.map(b => {
              const kg = row.get(b.weekStart) ?? 0;
              return <td key={b.weekStart} className="rounded-lg px-1 text-center"
                style={{backgroundColor: `color-mix(in srgb, var(--color-accent) ${kg ? 6 + 22 * kg / peak : 0}%, transparent)`}}>
                {kg ? toInput(kg,unit).toLocaleString(t.locale) : "–"}
              </td>;
            })}</tr>)}</tbody>
        </table></div>}
    </>}
    {recap && <>
      <Select className="w-full" aria-label={t("Month")} value={current} onChange={setMonth}
        options={months.map(value => ({value, label: new Date(value).toLocaleDateString(t.locale, {month:"long", year:"numeric"})}))} />
      <dl>{[[t("Workouts"),recap.workouts],[t("Training days"),recap.days],[t("Sets"),recap.sets],
        [t("Volume"),formatWeight(recap.volumeKg,unit)],[t("Time"),t("{n} min",{n:Math.round(recap.durationSec/60)})]].map(([name,value]) =>
          <div className="flex justify-between border-b border-line py-3" key={name}><dt>{name}</dt><dd className="num font-bold">{value}</dd></div>)}</dl>
      <Link className="flex min-h-11 items-center font-semibold underline" href="/progress/calendar">{t("Training calendar")}</Link>
    </>}
  </div>;
}
