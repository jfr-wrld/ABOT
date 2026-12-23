import { describe, expect, it } from "vitest";
import { monthlyRecap, steadyStrength, trainingInsights } from "./training-insights";
import { percentChange, periodTotals, rangeStart } from "./progress";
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
