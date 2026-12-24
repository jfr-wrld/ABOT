"use client";

import { ExerciseGoal } from "./ExerciseGoal";
import { SlidersHorizontal } from "@/components/icons";
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/i18n";
import { historyPath } from "@/lib/routes";
import { comparisonSets, steadyStrength, type Series } from "@/lib/training-insights";
import { consistency, weeklyReview, percentChange } from "@/lib/progress";
import { formatWeight } from "@/lib/units";
import { formatDuration } from "@/lib/calc";
import { setText, clockText, distanceUnit, toDistance } from "@/lib/set-metrics";
import { useSettingsStore } from "@/store/useSettingsStore";
import { Select } from "@/components/ui/Select";
import type { useProgressData } from "./useProgressData";

type Data = ReturnType<typeof useProgressData>;
type Props = { data: Data };
const filters = ["All exercises", "Improving", "Declining", "Stable"] as const;
function delta(s: Series) {
  const points = s.points.length > 1 ? s.points : s.sessions;
  return percentChange(points.at(-1)!.score, points[0]!.score) ?? 0;
}
function direction(s: Series) {
  if (s.sessions.length < 2) return null;
  const pct = delta(s);
  return pct > 0 ? "Improving" : pct < 0 ? "Declining" : "Stable";
}

export function Performance({ data, trends, gym }: Props & {
  trends: [string, Series][]; gym: (id?: string) => string;
}) {
  const t = useT();
  const { now, unit } = data;
  const [filter, setFilter] = useState<typeof filters[number]>("All exercises");
  const [selected, setSelected] = useState("");
  const matches = trends.filter(([, s]) => filter === filters[0] || direction(s) === filter);
  const current = matches.find(([key]) => selected === key) ?? matches[0];
  const label = (s: Series) => s.exercise.name + gym(s.gym) + (s.load ? " · " +
    (s.load < 0 ? t("Assisted") + " " : "") + formatWeight(Math.abs(s.load), unit) : "") +
    (s.metric === "Estimated 1RM" ? "" : " · " + t(s.metric));
  if (!trends.length) return <p>{t("Log a work set in this period to set an exercise goal.")}</p>;
  return <>
    {trends.length > 1 && <div className="flex items-center gap-2">
      {current && matches.length > 1 && <Select className="flex-1" aria-label={t("Exercise trend")}
        value={current[0]} onChange={setSelected} options={matches.map(([value, s]) => ({ value, label: label(s) }))} />}
      {matches.length <= 1 && <span className="min-w-0 flex-1 text-sm font-semibold">{t(filter)}</span>}
      <Select className={"size-11 shrink-0 !justify-center !px-0 [&>svg]:hidden [&_.truncate]:sr-only " + (filter !== filters[0] ? "!bg-accent !text-on-accent" : "")}
        aria-label={t("Trend filter")} value={filter} onChange={setFilter}
        options={filters.map(value => ({ value, icon:<SlidersHorizontal size={18} aria-hidden="true" />, label: t(value) + " (" +
          (value === filters[0] ? trends.length : trends.filter(([,s]) => direction(s) === value).length) + ")" }))} />
    </div>}
    {!current ? <p>{t("No exercises match this trend.")}</p> :
      <div key={current[0]} className="space-y-2">
        {current[1].points.length > 1 ?
          <Chart series={current[1]} name={label(current[1])} showName={matches.length === 1} unit={unit} now={now} /> :
          matches.length === 1 && <h3 className="font-bold">{label(current[1])}</h3>}
        <ExerciseGoal key={unit} metric={current[1].metric} id={current[0]} series={current[1]} unit={unit} />
        {current[1].sessions.length >= 2 ? <SessionComparison data={data} series={current[1]} /> :
          <p className="text-xs text-text-muted">{t("Log another comparable session to see a trend.")}</p>}
      </div>}
  </>;
}

export function Chart({ series, name, showName, unit, now }: { showName:boolean; series: Series; name: string; unit: Data["unit"]; now: number }) {
  const t = useT();
  const { points, metric } = series;
  const first = points[0]!;
  const last = points.at(-1)!;
  const score = (v: number) => metric === "Duration" ? clockText(v) : metric === "Distance" ?
    toDistance(v, unit).toLocaleString(t.locale) + " " + distanceUnit(unit) : metric === "Reps" ?
      t.n(v, "{n} rep", "{n} reps") : formatWeight(v, unit);
  const year = new Date(first.day).getFullYear() === new Date(last.day).getFullYear() ? undefined : "2-digit";
  const date = (day: number) => new Date(day).toLocaleDateString(t.locale, { day: "numeric", month: "short", year });
  const min = Math.min(...points.map(p => p.score));
  const max = Math.max(...points.map(p => p.score));
  const range = Math.max(max - min, max * 0.1);
  const coords = points.map(p => ({
    x: 6 + 288 * (p.day - first.day) / (last.day - first.day),
    y: 48 - 78 * (p.score - (min + max) / 2) / range,
  }));
  const pct = delta(series);
  const plateau = metric === "Estimated 1RM" && steadyStrength(points, now);
  return <section className="space-y-2">
    {showName && <h3 className="break-words text-base font-bold">{name}</h3>}
    <p className="text-xs font-medium text-text-muted">{t(metric)}
      {series.exercise.loadMode === "per_hand" && " · " + t("Per hand")}</p>
    <div className="num flex flex-wrap items-baseline justify-between gap-1">
      <strong className="text-2xl">{score(last.score)}</strong>
      <span className="text-sm font-semibold">{t(direction(series)!)} {pct > 0 ? "+" : ""}{pct}%</span>
    </div>
    <figure className="rounded-xl bg-well px-3 py-2 shadow-[var(--sink)]">
      <svg viewBox="0 0 300 96" className="w-full text-accent-text" role="img"
        aria-label={name + " · " + date(first.day) + " " + score(first.score) + " → " + date(last.day) + " " + score(last.score)}>
        {[9,48,87].map(y => <path key={y} d={`M6 ${y}H294`} className="stroke-line" />)}
        <polyline points={coords.map(p => p.x + "," + p.y).join(" ")} stroke="currentColor" fill="none" strokeWidth={2.5} strokeLinejoin="round"/>
        {coords.map((p,i) => <circle key={points[i]!.day} cx={p.x} cy={p.y} r={i === coords.length-1 ? 4 : 2.5} fill="currentColor" />)}
      </svg>
      <figcaption className="num flex justify-between text-xs text-text-muted"><span>{date(first.day)}</span><span>{date(last.day)}</span></figcaption>
    </figure>
    {plateau && <p className="text-xs text-text-muted">{t("Possible plateau · within 2% across four training days.")}</p>}
    <details>
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">{t.n(points.length, "{n} training day", "{n} training days")}</summary>
      <p className="pb-2 text-xs text-text-muted">{metric === "Estimated 1RM" ? t("Best estimated 1RM per day, 1–12 reps.") : t("Best single set per day.")}{" "}
        {metric !== "Estimated 1RM" ? t("Repeat the same setup to compare your next session.") :
        plateau ? t("Review your last four sessions for changes in rest and effort.") :
        pct < 0 ? t("Compare reps and rest in your last two sessions before changing the load.") :
        t("Check your next Coach target before increasing the load.")}</p>
      {points.slice().reverse().map(p => <Link key={p.day} href={historyPath(p.sessionId)}
        className="num flex min-h-11 items-center justify-between border-t border-line">
        <span>{date(p.day)}</span><span>{score(p.score)}</span>
      </Link>)}
    </details>
  </section>;
}

export function PeriodReview({ data, compare }: Props & { compare: boolean }) {
  const t = useT();
  const update = useSettingsStore(s => s.update);
  const goal = useSettingsStore(s => s.weeklyGoal);
  const { completed, prevFrom, prevTo, totals, previous, unit, firstDay, buckets, weeks } = data;
  const current = weeklyReview(completed, data.now, firstDay, goal, weeks);
  const before = consistency(completed, prevFrom, prevTo, firstDay);
  const date = (day: number) => new Date(day).toLocaleDateString(t.locale, { day: "numeric", month: "short" });
  if (compare) {
    const rows = [
      [t("Training days"), before.days, current.days],
      [t("Workouts"), previous.workouts, totals.workouts],
      [t("Sets"), previous.sets, totals.sets],
      [t("Volume"), formatWeight(previous.volumeKg, unit), formatWeight(totals.volumeKg, unit)],
      [t("Time"), formatDuration(previous.durationSec, t), formatDuration(totals.durationSec, t)],
    ] as const;
    return <>
      <p>{t("Both periods end on the same weekday and local time.")}</p>
      <p className="text-xs text-text-muted">{t("Previous period")} · {date(prevFrom)} – {date(prevTo-1)}</p>
      <table className="num w-full table-fixed wrap-anywhere text-right">
        <thead><tr><th className="text-left">{t("Metric")}</th><th>{t("Previous")}</th><th>{t("Current")}</th></tr></thead>
        <tbody>{rows.map(([key, a, b]) => <tr key={key} className="border-t border-line">
          <th scope="row" className="py-3 text-left font-medium">{key}</th><td>{a}</td><td className="font-bold">{b}</td>
        </tr>)}</tbody>
      </table>
      {!previous.workouts && <p>{t("No workouts in the previous period.")}</p>}
    </>;
  }
  const days = buckets.map(b => current.weeks.get(b.weekStart) ?? 0);
  const trained = current.trained;
  return <>
    <div className="space-y-2 rounded-xl bg-well p-3 shadow-[var(--sink)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="progress-goal" className="font-semibold">{t("Weekly challenge")}</label>
        <Select id="progress-goal" value={goal} onChange={weeklyGoal => update({weeklyGoal})}
          options={[0,1,2,3,4,5,6,7].map(value => ({value, label:value ? t.n(value,"{n} training day","{n} training days") : t("Off")}))} />
      </div>
      {goal > 0 && <>
        <p className="num" aria-live="polite">{t("This week")} · {trained} / {goal} · {trained >= goal ? t("Weekly goal reached") : !current.reachable ? t("Goal out of reach this week. Start fresh next week.") :
          t.n(goal-trained,"{n} more training day","{n} more training days")}</p>
        <progress aria-label={t("Training days")} className="block h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-surface-2 [&::-webkit-progress-value]:bg-accent-solid" max={goal} value={Math.min(trained,goal)} />
      </>}
    </div>
    {!goal && <p className="font-bold">{t("{n} of {weeks} weeks active", { n: current.weeks.size, weeks })}</p>}

    {goal > 0 && <p>{t("{n} of {weeks} completed weeks met your current goal.", { n: current.met, weeks: weeks-1 })}</p>}
    <ol className="divide-y divide-line">{buckets.map((b,i) => {
      const count = days[i]!;
      const target = goal || 7;
      const active = i === weeks - 1;
      return <li key={b.weekStart}>
        <details>
          <summary className="min-h-11 cursor-pointer py-3">
            <span className="inline-flex w-[90%] items-center gap-2 align-middle">
              <span className="w-20 text-xs">{active ? t("This week") : date(b.weekStart)}</span>
              <span aria-hidden="true" className="h-2 flex-1 rounded-full bg-well shadow-[var(--sink)]">
                <span className="block h-full rounded-full bg-accent-solid" style={{width: Math.min(100,count/target*100) + "%"}} />
              </span>
              {goal > 0 && count >= goal && <span className="text-xs">{t("Goal reached")}</span>}
              <strong className="num">{count} / {target}</strong>
            </span>
          </summary>
          <div className="mb-2 rounded-xl bg-well p-3 text-xs shadow-[var(--sink)]">
            <p>{t("Training days")} · {Array.from({length:7},(_,offset) => {
              const d = new Date(b.weekStart);
              d.setDate(d.getDate()+offset);
              return current.dates.has(d.getTime()) ? date(d.getTime()) : null;
            }).filter(Boolean).join(", ") || "—"}</p>
            <p className="num mt-1">{t("Workouts")} {b.workouts} · {t("Sets")} {b.sets} · {formatWeight(b.volumeKg,unit)} · {formatDuration(b.durationSec,t)}</p>
          </div>
        </details>
      </li>;
    }).reverse()}</ol>
    <details className="text-xs text-text-muted">
      <summary className="min-h-11 cursor-pointer py-3">{t("How days count")}</summary>
      {t("One completed work set counts as a training day. The current week is still in progress.")}
    </details>
    <Link href="/progress/calendar" className="flex min-h-11 items-center font-semibold underline">{t("Training calendar")}</Link>
  </>;
}

export function SessionComparison({ data, series }: { data: Pick<Data, "completed" | "unit">; series: Series }) {
  const t = useT();
  const { exercise, sessions: points } = series;
  const [pair, setPair] = useState([points.at(-2)!.sessionId, points.at(-1)!.sessionId]);
  const left = points.findIndex(p => p.sessionId === pair[0]);
  const right = points.findIndex(p => p.sessionId === pair[1]);
  const valid = left >= 0 && right > left;
  const earlier = points[valid ? left : points.length-2]!;
  const later = points[valid ? right : points.length-1]!;
  const year = new Date(points[0]!.day).getFullYear() === new Date(points.at(-1)!.day).getFullYear() ? undefined : "2-digit";
  const date = (day: number) => new Date(day).toLocaleString(t.locale, {
    year,
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const columns = [earlier, later].map(point => {
    const session = data.completed.find(s => s.id === point.sessionId)!;
    return comparisonSets(session, exercise).map(set => <div key={set.id} className="py-1">
      {setText(set, exercise.logType, data.unit, {
      isBodyweight: exercise.isBodyweight, reps: n => t.n(n, "{n} rep", "{n} reps"),
      })}
      <div className="text-xs text-text-muted">{[
        set.type === "dropset" ? t("Drop set") : set.type === "failure" ? t("Failure") : "",
        set.rpe != null ? "RPE " + set.rpe : "",
      ].filter(Boolean).join(" · ")}</div>
    </div>);
  });
  const change = percentChange(later.score, earlier.score);
  return <details className="border-t border-line">
    <summary className="min-h-11 cursor-pointer py-3 font-semibold">{t("Compare sessions")}</summary>
    <p className="mb-2 text-xs text-text-muted">{t("Completed work sets. Tap a date for the full workout.")}{" "}
      {exercise.loadMode === "per_hand" ? t("Per hand") : exercise.loadMode === "unilateral" ? t("Per side") : null}</p>
    {points.length > 2 && <div className="grid grid-cols-2 gap-2">
      {[earlier,later].map((point,i) => <Select key={i} className="w-full"
        aria-label={i ? t("Later session") : t("Earlier session")} value={point.sessionId}
        options={(i ? points.slice(1) : points.slice(0,-1)).map(p => ({value:p.sessionId,label:date(p.day)}))}
        onChange={id => {
          const index = points.findIndex(p => p.sessionId === id);
          if (i) setPair([index <= points.indexOf(earlier) ? points[index-1]!.sessionId : earlier.sessionId, id]);
          else setPair([id, index >= points.indexOf(later) ? points[index+1]!.sessionId : later.sessionId]);
        }} />)}
    </div>}
    <p aria-live="polite" className="num py-2 font-bold">{t(series.metric)} · {change && change > 0 ? "+" : ""}{change}%</p>
    <table className="num w-full table-fixed text-right wrap-anywhere">
      <thead><tr><th className="w-10 text-left">{t("Set")}</th>{[earlier,later].map(p =>
        <th key={p.sessionId}><Link href={historyPath(p.sessionId)} className="inline-flex min-h-11 min-w-11 items-center underline">{date(p.day)}</Link></th>)}</tr></thead>
      <tbody>{Array.from({length: Math.max(...columns.map(c => c.length))}, (_,i) =>
        <tr key={i} className="border-t border-line"><th scope="row" className="py-2 text-left">{i+1}</th>
          {columns.map((c,j) => <td key={j}>{c[i] ?? "—"}</td>)}</tr>)}</tbody>
    </table>
  </details>;
}
