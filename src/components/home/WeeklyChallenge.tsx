"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useT } from "@/i18n";
import { weeklyChallenge } from "@/lib/check-in";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useWorkoutStore } from "@/store/useWorkoutStore";

export function WeeklyChallenge({ now }: { now: number }) {
  const t = useT();
  const goal = useSettingsStore(s => s.weeklyGoal);
  const first = useSettingsStore(s => s.firstDayOfWeek);
  const sessions = useWorkoutStore(s => s.sessions);
  const stats = useMemo(() => goal ? weeklyChallenge(sessions, now, first) : null, [goal, sessions, now, first]);
  if (!stats) return null;
  return <Link href="/settings?section=general" className="panel block p-3">
    <div className="flex items-center justify-between gap-2 text-sm font-bold">
      <span>{stats.days >= goal ? t("Weekly goal reached") : t("Weekly challenge")}</span>
      <span className="num">{stats.days} / {goal} {t("Days")}</span>
    </div>
    <progress className="my-2 block h-2 w-full accent-accent" aria-label={t("Training days")} value={Math.min(goal, stats.days)} max={goal} />
    <p className="text-xs text-text-muted">{stats.milestone
      ? t.n(stats.milestone, "Milestone reached · {n} workout", "Milestone reached · {n} workouts")
      : t("Complete a work set to count a training day.")}</p>
  </Link>;
}
