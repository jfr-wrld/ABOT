"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useT } from "@/i18n";
import { historyPath } from "@/lib/routes";
import { monthlyRecap, steadyStrength, trainingInsights } from "@/lib/training-insights";
import { formatWeight, toInput } from "@/lib/units";
import { useLocationStore } from "@/store/useLocationStore";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Select } from "@/components/ui/Select";
import { muscleLabel } from "@/components/exercise/MuscleTags";
import type { useProgressData } from "./useProgressData";

type Props = { data: ReturnType<typeof useProgressData> };
const tabs = ["Strength", "PR timeline", "Muscle volume", "Monthly recap"] as const;
const kinds = { heaviest_weight: "Heaviest", best_set_volume: "Best set volume", best_1rm: "Best e1RM" };

export function TrainingInsights({ data }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!data.completed.length) return null;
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
  const [tab, setTab] = useState<typeof tabs[number]>("Strength");
  const [month, setMonth] = useState<number>();
  const [limit, setLimit] = useState(20);
  const { trends, records, muscles } = useMemo(() => trainingInsights(completed, byId, from, now, firstDay),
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
    <div className="grid grid-cols-2 gap-2">
      {tabs.map(name => <Button key={name} variant={name === tab ? "primary" : "secondary"}
        aria-pressed={tab === name} onClick={() => setTab(name)}>{t(name)}</Button>)}
    </div>
    {tab !== "Monthly recap" && <p className="text-xs text-text-muted">{t("Last {n} weeks", { n: weeks })} · {date(from)} – {date(now)}</p>}
    {tab === "Strength" && <>
      <p className="text-xs text-text-muted">{t("Best estimated 1RM per day, 1–12 reps. Excludes bodyweight and adjusted sessions.")}</p>
      {!trends.length && <p>{t("Log the same weighted lift on two days to see a trend.")}</p>}
      {trends.map(([key, series]) => {
        const first = series.points[0]!;
        const last = series.points.at(-1)!;
        const delta = Math.round(100 * (last.score / first.score - 1));
        return <div className="border-t border-line pt-3" key={key}>
          <Link className="block min-h-11" href={historyPath(last.sessionId)}>
            <strong>{series.exercise.name}{gym(series.gym)}</strong>
            <div className="num flex justify-between"><span>{formatWeight(first.score, unit)} → {formatWeight(last.score, unit)}</span>
              <strong>{delta > 0 ? "+" : ""}{delta}%</strong></div>
          </Link>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
              {t.n(series.points.length, "{n} training day", "{n} training days")}
            </summary>
            {series.points.slice().reverse().map(point => (
              <Link key={point.day} href={historyPath(point.sessionId)}
                className="num flex min-h-11 items-center justify-between border-t border-line">
                <span>{date(point.day)}</span>
                <span>{formatWeight(point.score, unit)}</span>
              </Link>
            ))}
          </details>
          {steadyStrength(series.points, now) && <p className="mt-1 text-xs text-text-muted">{t("Possible plateau · within 2% across four training days.")}</p>}
        </div>;
      })}
    </>}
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
