import { sessionGoals } from "./exercise-goals";
import { describe, expect, it } from "vitest";
import { comparisonSets, monthlyRecap, steadyStrength, trainingInsights } from "./training-insights";
import { weeklyReview, consistency, previousCutoff, percentChange, periodTotals, rangeStart } from "./progress";
import type { WorkoutSession, WorkoutSet } from "@/types/workout";
import { SEED_EXERCISES_BY_ID as byId } from "@/data/exercises";

const set = (id: string, weightKg: number | null, reps: number, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id,
  type: "normal",
  weightKg,
  reps,
  rpe: null,
  completed: true,
  ...extra,
});

const session = (id: string, startedAt: number, exercises: [string, WorkoutSet[]][], status: WorkoutSession["status"] = "completed"): WorkoutSession => ({
  id,
  name: id,
  startedAt,
  finishedAt: startedAt + 60 * 60_000,
  status,
  exercises: exercises.map(([exerciseId, sets], i) => ({ id: `${id}-${i}`, exerciseId, restSeconds: 90, sets })),
});

const DAY = 86_400_000;
// Wednesday 4 Nov 2026, weeks start Monday.
const now = new Date(2026, 10, 4, 12).getTime();

describe("rangeStart", () => {
  it("covers whole weeks ending with the current one", () => {
    expect(new Date(rangeStart(1, now, 1))).toEqual(new Date(2026, 10, 2));
    expect(new Date(rangeStart(4, now, 1))).toEqual(new Date(2026, 9, 12));
  });
});

describe("periodTotals", () => {
  it("adds finished workouts inside the range only", () => {
    const sessions = [
      session("in", now - DAY, [["bench-press-barbell", [set("a", 100, 5), set("b", 100, 5, { completed: false })]]]),
      session("out", now - 40 * DAY, [["bench-press-barbell", [set("c", 100, 5)]]]),
      session("live", now, [["bench-press-barbell", [set("d", 100, 5)]]], "active"),
    ];
    expect(periodTotals(sessions, now - 7 * DAY, now + DAY, byId)).toEqual({
      workouts: 1,
      volumeKg: 500,
      durationSec: 3600,
      sets: 1,
    });
  });
});

describe("percentChange", () => {
  it("is a whole percent, or null with nothing to compare", () => {
    expect(percentChange(120, 100)).toBe(20);
    expect(percentChange(90, 100)).toBe(-10);
    expect(percentChange(50, 0)).toBeNull();
  });
});

describe("training insights", () => {
  const lift = "bench-press-barbell";
  const log = (day: number, kg: number) => session(String(day), now - day * DAY, [[lift, [set(String(day), kg, 5)]]]);
  it("compares to earlier records and ignores unfinished and future work", () => {
    const logs = [log(50, 70), log(20, 65), log(2, 75), log(-1, 100), { ...log(1, 99), status: "active" as const }];
    const result = trainingInsights(logs, byId, now - 28 * DAY, now, 1);
    expect(result.records.map(r => r.sessionId)).toEqual(["2","2","2"]);
    expect(result.trends[0][1].points).toHaveLength(2);
    expect(result.muscles.find(([m]) => m === "chest")?.[1].size).toBe(2);
    expect(monthlyRecap(logs, byId, now, now)).toMatchObject({ days: 1, workouts: 1, volumeKg: 375 });
  });
  it("requires repeated comparable training days and drops the signal after a break", () => {
    const logs = [log(21,70),log(14,70),log(7,70),log(0,70),log(0,65)];
    const series = trainingInsights(logs,byId,now - 28*DAY,now,1).trends[0][1];
    expect(series.points).toHaveLength(4);
    expect(steadyStrength(series.points, now)).toBe(true);
    expect(steadyStrength(series.points.slice(1), now)).toBe(false);
    expect(steadyStrength(series.points, now + 28*DAY)).toBe(false);
  });
  it("keeps machine gyms separate and excludes deloads from strength trends", () => {
    const gymLift = "lat-pulldown-cable";
    const logs = [0,1,2].map(i => ({ ...session(String(i), now - i*DAY, [[gymLift,[set(String(i),50,6)]]]),
      locationId: i ? "a" : "b", adaptedRoutine: i === 2 }));
    expect(byId[gymLift].isMachineDependent).toBe(true);
    expect(trainingInsights(logs, byId, 0, now, 1).trends).toHaveLength(0);
  });
});

it("aligns the previous cutoff and counts distinct working days only", () => {
  expect(previousCutoff(now, 8)).toBe(new Date(2026,8,9,12).getTime()+1);
  const work = (at: number, warm = false) => session(String(at), at, [["bench-press-barbell",
    [set("a", 60, 8, { type: warm ? "warmup" : "normal" })]]]);
  const result = consistency([work(now), work(now-100), work(now+1), work(now-DAY,true), work(now-7*DAY)],0,now+1,1);
  expect([result.days,result.weeks.size]).toEqual([2,2]);
});

it("compares fixed-load reps across the 1RM boundary and separates assistance and cardio", () => {
  const logs = [1,0].map(i => session(String(i), now-i*DAY, [
    ["bench-press-barbell",[set("a",60,13-i), set("b",70+i,16)]],
    ["pull-up",[set("c",-10,7-i),set("d",-20-i,10)]],
    ["plank",[set("e",null,0,{durationSec:40-i})]],
    ["run",[set("f",null,0,{distanceM:500-i,durationSec:60})]],
  ]));
  const base = byId["bench-press-barbell"];
  const result = trainingInsights(logs, {...byId, "pull-up": {...base,id:"pull-up",isBodyweight:true},
    plank:{...base,id:"plank",logType:"duration"}, run:{...base,id:"run",logType:"distance_duration"}},0,now,1);
  expect(result.trends.map(([,s]) => [s.metric,s.load,...s.points.map(p => p.score)])).toEqual([
    ["Reps",60,12,13],["Reps",-10,6,7],["Duration",undefined,39,40],["Distance",undefined,499,500],
  ]);
});

it("keeps separate visits within a day and respects repeated blocks and historical load modes", () => {
  const id = "bench-press-barbell";
  const early = session("early",now-3600000,[
    [id,[set("w",20,8,{type:"warmup"}),set("a",80,8)]],
    [id,[set("b",70,8,{type:"dropset"}),set("c",90,8,{completed:false}),set("d",100,5,{loadMode:"per_hand"})]],
  ]);
  const late = session("late",now,[[id,[set("e",60,8)]]]);
  const result = trainingInsights([late,early],byId,0,now,1).trends[0][1];
  expect(result.points.map(p=>p.sessionId)).toEqual(["early"]);
  expect(result.sessions.map(p=>p.sessionId)).toEqual(["early","late"]);
  expect(comparisonSets(early,byId[id]).map(s=>s.id)).toEqual(["a","b"]);
});

it("uses local week boundaries, excludes the current week and counts today only once",()=>{
  const sunday = new Date(2026,10,8,12).getTime();
  const log = (days:number) => session(String(days),sunday-days*DAY,[["bench-press-barbell",[set("s",40,8)]]]);
  const logs = [log(0),log(0),log(1),log(7),log(8),log(-1)];
  expect(weeklyReview(logs,sunday,1,3,4)).toMatchObject({remaining:0,trained:2,met:0,reachable:false});
  expect(weeklyReview(logs,sunday,1,2,4)).toMatchObject({remaining:0,trained:2,met:1,reachable:true});
  expect(weeklyReview(logs,sunday,0,7,4)).toMatchObject({remaining:6,trained:1,reachable:true});
  expect(weeklyReview([],sunday,1,1,4)).toMatchObject({remaining:1,trained:0,reachable:true});
});

it("counts only comparable goal results in one finished workout",()=>{
  const log = {...session("visit",now,[
    ["lat-pulldown-cable",[set("a",60,5),set("b",60,6)]],
    ["pull-up",[set("c",-10,8),set("d",-20,9),set("w",0,10,{type:"warmup"}),set("e",0,12,{completed:false})]],
    ["plank",[set("f",null,0,{durationSec:45})]],
    ["run",[set("g",null,0,{distanceM:2000,durationSec:600})]],
  ]),locationId:"gym1"};
  const goals = {'["lat-pulldown-cable@gym1","Estimated 1RM",null]':70,
    '["lat-pulldown-cable@gym2","Estimated 1RM",null]':70,
    '["pull-up","Reps",-10]':8,'["pull-up","Reps",-20]':10,'["pull-up","Reps",0]':1,
    '["plank","Duration",null]':45,'["run","Distance",null]':1500};
  const defs={...byId,run:{...byId["bench-press-barbell"],id:"run",logType:"distance_duration" as const}};
  expect(sessionGoals(log,defs,goals,now).map(g=>g.score)).toEqual([72,8,45,2000]);
  expect(sessionGoals({...log,adaptedRoutine:true},defs,goals,now)).toEqual([]);
  expect(sessionGoals({...log,status:"active"},defs,goals,now)).toEqual([]);
  expect(sessionGoals(log,defs,goals,now-1)).toEqual([]);
});
