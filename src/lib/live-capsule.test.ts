import { describe, expect, it, vi } from "vitest";
import { applyCapsuleAction, capsuleContent, nextTarget, shortName, type CapsuleInput } from "./live-capsule";
import type { Exercise, WorkoutSession, WorkoutSet } from "@/types/workout";
import { SEED_EXERCISES } from "@/data/exercises";

const byId: Record<string, Exercise> = Object.fromEntries(SEED_EXERCISES.map((e) => [e.id, e]));
let n = 0;
const set = (completed: boolean, weightKg: number | null = 60, reps: number | null = 5): WorkoutSet => ({ id: `set${n++}`, type: "normal", weightKg, reps, rpe: null, completed });
const start = new Date(2026, 10, 8, 14, 0).getTime();
const session: WorkoutSession = {
  id: "s",
  name: "Push A",
  startedAt: start,
  status: "active",
  exercises: [
    { id: "a", exerciseId: "bench-press-barbell", restSeconds: 90, sets: [set(true), set(true)] },
    { id: "b", exerciseId: "overhead-press-barbell", restSeconds: 120, sets: [set(true), set(false, 40, 8), set(false)] },
  ],
};
const input = (over: Partial<CapsuleInput> = {}): CapsuleInput => ({
  session,
  sessions: [],
  byId,
  rest: null,
  now: start + 60_000,
  unit: "kg",
  mode: "full",
  detail: "set",
  ring: true,
  ...over,
});

describe("nextTarget", () => {
  it("is the first unticked set, with its weight, reps and the rest after it", () => {
    expect(nextTarget(session, [], byId)).toMatchObject({ sessionExerciseId: "b", name: "Overhead Press (Barbell)", set: 2, of: 3, weightKg: 40, reps: 8, restSec: 120 });
  });

  it("follows a superset handoff to the next exercise instead of the next set in list order", () => {
    const superset: WorkoutSession = {
      ...session,
      exercises: [
        { id: "a1", exerciseId: "bench-press-barbell", restSeconds: 90, supersetId: "g", sets: [set(true), set(false)] },
        { id: "a2", exerciseId: "bent-over-row-barbell", restSeconds: 90, supersetId: "g", sets: [set(false), set(false)] },
      ],
    };
    expect(nextTarget(superset, [], byId)).toMatchObject({ sessionExerciseId: "a1", set: 2 });
    expect(nextTarget(superset, [], byId, undefined, { sessionExerciseId: "a2", setIndex: 0 })).toMatchObject({ sessionExerciseId: "a2", set: 1, name: "Bent Over Row (Barbell)" });
    // A stale handoff (that set already done) falls back to list order.
    const done = { ...superset, exercises: [superset.exercises[0]!, { ...superset.exercises[1]!, sets: [set(true), set(false)] }] };
    expect(nextTarget(done, [], byId, undefined, { sessionExerciseId: "a2", setIndex: 0 })).toMatchObject({ sessionExerciseId: "a1" });
  });

  it("borrows weight and reps from the same set last time when the set is blank", () => {
    const blank = { ...session, exercises: [{ ...session.exercises[1]!, sets: [set(true), set(false, null, null)] }] };
    const last: WorkoutSession = { ...session, id: "old", status: "completed", startedAt: start - 86_400_000, exercises: [{ ...session.exercises[1]!, sets: [set(true), set(true, 42.5, 6)] }] };
    expect(nextTarget(blank, [last], byId)).toMatchObject({ weightKg: 42.5, reps: 6 });
  });
});

describe("shortName", () => {
  it("drops the equipment in brackets, the photo shows it", () => {
    expect(shortName("Bench Press (Barbell)")).toBe("Bench Press");
    expect(shortName("Push-Up")).toBe("Push-Up");
    expect(shortName("(Barbell)")).toBe("(Barbell)");
  });
});

describe("capsuleContent", () => {
  it("counts the workout up from its start, with the next set's target and a Log set button", () => {
    expect(capsuleContent(input())).toMatchObject({
      title: "Overhead Press · 2/3",
      text: "40 kg × 8",
      photoKey: "overhead-press-barbell",
      progressSegments: [2, 3],
      progressDone: 3,
      pausedChip: "Paused",
      clockStart: start,
      canLog: true,
      logRestSec: 120,
      restOnly: false,
      ring: true,
    });
  });

  it("counts a running rest down under the next lift, then says rest is over", () => {
    const endsAt = start + 5 * 60_000;
    expect(capsuleContent(input({ rest: { endsAt }, now: start + 4 * 60_000 }))).toMatchObject({
      restEndsAt: endsAt,
      restTitle: "Rest · next Overhead Press · 2/3",
      restText: "40 kg × 8",
      overTitle: "Rest over · Overhead Press · 2/3",
    });
  });

  it("shows the volume instead when asked, in the lifter's unit", () => {
    const c = capsuleContent(input({ detail: "volume", unit: "lbs" }));
    expect(c.text).toMatch(/^Volume [\d,.]+k? lbs$/);
  });

  it("passes rest-only mode and Rest alert through, and drops a rest that already ended", () => {
    const c = capsuleContent(input({ mode: "rest", ring: false, rest: { endsAt: start }, now: start + 1 }));
    expect(c).toMatchObject({ restOnly: true, ring: false });
    expect(c.restEndsAt).toBeUndefined();
  });

  it("freezes the clock while paused, with no Log set button", () => {
    const paused = { ...session, pausedMs: 60_000, pausedAt: start + 10 * 60_000 };
    const c = capsuleContent(input({ session: paused, now: start + 20 * 60_000 }));
    expect(c.clockStart).toBe(start + 60_000);
    expect(c.pausedElapsed).toBe(9 * 60_000);
    expect(c.canLog).toBe(false);
  });
});

describe("applyCapsuleAction", () => {
  const actions = (over: Partial<Parameters<typeof applyCapsuleAction>[1]> = {}) => ({
    active: session,
    sessions: [],
    restTimer: { endsAt: start + 90_000 },
    pauseActive: vi.fn(),
    resumeActive: vi.fn(),
    skipRest: vi.fn(),
    adjustRest: vi.fn(),
    updateSet: vi.fn(),
    completeSet: vi.fn(),
    ...over,
  });

  it("adds 30 seconds only while resting", () => {
    const w = actions();
    applyCapsuleAction("add30", w, byId);
    expect(w.adjustRest).toHaveBeenCalledWith(30);
    const idle = actions({ restTimer: null });
    applyCapsuleAction("add30", idle, byId);
    expect(idle.adjustRest).not.toHaveBeenCalled();
  });

  it("logs the next set as it stands", () => {
    const w = actions();
    applyCapsuleAction("log", w, byId);
    const target = session.exercises[1]!.sets[1]!;
    expect(w.updateSet).not.toHaveBeenCalled();
    expect(w.completeSet).toHaveBeenCalledWith("b", target.id, true);
  });

  it("logs the superset handoff's set, not the next one in list order", () => {
    const superset: WorkoutSession = {
      ...session,
      exercises: [
        { id: "a1", exerciseId: "bench-press-barbell", restSeconds: 90, supersetId: "g", sets: [set(true), set(false)] },
        { id: "a2", exerciseId: "bent-over-row-barbell", restSeconds: 90, supersetId: "g", sets: [set(false)] },
      ],
    };
    const w = actions({ active: superset, handoff: { sessionExerciseId: "a2", setIndex: 0 } });
    applyCapsuleAction("log", w, byId);
    expect(w.completeSet).toHaveBeenCalledWith("a2", superset.exercises[1]!.sets[0]!.id, true);
  });

  it("does not log a set with no reps to log", () => {
    const blank = { ...session, exercises: [{ ...session.exercises[1]!, sets: [set(false, null, null)] }] };
    const w = actions({ active: blank });
    applyCapsuleAction("log", w, byId);
    expect(w.completeSet).not.toHaveBeenCalled();
  });
});

describe("Log set fills only blank fields", () => {
  const last: WorkoutSession = {
    id: "last",
    name: "Push A",
    startedAt: start - 3 * 86_400_000,
    finishedAt: start - 3 * 86_400_000 + 3_600_000,
    status: "completed",
    exercises: [{ id: "l", exerciseId: "bench-press-barbell", restSeconds: 90, sets: [set(true, 90, 8)] }],
  };
  const run = (typed: WorkoutSet) => {
    const active: WorkoutSession = { ...session, exercises: [{ id: "a", exerciseId: "bench-press-barbell", restSeconds: 90, sets: [typed] }] };
    const w = {
      active,
      sessions: [last],
      restTimer: null,
      pauseActive: vi.fn(),
      resumeActive: vi.fn(),
      skipRest: vi.fn(),
      adjustRest: vi.fn(),
      updateSet: vi.fn(),
      completeSet: vi.fn(),
    };
    applyCapsuleAction("log", w, byId);
    return w;
  };

  it("keeps a typed weight and takes only last time's reps", () => {
    const typed = set(false, 100, null);
    const w = run(typed);
    expect(w.updateSet).toHaveBeenCalledWith("a", typed.id, { reps: 8 });
    expect(w.completeSet).toHaveBeenCalledWith("a", typed.id, true);
  });

  it("fills a blank weight from last time when reps are planned", () => {
    const typed = set(false, null, 8);
    const w = run(typed);
    expect(w.updateSet).toHaveBeenCalledWith("a", typed.id, { weightKg: 90 });
  });
});

it("the capsule keeps the matching routine block after reorder", () => {
  const block = (id:string, st:WorkoutSet) => ({...session.exercises[0]!,id,routineBlockId:id,sets:[st]});
  const active = {...session,routineId:"r", exercises:[block("light",set(false,null,null)),block("heavy",set(false,null,null))]};
  const past = {...active,id:"old",startedAt:start-1,status:"completed" as const,
    exercises:[block("heavy",set(true,80,5)),block("light",set(true,55,12))]};
  expect(nextTarget(active,[past],byId)).toMatchObject({weightKg:55,reps:12});
});
