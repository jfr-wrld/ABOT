"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useT } from "@/i18n";
import { buildPRTable } from "@/lib/calc";
import { rangeStart } from "@/lib/progress";
import { formatWeight } from "@/lib/units";
import { historyPath } from "@/lib/routes";
import { useLocationStore } from "@/store/useLocationStore";
import type { useProgressData } from "./useProgressData";

/** Compare the heaviest recorded sets in consecutive ranges without combining gym variants. */
export function LiftComparison({ data }: { data: ReturnType<typeof useProgressData> }) {
  const { completed, byId, from, to, weeks, now, firstDay, unit } = data;
  const t = useT();
  const gyms = useLocationStore(s => s.locations);
  const prior = rangeStart(weeks * 2, now, firstDay);
  const rows = useMemo(() => {
    const period = (start: number, end: number) => buildPRTable(
      completed.filter(s => s.startedAt >= start && s.startedAt < end), byId,
    );
    const before = period(prior, from);
    const current = period(from, to);
    return Object.entries(current).flatMap(([key, records]) => {
      const last = before[key]?.heaviest_weight;
      const best = records.heaviest_weight;
      if (!last || !best) return [];
      const exercise = byId[best.exerciseId];
      if (!exercise || exercise.isBodyweight) return [];
      const gym = exercise.isMachineDependent ? completed.find(s => s.id === best.sessionId)?.locationId : undefined;
      return [{ key, exercise, last, best, gym }];
    }).sort((a, b) => b.best.achievedAt - a.best.achievedAt).slice(0, 3);
  }, [byId, completed, from, prior, to]);
  if (!rows.length) return null;

  return (
    <section aria-label={t("Heaviest sets")} className="px-1">
      <h2 className="font-bold">{t("Heaviest sets")}</h2>
      <p className="text-xs text-text-muted">{t("Previous {n} weeks → last {n} weeks", { n: weeks })}</p>
      {rows.map(({ key, exercise, last, best, gym }) => (
        <Link key={key} href={historyPath(best.sessionId)} className="block border-b border-line py-3">
          <span className="block text-sm font-semibold">{exercise.name}</span>
          <span className="num flex flex-wrap items-center gap-2 text-sm">
            <span className="text-text-muted">{formatWeight(last.weightKg, unit)} × {last.reps}</span>
            <span aria-hidden="true">→</span>
            <strong>{formatWeight(best.weightKg, unit)} × {best.reps}</strong>
          </span>
          <span className="text-xs text-text-muted">
            {new Date(best.achievedAt).toLocaleDateString(t.locale, { day: "numeric", month: "short", year: "numeric" })}
            {gym && " · " + (gyms.find(g => g.id === gym)?.name ?? t("Gym"))}
          </span>
        </Link>
      ))}
    </section>
  );
}
