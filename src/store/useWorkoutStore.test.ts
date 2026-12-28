import { normalizeSession } from "@/data/normalize";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useWorkoutStore } from "./useWorkoutStore";
import { sessionDurationSec } from "@/lib/calc";
import type { WorkoutSession } from "@/types/workout";
import { useExerciseStore } from "./useExerciseStore";
import { loadExtendedLibrary } from "@/data/extended-library";
import { useSettingsStore } from "./useSettingsStore";
import { sessionVolume } from "@/lib/calc";

const initial = useWorkoutStore.getState();

function setup(exerciseId = "bench-press-barbell") {
  useWorkoutStore.setState({ ...initial, sessions: [], active: null, restTimer: null }, true);
  const s = useWorkoutStore.getState();
  s.startEmpty(90);
  s.addExercise(exerciseId, 90);
  const ex = useWorkoutStore.getState().active!.exercises[0]!;
  return { exId: ex.id, setIds: ex.sets.map((x) => x.id) };
}

beforeEach(() => {
  useWorkoutStore.setState({ ...initial, sessions: [], active: null, restTimer: null }, true);
});

it("assisted machine sets use negative assistance and snapshot the current load mode", async () => {
  const extended = await loadExtendedLibrary();
  useExerciseStore.setState({ extended });
  useSettingsStore.setState({ bodyweightKg:70 });
  const s = useWorkoutStore.getState();
  s.startEmpty(90);
  s.addExercise("atlas-assisted-pull-up", 90);
  const e = useWorkoutStore.getState().active!.exercises[0];
  expect(e.assisted).toBe(true);
  s.updateSet(e.id, e.sets[0].id, {weightKg:20,reps:10});
  s.completeSet(e.id,e.sets[0].id,true);
  const active = useWorkoutStore.getState().active!;
  expect(active.exercises[0].sets[0]).toMatchObject({weightKg:-20,bodyLoadKg:70,loadMode:"total"});
  expect(sessionVolume(active)).toBe(500);
});

it("changing assistance preserves completed weighted sets", () => {
  const {exId,setIds} = setup();
  const s = useWorkoutStore.getState();
  s.updateSet(exId,setIds[0],{weightKg:10,reps:8});
  s.completeSet(exId,setIds[0],true);
  s.updateSet(exId,setIds[1],{weightKg:20,reps:10});
  s.setAssisted(exId,true);
  expect(useWorkoutStore.getState().active!.exercises[0].sets.map(x=>x.weightKg)).toEqual([10,-20,null]);
});

it("added sets and bulk completion honor the selected assistance mode", async () => {
  await useExerciseStore.getState().loadSeed();
  useSettingsStore.setState({bodyweightKg:70});
  const s=useWorkoutStore.getState();
  s.startEmpty(90);
  s.addExercise("pull-up",90);
  const ex=useWorkoutStore.getState().active!.exercises[0];
  s.updateSet(ex.id,ex.sets[0].id,{weightKg:10,reps:10});
  s.completeSet(ex.id,ex.sets[0].id,true);
  s.setAssisted(ex.id,true);
  s.addSet(ex.id);
  const added=useWorkoutStore.getState().active!.exercises[0].sets.at(-1)!;
  expect(added).toMatchObject({ weightKg: null, reps: 10 });
  s.updateSet(ex.id, added.id, { weightKg: 10 });
  expect(useWorkoutStore.getState().active!.exercises[0].sets.at(-1)?.weightKg).toBe(-10);
  s.completeSet(ex.id,added.id,true);
  expect(sessionVolume(useWorkoutStore.getState().active!)).toBe(1400);
  s.updateSet(ex.id,ex.sets[1].id,{reps:10});
  s.updateSet(ex.id, ex.sets[2].id, { reps: 10 });
  s.completeAllRemaining({ "pull-up": [
    { ...ex.sets[0], weightKg: 10 }, { ...ex.sets[1], weightKg: 20 }, { ...ex.sets[2], weightKg: -20 },
  ] });
  const done = useWorkoutStore.getState().active!;
  expect(done.exercises[0].sets.map(set => set.weightKg)).toEqual([10, null, -20, -10]);
  expect(sessionVolume(done)).toBe(2600);
});

describe("completeAllRemaining", () => {
  it("marks only sets with reps and does not start the rest timer", () => {
    const { exId, setIds } = setup();
    const s = useWorkoutStore.getState();
    s.updateSet(exId, setIds[0]!, { weightKg: 60, reps: 8 });
    s.updateSet(exId, setIds[1]!, { weightKg: 60, reps: 8 });
    // third set left empty
    const n = useWorkoutStore.getState().completeAllRemaining();
    expect(n).toBe(2);
    const sets = useWorkoutStore.getState().active!.exercises[0]!.sets;
    expect(sets.map((x) => x.completed)).toEqual([true, true, false]);
    expect(sets[0]!.completedAt).toBeTypeOf("number");
    expect(useWorkoutStore.getState().restTimer).toBeNull();
  });

  it("fills a blank weight from last time's set at the same position, and keeps a typed one", () => {
    const { exId, setIds } = setup();
    const s = useWorkoutStore.getState();
    s.updateSet(exId, setIds[0]!, { reps: 8 }); // weight left blank: last time's 60 shows in grey
    s.updateSet(exId, setIds[1]!, { weightKg: 70, reps: 8 });
    s.updateSet(exId, setIds[2]!, { reps: 12 }); // last time was bodyweight-only at this position
    const last = [
      { id: "a", type: "normal", weightKg: 60, reps: 8, completed: true },
      { id: "b", type: "normal", weightKg: 65, reps: 8, completed: true },
      { id: "c", type: "normal", weightKg: null, reps: 12, completed: true },
    ] as never;
    useWorkoutStore.getState().completeAllRemaining({ "bench-press-barbell": last });
    const sets = useWorkoutStore.getState().active!.exercises[0]!.sets;
    expect(sets.map((x) => x.weightKg)).toEqual([60, 70, null]);
    expect(sets.every((x) => x.completed)).toBe(true);
  });

  it("returns 0 with no active workout", () => {
    expect(useWorkoutStore.getState().completeAllRemaining()).toBe(0);
  });
});

describe("setStartedAt", () => {
  it("rejects a time in the future", () => {
    setup();
    const r = useWorkoutStore.getState().setStartedAt(Date.now() + 60_000);
    expect(r.ok).toBe(false);
  });

  it("rejects a time after the first completed set", () => {
    const { exId, setIds } = setup();
    const s = useWorkoutStore.getState();
    s.updateSet(exId, setIds[0]!, { reps: 5 });
    s.completeSet(exId, setIds[0]!, true);
    const doneAt = Date.now() - 10 * 60_000;
    useWorkoutStore.getState().updateSet(exId, setIds[0]!, { completedAt: doneAt });
    const r = useWorkoutStore.getState().setStartedAt(doneAt + 60_000);
    expect(r).toEqual({ ok: false, reason: expect.stringContaining("first completed set") });
  });

  it("accepts an earlier time", () => {
    setup();
    const t = Date.now() - 30 * 60_000;
    expect(useWorkoutStore.getState().setStartedAt(t)).toEqual({ ok: true });
    expect(useWorkoutStore.getState().active!.startedAt).toBe(t);
  });
});

describe("completeSet", () => {
  it("changes state synchronously", () => {
    const { exId, setIds } = setup();
    useWorkoutStore.getState().updateSet(exId, setIds[0]!, { reps: 5 });
    useWorkoutStore.getState().completeSet(exId, setIds[0]!, true);
    expect(useWorkoutStore.getState().active!.exercises[0]!.sets[0]!.completed).toBe(true);
    expect(useWorkoutStore.getState().restTimer?.totalSec).toBe(90);
  });
});

import { useLocationStore } from "./useLocationStore";

describe("gym location", () => {
  it("a new workout starts at the default gym and can switch", () => {
    useLocationStore.setState({ locations: [] });
    const a = useLocationStore.getState().add("Gym A");
    const b = useLocationStore.getState().add("Gym B");
    useWorkoutStore.getState().startEmpty(90);
    expect(useWorkoutStore.getState().active!.locationId).toBe(a.id);
    useWorkoutStore.getState().setLocation(b.id);
    expect(useWorkoutStore.getState().active!.locationId).toBe(b.id);
    useWorkoutStore.getState().setLocation(undefined);
    expect(useWorkoutStore.getState().active!.locationId).toBeUndefined();
  });

  it("with no gyms the workout has no location", () => {
    useLocationStore.setState({ locations: [] });
    useWorkoutStore.getState().startEmpty(90);
    expect(useWorkoutStore.getState().active!.locationId).toBeUndefined();
  });
});

describe("pause and resume", () => {
  it("paused time is left out of the duration, and resuming carries on", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 10, 8, 9, 0, 0));
      setup();
      vi.setSystemTime(new Date(2026, 10, 8, 9, 10, 0)); // 10 min in
      useWorkoutStore.getState().pauseActive();
      const paused = useWorkoutStore.getState().active!;
      expect(paused.pausedAt).toBe(Date.now());
      vi.setSystemTime(new Date(2026, 10, 8, 9, 40, 0)); // 30 min break
      expect(sessionDurationSec(useWorkoutStore.getState().active!, Date.now())).toBe(600);
      useWorkoutStore.getState().resumeActive();
      vi.setSystemTime(new Date(2026, 10, 8, 9, 45, 0));
      expect(sessionDurationSec(useWorkoutStore.getState().active!, Date.now())).toBe(900);
      expect(useWorkoutStore.getState().active!.pausedAt).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("pausing clears the rest timer, ticking a set resumes, and finishing while paused counts the pause out", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 10, 8, 9, 0, 0));
      const { exId, setIds } = setup();
      const s = useWorkoutStore.getState();
      s.updateSet(exId, setIds[0]!, { weightKg: 60, reps: 8 });
      s.completeSet(exId, setIds[0]!, true);
      expect(useWorkoutStore.getState().restTimer).not.toBeNull();
      vi.setSystemTime(new Date(2026, 10, 8, 9, 5, 0));
      useWorkoutStore.getState().pauseActive();
      expect(useWorkoutStore.getState().restTimer).toBeNull();

      vi.setSystemTime(new Date(2026, 10, 8, 9, 20, 0));
      s.updateSet(exId, setIds[1]!, { weightKg: 60, reps: 8 });
      useWorkoutStore.getState().completeSet(exId, setIds[1]!, true);
      expect(useWorkoutStore.getState().active!.pausedAt).toBeUndefined();
      expect(useWorkoutStore.getState().active!.pausedMs).toBe(15 * 60_000);

      useWorkoutStore.getState().pauseActive();
      vi.setSystemTime(new Date(2026, 10, 8, 9, 50, 0));
      const done = useWorkoutStore.getState().finishActive()!;
      expect(done.pausedAt).toBeUndefined();
      expect(sessionDurationSec(done)).toBe(5 * 60);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("reorder and replace", () => {
  it("reorderExercises puts the exercises in the given order and ignores unknown ids", () => {
    setup();
    const s = useWorkoutStore.getState();
    s.addExercise("squat-barbell", 90);
    s.addExercise("deadlift-barbell", 90);
    const ids = useWorkoutStore.getState().active!.exercises.map((e) => e.id);
    useWorkoutStore.getState().reorderExercises([ids[2]!, ids[0]!, ids[1]!]);
    expect(useWorkoutStore.getState().active!.exercises.map((e) => e.exerciseId)).toEqual([
      "deadlift-barbell",
      "bench-press-barbell",
      "squat-barbell",
    ]);
    useWorkoutStore.getState().reorderExercises([ids[0]!, "nope"]);
    expect(useWorkoutStore.getState().active!.exercises).toHaveLength(3);
  });

  it("replaceExercise swaps the movement and keeps the sets as typed", () => {
    const { exId, setIds } = setup();
    useWorkoutStore.getState().updateSet(exId, setIds[0]!, { weightKg: 60, reps: 8 });
    useWorkoutStore.getState().replaceExercise(exId, "bench-press-dumbbell");
    const ex = useWorkoutStore.getState().active!.exercises[0]!;
    expect(ex.id).toBe(exId);
    expect(ex.exerciseId).toBe("bench-press-dumbbell");
    expect(ex.sets[0]).toMatchObject({ weightKg: 60, reps: 8 });
  });
});

describe("supersets", () => {
  function three() {
    setup();
    const s = useWorkoutStore.getState();
    s.addExercise("squat-barbell", 90);
    s.addExercise("deadlift-barbell", 120);
    return useWorkoutStore.getState().active!.exercises.map((e) => e.id) as [string, string, string];
  }

  it("defers a whole superset, skips bulk completion and restores the original order", () => {
    const [a, b, c] = three();
    const s = useWorkoutStore.getState();
    s.linkSuperset(a, b);
    const rows = () => useWorkoutStore.getState().active!.exercises;
    s.updateSet(a, rows()[0]!.sets[0]!.id, { reps: 7 });
    expect(s.deferExercise(b)).toBe(c);
    expect(rows().map(e => e.id)).toEqual([c, a, b]);
    expect(s.completeAllRemaining()).toBe(0);
    s.deferExercise(a, true);
    expect(rows().map(e => e.id)).toEqual([a, b, c]);
    expect(s.completeAllRemaining()).toBe(1);
  });

  it("splits completed sets unless the user explicitly corrects the movement", () => {
    const { exId, setIds } = setup();
    const s = useWorkoutStore.getState();
    s.updateSet(exId, setIds[0]!, { reps: 8, weightKg: 40 });
    s.completeSet(exId, setIds[0]!, true);
    s.addSet(exId);
    s.replaceExercise(exId, "bench-press-dumbbell");
    const rows = () => useWorkoutStore.getState().active!.exercises;
    expect(rows().map(e => e.exerciseId)).toEqual(["bench-press-barbell", "bench-press-dumbbell"]);
    expect(rows()[0]!.sets[0]).toMatchObject({ completed: true, weightKg: 40 });
    expect(rows()[1]!.sets[0]!.weightKg).toBeNull();
    s.replaceExercise(exId, "bench-press-dumbbell", true);
    expect(rows()[0]!.sets[0]!.loadMode).toBe("per_hand");
  });

  it("linking two exercises gives them one superset; a third joins the same one", () => {
    const [a, b, c] = three();
    useWorkoutStore.getState().linkSuperset(a, b);
    let ex = useWorkoutStore.getState().active!.exercises;
    expect(ex[0]!.supersetId).toBeTruthy();
    expect(ex[1]!.supersetId).toBe(ex[0]!.supersetId);
    useWorkoutStore.getState().linkSuperset(c, a);
    ex = useWorkoutStore.getState().active!.exercises;
    expect(ex[2]!.supersetId).toBe(ex[0]!.supersetId);
  });

  it("undo restores a pair and its timer without overwriting later edits", () => {
    const [a, b, c] = three();
    const s = useWorkoutStore.getState();
    const rows = () => useWorkoutStore.getState().active!.exercises;
    s.linkSuperset(a, b);
    const group = rows()[0].supersetId;
    const timer = { sessionExerciseId: b, endsAt: Date.now() + 20000, totalSec: 20 };
    useWorkoutStore.setState({ restTimer: timer });
    const undo = s.removeExercise(b)!;
    expect(useWorkoutStore.getState().restTimer).toBeNull();
    s.updateSet(a, rows()[0].sets[0].id, { reps: 11 });
    undo();
    undo();
    expect(rows().map(e => e.id)).toEqual([a, b, c]);
    expect(rows().slice(0, 2).map(e => e.supersetId)).toEqual([group, group]);
    expect(rows()[0].sets[0].reps).toBe(11);
    expect(useWorkoutStore.getState().restTimer).toEqual(timer);
    s.discardActive();
    s.startEmpty(90);
    undo();
    expect(rows()).toHaveLength(0);
  });

  it("removing one of two leaves no lonely superset behind", () => {
    const [a, b] = three();
    useWorkoutStore.getState().linkSuperset(a, b);
    useWorkoutStore.getState().unlinkSuperset(a);
    const ex = useWorkoutStore.getState().active!.exercises;
    expect(ex[0]!.supersetId).toBeUndefined();
    expect(ex[1]!.supersetId).toBeUndefined();
  });

  it("rest starts only after the last exercise of the superset", () => {
    const [a, b] = three();
    useWorkoutStore.getState().linkSuperset(a, b);
    const ex = useWorkoutStore.getState().active!.exercises;
    const s = useWorkoutStore.getState();
    s.updateSet(a, ex[0]!.sets[0]!.id, { weightKg: 60, reps: 8 });
    s.completeSet(a, ex[0]!.sets[0]!.id, true);
    expect(useWorkoutStore.getState().restTimer).toBeNull();
    s.updateSet(b, ex[1]!.sets[0]!.id, { weightKg: 100, reps: 5 });
    useWorkoutStore.getState().completeSet(b, ex[1]!.sets[0]!.id, true);
    expect(useWorkoutStore.getState().restTimer).toMatchObject({ sessionExerciseId: b, totalSec: 90 });
  });

  it("a giant set hands off A1 to A2 to A3 with no rest, then rests", () => {
    const [a, b, c] = three();
    useWorkoutStore.getState().linkSuperset(a, b);
    useWorkoutStore.getState().linkSuperset(b, c);
    const ex = () => useWorkoutStore.getState().active!.exercises;
    const tick = (i: number, k = 0) => useWorkoutStore.getState().completeSet(ex()[i]!.id, ex()[i]!.sets[k]!.id, true);

    tick(0);
    expect(useWorkoutStore.getState()).toMatchObject({ restTimer: null, handoff: { sessionExerciseId: b, setIndex: 0 } });
    tick(1);
    expect(useWorkoutStore.getState()).toMatchObject({ restTimer: null, handoff: { sessionExerciseId: c, setIndex: 0 } });
    tick(2);
    expect(useWorkoutStore.getState().handoff).toBeNull();
    expect(useWorkoutStore.getState().restTimer).toMatchObject({ sessionExerciseId: c });
    // Round two points at set 2 of A2.
    tick(0, 1);
    expect(useWorkoutStore.getState().handoff).toEqual({ sessionExerciseId: b, setIndex: 1 });
  });

  it("an extra set on A1 with nothing left on A2 rests straight away", () => {
    const [a, b] = three();
    useWorkoutStore.getState().linkSuperset(a, b);
    const ex = () => useWorkoutStore.getState().active!.exercises;
    for (const st of ex()[1]!.sets) useWorkoutStore.getState().completeSet(b, st.id, true);
    useWorkoutStore.getState().completeSet(a, ex()[0]!.sets[0]!.id, true);
    expect(useWorkoutStore.getState().handoff).toBeNull();
    expect(useWorkoutStore.getState().restTimer).toMatchObject({ sessionExerciseId: a });
  });

  it("removing the exercise waiting next clears the handoff", () => {
    const [a, b] = three();
    useWorkoutStore.getState().linkSuperset(a, b);
    useWorkoutStore.getState().completeSet(a, useWorkoutStore.getState().active!.exercises[0]!.sets[0]!.id, true);
    expect(useWorkoutStore.getState().handoff?.sessionExerciseId).toBe(b);
    useWorkoutStore.getState().removeExercise(b);
    expect(useWorkoutStore.getState().handoff).toBeNull();
  });
});

describe("starting from a routine", () => {
  it.each([true,false])("preserves one source link through a split and reload (update %s)", update => {
    const store = useWorkoutStore.getState();
    const target = {id:"s",type:"normal" as const,targetWeightKg:60,targetReps:8};
    store.startFromRoutine({id:"r",name:"Bench",createdAt:1,updatedAt:1,
      exercises:[{id:"heavy",exerciseId:"bench-press-barbell",restSeconds:90,sets:[target,{...target,id:"s2"}]}]});
    const block = useWorkoutStore.getState().active!.exercises[0]!;
    store.completeSet(block.id,block.sets[0]!.id,true);
    store.swapExercise(block.id,"bench-press-dumbbell",25,false,update);
    const saved = normalizeSession(JSON.parse(JSON.stringify(useWorkoutStore.getState().active)))!;
    expect(saved.exercises.map(row=>row.routineBlockId)).toEqual(update ? [null,"heavy"] : ["heavy",null]);
  });
  it("prefills routine loads and reps by work set across blocks and keeps unmatched targets", () => {
    const { exId, setIds } = setup();
    const store = useWorkoutStore.getState();
    [12, 9, 7].forEach((reps, i) => {
      store.updateSet(exId, setIds[i]!, { reps, weightKg: 60 + i * 5 });
      store.completeSet(exId, setIds[i]!, true);
    });
    store.finishActive();
    const target = { id: "s", type: "normal" as const, targetWeightKg: 40, targetReps: 10 };
    const block = { id: "a", exerciseId: "bench-press-barbell", restSeconds: 60 };
    store.startFromRoutine({
      id: "r", name: "Upper", createdAt: 1, updatedAt: 1,
      exercises: [
        { ...block, sets: [{ ...target, type: "warmup", targetReps: 5 }, target, target] },
        { ...block, id: "b", sets: [target, target] },
        { ...block, id: "c", exerciseId: "squat-barbell", sets: [target] },
      ],
    });
    const blocks = useWorkoutStore.getState().active!.exercises;
    expect(blocks.map(ex => ex.sets.map(st => st.reps))).toEqual([[5, 12, 9], [7, 10], [10]]);
    expect(blocks.map(ex => ex.sets.map(st => st.weightKg))).toEqual([[40, 60, 65], [70, 40], [40]]);
    expect(target.targetWeightKg).toBe(40);
    expect(target.targetReps).toBe(10);
  });

  it("keeps the routine's supersets", () => {
    useWorkoutStore.setState({ ...initial, sessions: [], active: null, restTimer: null }, true);
    const set = { id: "s", type: "normal" as const, targetWeightKg: null, targetReps: 10 };
    useWorkoutStore.getState().startFromRoutine({
      id: "r",
      name: "Arms",
      createdAt: 1,
      updatedAt: 1,
      exercises: [
        { id: "a", exerciseId: "bicep-curl-barbell", restSeconds: 60, sets: [set], supersetId: "x" },
        { id: "b", exerciseId: "triceps-pushdown-cable", restSeconds: 60, sets: [set], supersetId: "x" },
      ],
    });
    const ex = useWorkoutStore.getState().active!.exercises;
    expect(ex[0]!.supersetId).toBeTruthy();
    expect(ex[1]!.supersetId).toBe(ex[0]!.supersetId);
  });
});

describe("swapExercise", () => {
  it("clears the old variation and carries notes only on request", () => {
    const { exId } = setup();
    const store = useWorkoutStore.getState();
    store.setExerciseNotes(exId, "Wide grip");
    store.setExerciseVariation(exId, "wide");
    store.swapExercise(exId, "bench-press-dumbbell", 20);
    const changed = useWorkoutStore.getState().active!.exercises[0];
    expect(changed.variation).toBeUndefined();
    expect(changed.notes).toBeUndefined();
    store.setExerciseNotes(exId, "Pause");
    store.replaceExercise(exId, "bench-press-barbell", false, true);
    expect(useWorkoutStore.getState().active!.exercises[0].notes).toBe("Pause");
  });

  it.each([true,false])("preserves the completed block on split with carry=%s", carry => {
    const {exId,setIds} = setup();
    const store = useWorkoutStore.getState();
    store.setExerciseNotes(exId,"Pause");
    store.setExerciseVariation(exId,"wide");
    store.updateSet(exId,setIds[0],{weightKg:40,reps:8});
    store.completeSet(exId,setIds[0],true);
    store.replaceExercise(exId,"bench-press-dumbbell",false,carry);
    const [original,next] = useWorkoutStore.getState().active!.exercises;
    expect(original).toMatchObject({notes:"Pause",variation:"wide"});
    expect(next.notes).toBe(carry ? "Pause" : undefined);
    expect(next.variation).toBeUndefined();
  });
  const start = () => {
    useWorkoutStore.setState({ ...initial, sessions: [], active: null, restTimer: null }, true);
    useWorkoutStore.getState().startEmpty(90);
    useWorkoutStore.getState().addExercise("bench-press-barbell", 90);
    return useWorkoutStore.getState().active!.exercises[0]!;
  };

  it("with nothing ticked, swaps the movement and sets the converted weight on every set", () => {
    const ex = start();
    useWorkoutStore.getState().updateSet(ex.id, ex.sets[0]!.id, { reps: 8 });
    useWorkoutStore.getState().swapExercise(ex.id, "bench-press-dumbbell", 32.5);
    const after = useWorkoutStore.getState().active!.exercises;
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: ex.id, exerciseId: "bench-press-dumbbell" });
    expect(after[0]!.sets.map((s) => s.weightKg)).toEqual([32.5, 32.5, 32.5]);
    expect(after[0]!.sets[0]!.reps).toBe(8);
  });

  it("keeps ticked sets on the old exercise and moves the rest to a new card after it", () => {
    const ex = start();
    const s = useWorkoutStore.getState();
    s.updateSet(ex.id, ex.sets[0]!.id, { weightKg: 80, reps: 8 });
    s.completeSet(ex.id, ex.sets[0]!.id, true);
    useWorkoutStore.getState().swapExercise(ex.id, "chest-press-machine", 87.5);
    const after = useWorkoutStore.getState().active!.exercises;
    expect(after.map((e) => e.exerciseId)).toEqual(["bench-press-barbell", "chest-press-machine"]);
    expect(after[0]!.sets).toHaveLength(1);
    expect(after[0]!.sets[0]).toMatchObject({ completed: true, weightKg: 80 });
    expect(after[1]!.sets.map((s) => [s.completed, s.weightKg])).toEqual([
      [false, 87.5],
      [false, 87.5],
    ]);
  });
});

describe("setSessionLocation", () => {
  it("tags a finished workout with a gym, swaps it, and clears it", () => {
    setup();
    const done = useWorkoutStore.getState().finishActive()!;
    const other = useWorkoutStore.getState().sessions;
    useWorkoutStore.getState().setSessionLocation(done.id, "gym-a");
    expect(useWorkoutStore.getState().sessions[0]!.locationId).toBe("gym-a");
    useWorkoutStore.getState().setSessionLocation(done.id, "gym-b");
    expect(useWorkoutStore.getState().sessions[0]!.locationId).toBe("gym-b");
    useWorkoutStore.getState().setSessionLocation(done.id, undefined);
    expect("locationId" in useWorkoutStore.getState().sessions[0]!).toBe(false);
    expect(other).not.toBe(useWorkoutStore.getState().sessions);
  });

  it("leaves the list untouched when nothing changes", () => {
    setup();
    const done = useWorkoutStore.getState().finishActive()!;
    useWorkoutStore.getState().setSessionLocation(done.id, "gym-a");
    const before = useWorkoutStore.getState().sessions[0];
    useWorkoutStore.getState().setSessionLocation(done.id, "gym-a");
    expect(useWorkoutStore.getState().sessions[0]).toBe(before);
  });
});

describe("restoreSet", () => {
  it("puts a removed set back in its place, once", () => {
    const { exId, setIds } = setup();
    const s = useWorkoutStore.getState();
    s.updateSet(exId, setIds[1]!, { weightKg: 70, reps: 5 });
    const removed = useWorkoutStore.getState().active!.exercises[0]!.sets[1]!;
    s.removeSet(exId, removed.id);
    expect(useWorkoutStore.getState().active!.exercises[0]!.sets.map((x) => x.id)).toEqual([setIds[0], setIds[2]]);
    s.restoreSet(exId, removed, 1);
    s.restoreSet(exId, removed, 1);
    const sets = useWorkoutStore.getState().active!.exercises[0]!.sets;
    expect(sets.map((x) => x.id)).toEqual(setIds);
    expect(sets[1]!.weightKg).toBe(70);
  });
});

describe("saveSession", () => {
  const base: WorkoutSession = {
    id: "w1",
    name: "Push",
    startedAt: 1_000_000,
    finishedAt: 1_000_000 + 3_600_000,
    status: "completed" as const,
    exercises: [
      {
        id: "e1",
        exerciseId: "bench-press-barbell",
        restSeconds: 90,
        sets: [
          { id: "s1", type: "normal" as const, weightKg: 600, reps: 8, rpe: null, completed: true, completedAt: 1_000_500 },
          { id: "s2", type: "normal" as const, weightKg: 60, reps: null, rpe: null, completed: false },
        ],
      },
    ],
  };

  it("continues without counting the gap, keeps pauses through edits and replaces history once", () => {
    const store = useWorkoutStore.getState();
    const saved = { ...base, pausedMs: 60_000, goalsAtFinish: { old: 45 } };
    vi.useFakeTimers();
    try {
      vi.setSystemTime(base.finishedAt! + 7200000);
      useWorkoutStore.setState({ sessions: [saved] });
      expect(store.continueSession("missing")).toBe(false);
      expect(store.continueSession(base.id)).toBe(true);
      expect(store.continueSession(base.id)).toBe(false);
      expect(store.saveSession(saved)).toBe(false);
      expect(sessionDurationSec(useWorkoutStore.getState().active!)).toBe(3540);
      store.renameActive("Discard me");
      store.discardActive();
      expect(useWorkoutStore.getState().sessions).toEqual([saved]);
      expect(store.continueSession(base.id)).toBe(true);
      vi.advanceTimersByTime(90000);
      const done = store.finishActive()!;
      expect(done.id).toBe(base.id);
      expect(done.goalsAtFinish).toEqual({ old: 45 });
      expect(sessionDurationSec(done)).toBe(3630);
      expect(store.saveSession({ ...done, name: "Corrected" })).toBe(true);
      const { sessions } = useWorkoutStore.getState();
      expect(sessions).toHaveLength(1);
      expect(sessionDurationSec(sessions[0]!)).toBe(3630);
    } finally {
      vi.useRealTimers();
    }
  });

  it("replaces the workout with the same id, drops sets without a measure, ticks new sets", () => {
    useWorkoutStore.setState({ sessions: [structuredClone(base)] });
    const draft = structuredClone(base);
    draft.exercises[0]!.sets[0]!.weightKg = 60; // the typo fixed
    draft.exercises[0]!.sets.push({ id: "s3", type: "normal", weightKg: 60, reps: 6, rpe: null, completed: false });
    expect(useWorkoutStore.getState().saveSession(draft)).toBe(true);
    const [saved] = useWorkoutStore.getState().sessions;
    expect(useWorkoutStore.getState().sessions).toHaveLength(1);
    expect(saved!.exercises[0]!.sets.map((s) => [s.id, s.weightKg, s.completed])).toEqual([
      ["s1", 60, true],
      ["s3", 60, true],
    ]);
    expect(saved!.exercises[0]!.sets[1]!.completedAt).toBe(base.finishedAt);
  });

  it("adds a workout logged afterwards, and refuses one with no sets", () => {
    const later = { ...structuredClone(base), id: "w2" };
    expect(useWorkoutStore.getState().saveSession(later)).toBe(true);
    expect(useWorkoutStore.getState().sessions.map((s) => s.id)).toContain("w2");
    expect(useWorkoutStore.getState().saveSession({ ...later, id: "w3", exercises: [] })).toBe(false);
    expect(useWorkoutStore.getState().sessions.map((s) => s.id)).not.toContain("w3");
  });
});

it("adds 30 seconds only for hard work sets with adaptive rest enabled", () => {
  const { exId, setIds } = setup();
  const s = useWorkoutStore.getState();
  const rest = () => useWorkoutStore.getState().restTimer?.totalSec;
  s.updateSet(exId, setIds[0], { reps: 5, rpe: 9 });
  s.completeSet(exId, setIds[0], true);
  expect(rest()).toBe(90);
  s.setAdaptiveRest(exId, true);
  s.updateSet(exId, setIds[1], { reps: 5, rpe: 9 });
  s.completeSet(exId, setIds[1], true);
  expect(rest()).toBe(120);
  s.updateSet(exId, setIds[2], { reps: 5, rpe: 8 });
  s.completeSet(exId, setIds[2], true);
  expect(rest()).toBe(90);
  s.setExerciseRest(exId, 0);
  s.completeSet(exId, setIds[1], true);
  expect(rest()).toBeUndefined();
});

it("Coach preserves warm-ups and completed sets and limits extra sets across restore", () => {
  const { exId, setIds } = setup();
  const s = useWorkoutStore.getState();
  s.updateSet(exId, setIds[0], { type: "warmup", weightKg: 20, reps: 6 });
  s.updateSet(exId, setIds[1], { weightKg: 60, reps: 5 });
  s.completeSet(exId, setIds[1], true);
  s.applyCoach(exId, 65, 6, "extra");
  useWorkoutStore.setState({ active: normalizeSession(useWorkoutStore.getState().active) });
  s.applyCoach(exId, 65, 6, "extra");
  expect(useWorkoutStore.getState().active!.exercises[0].sets.map(x => [x.weightKg, x.reps]))
    .toEqual([[20, 6], [60, 5], [65, 6], [65, 6]]);
});

it("Coach cannot trim twice or extend a time budget", () => {
  const { exId } = setup();
  const s = useWorkoutStore.getState();
  useWorkoutStore.setState({ active: { ...s.active!, timeBudgetMin: 15 } });
  s.applyCoach(exId, 65, 6, "extra");
  expect(useWorkoutStore.getState().active!.exercises[0].sets).toHaveLength(3);
  s.applyCoach(exId, 65, 6, "trim");
  s.applyCoach(exId, 65, 6, "trim");
  expect(useWorkoutStore.getState().active!.exercises[0].sets).toHaveLength(2);
});

it("captures only relevant targets at finish, including a deliberate empty snapshot",()=>{
  const old = useSettingsStore.getState().exerciseGoals;
  const key='["bench-press-barbell","Estimated 1RM",null]';
  try {
    for(const target of [70,0]){
      const {exId,setIds}=setup();
      const store=useWorkoutStore.getState();
      const expected: Record<string, number> = target ? {[key]:target} : {};
      useSettingsStore.setState({exerciseGoals:{...expected,'["plank","Duration",null]':45}});
      store.updateSet(exId,setIds[0],{weightKg:60,reps:5});
      store.completeSet(exId,setIds[0],true);
      const done=store.finishActive()!;
      useSettingsStore.setState({exerciseGoals:{[key]:100}});
      expect(done.goalsAtFinish).toEqual(expected);
      expect(normalizeSession(JSON.parse(JSON.stringify(done)))?.goalsAtFinish).toEqual(expected);
      expect(store.saveSession({...done,name:"Edited"})).toBe(true);
      expect(useWorkoutStore.getState().sessions[0].goalsAtFinish).toEqual(expected);
    }
  } finally {useSettingsStore.setState({exerciseGoals:old});}
});

it("keeps history inside each repeated routine block through reorder, add set and bulk finish", () => {
  const store = useWorkoutStore.getState();
  const exerciseId = "bench-press-barbell";
  const plan = (id:string) => ({id,exerciseId,restSeconds:90,sets:[
    {id:"s"+id,type:"normal" as const,targetWeightKg:null,targetReps:9},
  ]});
  const routine = {id:"press",name:"Press",createdAt:1,updatedAt:1,exercises:[plan("heavy"),plan("light")]};
  store.startFromRoutine(routine);
  const [heavy,light] = useWorkoutStore.getState().active!.exercises;
  store.updateSet(heavy.id,heavy.sets[0].id,{weightKg:80,reps:5});
  store.updateSet(light.id,light.sets[0].id,{weightKg:55,reps:12});
  store.completeAllRemaining();
  store.moveExercise(light.id,-1);
  store.finishActive();
  store.startFromRoutine(routine);
  const blocks = useWorkoutStore.getState().active!.exercises;
  expect(blocks.map(b=>b.sets[0].reps)).toEqual([5,12]);
  store.addSet(blocks[0].id);
  expect(useWorkoutStore.getState().active!.exercises[0].sets[1].weightKg).toBeNull();
  store.completeAllRemaining();
  const result = useWorkoutStore.getState().active!.exercises;
  expect(result.map(b=>b.sets.map(s=>s.weightKg))).toEqual([[80,null],[55]]);
});

it("keeps Vision measurements only while the applied reps match the observed set", () => {
  const { exId, setIds } = setup("bicep-curl-dumbbell");
  const s = useWorkoutStore.getState();
  const vision = { detected: 8, range: 77, spread: 4, outMs: 900, backMs: 700 };
  const sets = () => useWorkoutStore.getState().active!.exercises[0].sets;
  for (const id of setIds.slice(0, 2)) s.updateSet(exId, id, { reps: 8, weightKg: 10, vision });
  s.completeSet(exId, setIds[0], true);
  s.applyCoach(exId, 12, 8);
  expect(sets()[1].vision).toEqual(vision);
  s.applyCoach(exId, 12, 10, "extra");
  expect(sets().map(st => st.vision)).toEqual([vision, undefined, undefined, undefined]);
  s.updateSet(exId, setIds[1], { reps: 8 });
  expect(sets()[1].vision).toBeUndefined();
});
