import { currentT } from "@/i18n";
import { formatDuration } from "./calc";
import type { StoryData } from "./story-data";
import { formatWeight } from "./units";

type Insight = { title: string; main: string; sub: string; detail: string; rows: string[][]; points?: number[] };

export function insightCard(data: StoryData, index: number): Insight | undefined {
  if (!data.wrapped || index < 8 || index > 12) return;
  const t = currentT();
  const { insights: a, months, days } = data.wrapped;
  const peak = Math.max(...months);
  const month = new Date(2020, months.indexOf(peak), 1).toLocaleString(t.locale, { month: "long" });
  const weight = (kg: number) => formatWeight(kg, data.unit, true, t.locale);
  const side = (mode: string) => mode === "per_hand" ? " · " + t("Per hand") : mode === "unilateral" ? " · " + t("Per side") : "";
  const gear = a.equipment.map(([name, n]) => [t(name), t.n(n, "{n} set", "{n} sets")]);
  const stats = [[t("Active weeks"), String(a.weeks)], [t("Longest weekly streak"), String(a.streak)],
    [t("Most active month"), month + " · " + peak], [t("Longest workout"), formatDuration(a.longest)],
    [t("Logged reps"), String(a.reps)]];
  if (a.gap) stats.push([t("Days off before returning"), String(a.gap)]);
  if (index === 8) return { title: stats[0][0], main: String(a.weeks), sub: stats[1].join(" · "), detail: stats[2].join(" · "), rows: stats, points: months };
  if (index === 9) {
    const h = a.heaviest;
    if (!h) return { title: t("Logged reps"), main: String(a.reps), sub: t.n(data.setsDone, "{n} set", "{n} sets"), detail: gear[0]?.join(" · ") ?? "", rows: stats };
    const main = (h.added ? "+" : "") + weight(h.kg);
    const detail = t("Reps") + " × " + h.reps + side(h.mode);
    return { title: t("Heaviest external load"), main, sub: h.name, detail, rows: [[h.name, main], [t("Top set"), detail], ...gear] };
  }
  if (index === 12) {
    const reason = {
      "The Machine": stats[1], "The Early Beast": ["04:00–08:59", String(a.early)],
      "The Night Warrior": ["20:00–03:59", String(a.night)], "The Powerhouse": [t("Loaded sets of 1–5 reps"), String(a.heavy)],
      "The Comeback": [t("Days off before returning"), String(a.gap)], "The Volume King": stats[4],
      "The Specialist": gear[0], "The Starter": [t("Workouts"), String(data.workouts)],
      "The Architect": [t("Balanced primary muscles"), String(a.muscleCount)],
      "The Explorer": [t("Equipment types"), String(gear.length)],
    }[a.style]!;
    return { title: t("Training personality"), main: a.style, sub: reason.join(" · "), detail: t.n(days, "{n} training day", "{n} training days"), rows: [[a.style, ""], reason, ...gear] };
  }
  const trend = index === 10 ? a.evolution : a.improvement;
  if (!trend || (index === 10 && trend === a.improvement)) {
    if (index === 10) return { title: t("Longest workout"), main: formatDuration(a.longest), sub: stats[4].join(" · "), detail: stats[2].join(" · "), rows: stats };
    return { title: t("Most active month"), main: month, sub: t.n(peak, "{n} workout", "{n} workouts"), detail: gear[0]?.join(" · ") ?? "", rows: stats.concat(gear), points: months };
  }
  const { lift, first, latest, gain, metric, points } = trend;
  const value = (n: number) => metric === "reps" ? String(n) : (lift.added && n > 0 ? "+" : "") + weight(n);
  const unit = metric === "reps" ? t("Reps") : (metric === "assistance" ? t("Assistance") + " " : "") + "× " + lift.reps;
  const sub = lift.name + " · " + unit + side(lift.mode);
  return {
    title: index === 10 ? t("First vs latest") : t("Biggest improvement"),
    main: index === 10 ? value(latest) : "+" + Math.round(gain * 100) + "%",
    sub, detail: value(first) + " → " + value(latest),
    points: points.map(p => p.value),
    rows: [[sub, ""], ...points.map(p => [new Date(p.at).toLocaleDateString(t.locale), value(p.value)])],
  };
}
