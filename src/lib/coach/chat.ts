import type { T } from "@/i18n";
import type { Exercise, WeightUnit, WorkoutSession } from "@/types/workout";
import { weeklyBuckets } from "../analytics";
import { weeklyChallenge } from "../check-in";
import { matchesVariant, sessionVolume, setVolume } from "../calc";
import { formatVolume } from "../units";
import { setText } from "../set-metrics";
import { suggestOverload } from "../progressive-overload";
import { changes, duration } from "../vision/analysis";
import { classify, normalize, type Intent } from "./intents";

export interface Context {
  sessions: WorkoutSession[];
  byId: Record<string, Exercise>;
  now: number;
  unit: WeightUnit;
  firstDay: 0 | 1;
  goal?: number | null;
  t: T;
}

export type Reply = {
  week?: { days:number; goal?:number|null; rows:{sets:number; volume:string; kg:number}[] };
  workout?: { volume:string; rows:{id:string; name:string; count:number}[] };
  target?: { name:string; value:string; why:string };
  vision?: { name:string; data:NonNullable<WorkoutSession["exercises"][number]["sets"][number]["vision"]> };
  comparison?: { volumes:number[]; title: string; delta?: string; sets: string[]; totals: string[]; note?: string };
  text: string; sources?: WorkoutSession[]; choices?: string[]; exercise?: string; intent?: Intent };

export function answer(c: Context, question: string, selected?: string, forced?: Intent, pending?: Intent): Reply {
  const { t, byId, unit, now } = c;
  const q = normalize(question);
  if (/\b(pain|injury|injured|sakit|nyeri|cedera|cidera|pusing|diagnosis|obat|hurt|dizzy)\b/.test(q))
    return { text: t("I can review training logs. Ask a healthcare professional about symptoms or injuries.") };
  const logs = c.sessions.filter(s => s.status === "completed" && s.startedAt <= now).sort((a,b) => b.startedAt-a.startedAt);
  if (!logs.length) return { text: t("Finish a workout first so I can use your training history.") };
  const vol = (n: number) => formatVolume(n, unit, t.locale);
  const intent = forced ?? classify(q);
  if (!forced && /\b(weather|cuaca|diet|calories|kalori|protein|supplement|suplemen|medicine|medication)\b/.test(q))
    return { text: t("Ask about your last workout, weekly totals, progress, next target or Vision.") };
  if (intent === "week") {
    const [before, current] = weeklyBuckets(logs, 2, now, c.firstDay, byId);
    const days = weeklyChallenge(logs, now, c.firstDay).days;
    return { week:{days,goal:c.goal,rows:[current,before].map(w=>({sets:w.sets,volume:vol(w.volumeKg),kg:w.volumeKg}))}, text: t("This week · {days} training days · {sets} sets · {volume}", {
      days: c.goal ? days + "/" + c.goal : days, sets: current.sets, volume: vol(current.volumeKg),
    }) + "\n" + t("Last week · {sets} sets · {volume}", {sets: before.sets, volume:vol(before.volumeKg)}) };
  }
  const ids = [...new Set(logs.flatMap(s => s.exercises.map(e => e.exerciseId)))].filter(id => byId[id]);
  const contains = (s: string) => s && (" "+q+" ").includes(" "+s+" ");
  const catalog = Object.keys(byId);
  const full = catalog.filter(id => contains(normalize(byId[id].name))).sort((a,b) => byId[b].name.length-byId[a].name.length);
  const partial = catalog.filter(id => contains(normalize(byId[id].name.split("(")[0])));
  const known = full.length ? full : partial;
  if (!forced && known.length && !known.some(key => ids.includes(key))) return {text:t("No matching workout found.")};
  const candidates = known.filter(key=>ids.includes(key));
  if (!forced && candidates.length > 1 && !candidates.every(id => normalize(byId[candidates[0]].name).includes(normalize(byId[id].name))))
    return { text:t("Which exercise?"), choices:candidates, intent:intent ?? pending ?? "compare" };
  const id = forced ? selected : candidates[0] ?? selected;
  const topic = intent ?? (candidates.length ? pending ?? "compare" : undefined);
  if (!topic) return { text: t("Ask about your last workout, weekly totals, progress, next target or Vision.") };
  if (!id && (topic === "compare" || topic === "next"))
    return { text: t("Which exercise?"), choices:ids, intent:topic };
  const ex = id ? byId[id] : undefined;
  const visits = logs.filter(s => !id || s.exercises.some(b => b.exerciseId === id));
  const latest = visits[0];
  if (!latest || (id && !ex)) return { text:t("No matching workout found.") };
  const sources = id ? visits.filter(s => matchesVariant(id,s,{byId,locationId:latest.locationId})) : visits;
  if (topic === "vision") {
    for (const s of sources) {
      for (const b of [...s.exercises].reverse()) {
        if (id && b.exerciseId !== id) continue;
        const set = [...b.sets].reverse().find(r => r.completed && r.vision && r.vision.detected === r.reps);
        const v = set?.vision;
        if (!v) continue;
        const diff = v.reps && changes(v.reps);
        const lines = [byId[b.exerciseId]?.name ?? b.exerciseId, t("Last Vision set · {n} reps · {range}° · {seconds} s/rep", {
          n:v.detected, range:v.range, seconds:(duration(v)/1000).toLocaleString(t.locale,{maximumFractionDigits:2}),
        })];
        if (diff && (diff.slower || diff.shorter)) lines.push(t("Last two vs first two"),
          ...[diff.slower ? t("{n}% longer",{n:diff.slower}) : "", diff.shorter ? t("{n}% less range",{n:diff.shorter}) : ""].filter(Boolean));
        return {vision:{name:lines[0],data:v},text:lines.join("\n"), sources:[s], exercise:b.exerciseId};
      }
    }
    return { text:t("No confirmed Vision sets here. Use Vision and complete the set first."), exercise:id };
  }
  if (!ex) {
    const volume = vol(sessionVolume(latest,byId));
    const rows = latest.exercises.map(b=>({id:b.exerciseId,name:byId[b.exerciseId]?.name ?? b.exerciseId,
      count:b.sets.filter(r=>r.completed).length})).filter(r=>r.count);
    return {workout:{volume,rows}, sources:[latest], text:[t("Last workout · {volume}",{volume}),
      ...rows.map(r=>r.name+" · "+t.n(r.count,"{n} set","{n} sets"))].join("\n")};
  }
  const blocks = (s: WorkoutSession) => s.exercises.filter(b => b.exerciseId === ex.id);
  const sets = (s: WorkoutSession) => blocks(s).flatMap(b=>b.sets).filter(r => r.completed && r.type !== "warmup");
  const label = (r: {weightKg:number|null; reps:number|null}) => setText(r,ex.logType,unit,{isBodyweight:ex.isBodyweight,reps:n=>t.n(n,"{n} rep","{n} reps")});
  const name = ex.loadMode === "per_hand" ? t("{weight} / hand",{weight:ex.name}) : ex.name;
  if (topic === "next") {
    const eligible = sources.filter(s=>sets(s).length);
    const last = eligible[0];
    if (!last) return {text:t("No completed working sets here."), exercise:id};
    if (blocks(last).length !== 1) return {text:t("Check the individual blocks in your workout for a target."), exercise:id};
    const target = suggestOverload(ex,eligible.filter(s=>blocks(s).length===1),{unit,now,variant:{byId,locationId:last.locationId},
      routineId:last.routineId, routineBlockId:blocks(last)[0].routineBlockId});
    if (!target) return {text:t("No Coach target yet. Review the last logged sets."),sources:[last],exercise:id};
    const evidence = sources.filter(s => target.history.some(h => h.startedAt === s.startedAt));
    const value = label(target), why = t(target.why,{n:target.reps});
    return {target:{name,value,why},text:[name,t("Suggested next set"),value,why].join("\n"),sources:evidence,exercise:id};
  }
  const recent = sources.filter(s=>sets(s).length).slice(0,topic === "latest" ? 1 : 2);
  if (!recent.length) return {text:t("No completed working sets here."), exercise:id};
  const volumes = recent.map(s => sets(s).reduce((sum,r)=>sum+setVolume(r,ex),0));
  const details = recent.map(s => sets(s).map(label).join(" · "));
  const totals = volumes.map(v => v ? vol(v) : "");
  const lines = recent.map((s,i) => [new Date(s.startedAt).toLocaleDateString(t.locale),details[i],totals[i]].filter(Boolean).join(" — "));
  let change: string | undefined;
  if (volumes.length === 2 && volumes.every(v=>v>0)) {
    const delta = volumes[0]-volumes[1];
    change = t("Working volume change · {delta}",{delta:(delta<0?"−":delta>0?"+":"")+vol(Math.abs(delta))});
    lines.unshift(change);
  }
  const note = topic === "compare" && recent.length < 2 ? t("Log one more comparable session to see a change.") : undefined;
  if (note) lines.push(note);
  return {text:[name,...lines].join("\n"),sources:recent,exercise:id,
    comparison:{title:name,volumes,delta:change,sets:details,totals,note}};
}
