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
  return <Link href="/settings?section=general" className="panel block px-3 py-2.5">
    <div className="flex items-center justify-between gap-2 text-sm font-bold">
      <span>{stats.days >= goal ? t("Weekly goal reached") : t("Weekly challenge")}</span>
      <span className="num">{stats.days} / {goal} {t("Days")}</span>
    </div>
    <progress className="mt-2 block h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-well [&::-webkit-progress-value]:bg-accent-solid" aria-label={t("Training days")} value={Math.min(goal, stats.days)} max={goal} />
  </Link>;
}
