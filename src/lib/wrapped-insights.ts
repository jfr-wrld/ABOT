import { startOfWeek } from "./analytics";
import { isWorkingSet, legacyAssistance, sessionDurationSec, setLoadMode, variantKey } from "./calc";
import { EQUIPMENT_LABELS, type Exercise, type WorkoutSession, type LoadMode } from "@/types/workout";

type Lift = { name: string; mode: LoadMode; reps: number; kg: number; added: boolean };
type Series = { lift: Lift; metric: "load" | "reps" | "assistance"; points: { at: number; value: number }[] };
const day = (at: number) => {
  const d = new Date(at);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
};

export function wrappedInsights(logged: WorkoutSession[], byId: Record<string, Exercise>, firstDay: 0 | 1) {
  const weeks = new Set<number>();
  const hours = Array<number>(24).fill(0);
  const muscles = new Map<string,number>();
  const gear = new Map<string, number>();
  const series = new Map<string, Series>();
  let reps = 0, longest = 0, gap = 0, previous = 0, sets = 0, heavy = 0;
  let heaviest: Lift | undefined;
  for (const session of [...logged].sort((a,b) => a.startedAt - b.startedAt)) {
    const at = session.startedAt;
    const date = day(at);
    weeks.add(day(startOfWeek(at, firstDay)));
    hours[new Date(at).getHours()]++;
    if (previous) gap = Math.max(gap, date - previous - 1);
    previous = date;
    longest = Math.max(longest, sessionDurationSec(session));
    const best = new Map<string, number>();
    for (const ex of session.exercises) {
      const def = byId[ex.exerciseId];
      for (const set of ex.sets) {
        if (!set.completed || set.type === "warmup") continue;
        if (def) {
          const label = EQUIPMENT_LABELS[def.equipment];
          gear.set(label, (gear.get(label) ?? 0) + 1);
        }
        if (!isWorkingSet(set)) continue;
        reps += set.reps!;
        sets++;
        if (!def || legacyAssistance(set, def)) continue;
        for (const m of def.primaryMuscles) muscles.set(m, (muscles.get(m) ?? 0) + 1);
        const kg = set.weightKg ?? 0;
        const mode = setLoadMode(set, def);
        const added = !!def.isBodyweight || set.bodyLoadKg !== undefined;
        const lift = { name: def.name, mode, reps: set.reps!, kg, added };
        if (kg > 0 && lift.reps <= 5) heavy++;
        if (kg > (heaviest?.kg ?? 0)) heaviest = lift;
        if (!kg && !added && def.logType !== "reps_only") continue;
        const metric = kg < 0 ? "assistance" : kg ? "load" : "reps";
        const key = JSON.stringify([variantKey(ex.exerciseId, def, session.locationId), mode, added, metric, kg ? lift.reps : 0]);
        if (!series.has(key)) series.set(key, { lift, metric, points: [] });
        best.set(key, Math.max(best.get(key) ?? -Infinity, kg || lift.reps));
      }
    }
    for (const [key, value] of best) series.get(key)!.points.push({ at, value });
  }
  let streak = 0, run = 0, last = -Infinity;
  for (const week of weeks) {
    run = week - last === 7 ? run + 1 : 1;
    streak = Math.max(streak, run);
    last = week;
  }
  const trends = [...series.values()].filter(s => s.points.length > 1).map(s => {
    const first = s.points[0].value, latest = s.points.at(-1)!.value;
    return { ...s, first, latest, gain: (latest - first) / Math.abs(first) };
  }).sort((a,b) => b.points.length - a.points.length || b.gain - a.gain);
  const improvement = trends.filter(s => s.gain >= 0.005).sort((a,b) => b.gain - a.gain)[0];
  // Prefer another lift. One exercise can still have distinct assisted and unassisted progress.
  const evolution = trends.find(s => s.lift.name !== improvement?.lift.name)
    ?? trends.find(s => s.metric !== improvement?.metric)
    ?? trends[0];
  const hour = hours.indexOf(Math.max(...hours));
  const early = hours.slice(4,9).reduce((a,b) => a+b,0);
  const night = [...hours.slice(20), ...hours.slice(0,4)].reduce((a,b) => a+b,0);
  const equipment = [...gear].sort((a,b) => b[1]-a[1]);
  const n = logged.length;
  const counts = [...muscles.values()];
  const balanced = counts.length >= 4 && Math.max(...counts) <= 2 * Math.min(...counts);
  const style = n < 3 || !sets ? "The Starter" : streak >= 8 ? "The Machine"
    : early > n / 2 ? "The Early Beast" : night > n / 2 ? "The Night Warrior"
    : heavy > sets / 2 ? "The Powerhouse" : gap >= 28 ? "The Comeback"
    : reps >= 150 * n ? "The Volume King" : balanced ? "The Architect" : gear.size === 1 ? "The Specialist" : "The Explorer";
  return { muscleCount: muscles.size, weeks: weeks.size, streak, gap, longest, hour, hours, heaviest, reps, equipment, evolution, improvement, style, heavy, early, night };
}
