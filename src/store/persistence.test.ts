import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryRepository, type Repository } from "@/data/repo";
import { attachPersistence, hydrateStores } from "./persistence";
import { useWorkoutStore } from "./useWorkoutStore";
import { useRoutineStore } from "./useRoutineStore";
import { useExerciseStore } from "./useExerciseStore";
import { useSettingsStore } from "./useSettingsStore";
import { useLocationStore } from "./useLocationStore";
import { useHydration } from "./hydration";
import { useBodyStore } from "./useBodyStore";
import type { WorkoutSession } from "@/types/workout";
import type { StoredSettings } from "@/data/repo/types";

const initial = {
  workout: useWorkoutStore.getState(),
  routines: useRoutineStore.getState(),
  exercises: useExerciseStore.getState(),
  settings: useSettingsStore.getState(),
  locations: useLocationStore.getState(),
  hydration: useHydration.getState(),
  body: useBodyStore.getState(),
};

let detach: (() => void) | null = null;

beforeEach(() => {
  useWorkoutStore.setState(initial.workout, true);
  useRoutineStore.setState(initial.routines, true);
  useExerciseStore.setState(initial.exercises, true);
  useSettingsStore.setState(initial.settings, true);
  useLocationStore.setState(initial.locations, true);
  useHydration.setState(initial.hydration, true);
  useBodyStore.setState(initial.body, true);
});
afterEach(() => {
  detach?.();
  detach = null;
});

const finished = (id: string): WorkoutSession => ({
  id,
  name: id,
  startedAt: 1,
  finishedAt: 2,
  status: "completed",
  exercises: [],
});

async function attach(repo: Repository) {
  const p = attachPersistence(repo);
  detach = p.detach;
  return p;
}

function startWithExercise() {
  useWorkoutStore.getState().startEmpty(90);
  useWorkoutStore.getState().addExercise("bench-press-barbell", 90);
  const ex = useWorkoutStore.getState().active!.exercises[0]!;
  return { exId: ex.id, setId: ex.sets[0]!.id };
}

describe("hydrateStores", () => {
  it("loads every store from the repository", async () => {
    const repo = createMemoryRepository();
    await repo.sessions.put(finished("s1"));
    await repo.routines.put({ id: "r1", name: "Push", exercises: [], createdAt: 1, updatedAt: 1 });
    await repo.locations.put({ id: "g", name: "Gym", barWeightKg: 20, plateInventoryKg: [20], isDefault: true });
    // A settings row saved before the profile fields existed.
    await repo.kv.set("settings", {
      weightUnit: "lbs",
      defaultRestSeconds: 120,
      restTimerAlert: false,
      firstDayOfWeek: 0,
      activeLocationId: "g",
      showRpe: false,
    } as unknown as StoredSettings);
    await repo.kv.set("activeWorkout", { ...finished("live"), status: "active", finishedAt: undefined });
    useSettingsStore.setState({ profileName: "Left over", bodyweightKg: 90 });
    await hydrateStores(repo);
    expect(useSettingsStore.getState().profileName).toBe("");
    expect(useSettingsStore.getState().bodyweightKg).toBeNull();
    expect(useWorkoutStore.getState().sessions.map((s) => s.id)).toEqual(["s1"]);
    expect(useWorkoutStore.getState().active?.id).toBe("live");
    expect(useRoutineStore.getState().routines[0]!.name).toBe("Push");
    expect(useLocationStore.getState().locations[0]!.name).toBe("Gym");
    expect(useSettingsStore.getState().weightUnit).toBe("lbs");
    expect(useSettingsStore.getState().showRpe).toBe(false);
  });
});

describe("attachPersistence", () => {
  it("ticking a set is synchronous and lands in the repository after flush", async () => {
    const repo = createMemoryRepository();
    const p = await attach(repo);
    const { exId, setId } = startWithExercise();
    useWorkoutStore.getState().updateSet(exId, setId, { weightKg: 60, reps: 8 });
    useWorkoutStore.getState().completeSet(exId, setId, true);
    expect(useWorkoutStore.getState().active!.exercises[0]!.sets[0]!.completed).toBe(true);
    await p.flush();
    const stored = await repo.kv.get("activeWorkout");
    expect(stored?.exercises[0]!.sets[0]).toMatchObject({ weightKg: 60, reps: 8, completed: true });
    expect((await repo.kv.get("restTimer"))?.totalSec).toBe(90);
  });

  it("queues the latest draft immediately, even without a blur or lifecycle event", async () => {
    const repo = createMemoryRepository();
    const p = await attach(repo);
    const { exId, setId } = startWithExercise();
    await p.flush();
    const write = vi.spyOn(repo.kv, "set");
    for (const weightKg of [6, 62, 62.5]) useWorkoutStore.getState().updateSet(exId, setId, { weightKg });
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(write).toHaveBeenCalledTimes(1);
    expect((await repo.kv.get("activeWorkout"))?.exercises[0].sets[0].weightKg).toBe(62.5);
  });

  it("a swap is saved at once", async () => {
    const repo = createMemoryRepository();
    const p = await attach(repo);
    const { exId } = startWithExercise();
    await p.flush();
    useWorkoutStore.getState().swapExercise(exId, "bench-press-dumbbell", 30);
    // No flush: the write is queued now, not 750 ms later.
    await new Promise((r) => setTimeout(r, 20));
    expect((await repo.kv.get("activeWorkout"))?.exercises[0]!.exerciseId).toBe("bench-press-dumbbell");
    await p.flush();
  });

  it("rapid updates leave the repository equal to the final state", async () => {
    const repo = createMemoryRepository();
    const p = await attach(repo);
    const { exId, setId } = startWithExercise();
    for (let i = 1; i <= 20; i++) useWorkoutStore.getState().updateSet(exId, setId, { reps: i });
    await p.flush();
    expect(await repo.kv.get("activeWorkout")).toEqual(useWorkoutStore.getState().active);
    expect((await repo.kv.get("activeWorkout"))!.exercises[0]!.sets[0]!.reps).toBe(20);
  });

  it("finishing writes the session and clears the active workout", async () => {
    const repo = createMemoryRepository();
    const p = await attach(repo);
    const { exId, setId } = startWithExercise();
    useWorkoutStore.getState().updateSet(exId, setId, { weightKg: 60, reps: 8 });
    useWorkoutStore.getState().completeSet(exId, setId, true);
    const done = useWorkoutStore.getState().finishActive()!;
    await p.flush();
    expect((await repo.sessions.all()).map((s) => s.id)).toEqual([done.id]);
    expect(await repo.kv.get("activeWorkout")).toBeNull();
    useWorkoutStore.getState().deleteSession(done.id);
    await p.flush();
    expect(await repo.sessions.all()).toEqual([]);
  });

  it("persists routines, custom exercises, locations and settings", async () => {
    const repo = createMemoryRepository();
    const p = await attach(repo);
    const r = useRoutineStore.getState().create("Legs");
    const e = useExerciseStore.getState().addCustom({
      name: "Pendlay Row",
      primaryMuscles: ["back"],
      secondaryMuscles: [],
      equipment: "barbell",
    });
    const g = useLocationStore.getState().add("Gym A");
    useSettingsStore.getState().update({ weightUnit: "lbs" });
    await p.flush();
    expect((await repo.routines.all()).map((x) => x.id)).toEqual([r.id]);
    expect((await repo.exercises.all()).map((x) => x.id)).toEqual([e.id]);
    expect((await repo.locations.all()).map((x) => x.id)).toEqual([g.id]);
    expect((await repo.kv.get("settings"))?.weightUnit).toBe("lbs");
    useRoutineStore.getState().remove(r.id);
    await p.flush();
    expect(await repo.routines.all()).toEqual([]);
  });

  it("a failing repository reports the error and the stores keep working", async () => {
    const repo = createMemoryRepository();
    repo.kv.set = async () => {
      throw new Error("QuotaExceededError");
    };
    const p = await attach(repo);
    const { exId, setId } = startWithExercise();
    useWorkoutStore.getState().updateSet(exId, setId, { reps: 5 });
    await p.flush();
    expect(useHydration.getState().writeError).toEqual({ kind: "full", detail: "QuotaExceededError" });
    expect(useWorkoutStore.getState().active!.exercises[0]!.sets[0]!.reps).toBe(5);
  });
});

describe("useLocationStore", () => {
  it("adds, renames, sets a single default and removes", () => {
    const s = useLocationStore.getState();
    const a = s.add("Gym A");
    const b = useLocationStore.getState().add("Gym B");
    expect(useLocationStore.getState().locations.find((l) => l.id === a.id)!.isDefault).toBe(true);
    useLocationStore.getState().setDefault(b.id);
    const locs = useLocationStore.getState().locations;
    expect(locs.filter((l) => l.isDefault).map((l) => l.id)).toEqual([b.id]);
    useLocationStore.getState().update(a.id, { name: "Home gym", barWeightKg: 15 });
    expect(useLocationStore.getState().locations.find((l) => l.id === a.id)).toMatchObject({ name: "Home gym", barWeightKg: 15 });
    useLocationStore.getState().remove(b.id);
    expect(useLocationStore.getState().locations.map((l) => l.id)).toEqual([a.id]);
    expect(useLocationStore.getState().locations[0]!.isDefault).toBe(true);
  });
});

describe("hydrateStores while persistence is attached", () => {
  it("does not write the loaded data back to the repository", async () => {
    const repo = createMemoryRepository();
    await repo.sessions.put(finished("s1"));
    await repo.routines.put({ id: "r1", name: "Push", exercises: [], createdAt: 1, updatedAt: 1 });
    const p = await attach(repo);
    let writes = 0;
    for (const t of [repo.sessions, repo.routines, repo.exercises, repo.locations]) {
      const put = t.put.bind(t);
      t.put = async (x: never) => {
        writes++;
        return put(x);
      };
    }
    const kvSet = repo.kv.set.bind(repo.kv);
    repo.kv.set = async (k, v) => {
      writes++;
      return kvSet(k, v);
    };
    await hydrateStores(repo);
    await p.flush();
    expect(useWorkoutStore.getState().sessions).toHaveLength(1);
    expect(writes).toBe(0);
  });
});

/* ---------- Final review fixes ---------- */

import { bootstrapStores, snapshotFromStores } from "./persistence";
import { createMemoryRepository as mem } from "@/data/repo";

function failNext<T extends object>(obj: T, method: keyof T, times = 1) {
  const orig = (obj[method] as (...a: unknown[]) => Promise<unknown>).bind(obj);
  let left = times;
  (obj as Record<keyof T, unknown>)[method] = async (...args: unknown[]) => {
    if (left > 0) {
      left--;
      throw new Error("Connection to Indexed Database server lost");
    }
    return orig(...args);
  };
}

describe("write failures (final review #1)", () => {
  it("a failed finish keeps the workout recoverable as active, then lands on retry", async () => {
    const repo = mem();
    const p = await attach(repo);
    const { exId, setId } = startWithExercise();
    useWorkoutStore.getState().updateSet(exId, setId, { weightKg: 60, reps: 8 });
    useWorkoutStore.getState().completeSet(exId, setId, true);
    await p.flush();
    failNext(repo, "commitFinishedWorkout");
    useWorkoutStore.getState().updateSet(exId, setId, { reps: 11 });
    const done = useWorkoutStore.getState().finishActive()!;
    await p.flush();
    // Storage never ends up with the workout in neither place.
    const stored = await repo.snapshot();
    expect(stored.activeWorkout?.exercises[0].sets[0].reps).toBe(11);
    expect(stored.sessions.length + (stored.activeWorkout ? 1 : 0)).toBeGreaterThan(0);
    expect(useHydration.getState().writeError?.kind).toBe("failed");
    expect(useHydration.getState().writeError?.detail).toMatch(/Connection to Indexed Database server lost/);
    await p.retryFailed();
    const after = await repo.snapshot();
    expect(after.sessions.map((s) => s.id)).toEqual([done.id]);
    expect(after.activeWorkout).toBeNull();
    expect(useHydration.getState().writeError).toBeNull();
  });

  it("a failed row write is retried with the latest value, never a stale one", async () => {
    const repo = mem();
    const p = await attach(repo);
    failNext(repo.routines, "put");
    const r = useRoutineStore.getState().create("Push");
    await p.flush();
    expect(await repo.routines.all()).toEqual([]);
    useRoutineStore.getState().update(r.id, { name: "Push B" });
    await p.flush();
    expect((await repo.routines.all())[0]!.name).toBe("Push B");
    await p.retryFailed();
    expect((await repo.routines.all())[0]!.name).toBe("Push B");
  });

  it("a failed delete is retried as a delete", async () => {
    const repo = mem();
    const p = await attach(repo);
    const r = useRoutineStore.getState().create("Legs");
    await p.flush();
    failNext(repo.routines, "remove");
    useRoutineStore.getState().remove(r.id);
    await p.flush();
    expect(await repo.routines.all()).toHaveLength(1);
    await p.retryFailed();
    expect(await repo.routines.all()).toEqual([]);
  });

  it("snapshotFromStores includes data that failed to save", async () => {
    const repo = mem();
    const p = await attach(repo);
    failNext(repo, "commitFinishedWorkout", 5);
    const { exId, setId } = startWithExercise();
    useWorkoutStore.getState().updateSet(exId, setId, { reps: 5 });
    useWorkoutStore.getState().completeSet(exId, setId, true);
    const done = useWorkoutStore.getState().finishActive()!;
    await p.flush();
    expect(snapshotFromStores().sessions.map((s) => s.id)).toEqual([done.id]);
  });
});

describe("bootstrapStores (final review #3)", () => {
  it("does not attach persistence when the saved data cannot be read", async () => {
    const repo = mem();
    await repo.kv.set("activeWorkout", { ...finished("in-progress"), status: "active", finishedAt: undefined });
    repo.snapshot = async () => {
      throw new Error("read failed");
    };
    const r = await bootstrapStores({ repo, durable: true, error: null }, { getItem: () => null });
    expect(r.persistence).toBeNull();
    expect(useHydration.getState().error).toEqual({ kind: "unreadable", detail: "read failed" });
    expect(useHydration.getState().hydrated).toBe(true);
    // Logging in memory must not overwrite the unread workout.
    useWorkoutStore.getState().startEmpty(90);
    await new Promise((res) => setTimeout(res, 0));
    expect((await repo.kv.get("activeWorkout"))?.id).toBe("in-progress");
  });

  it("attaches persistence after a successful load", async () => {
    const repo = mem();
    const r = await bootstrapStores({ repo, durable: true, error: null }, { getItem: () => null });
    expect(r.persistence).not.toBeNull();
    detach = r.persistence!.detach;
    expect(useHydration.getState().error).toBeNull();
  });
});

describe("the old downloaded catalog (audit 2026-11-16)", () => {
  it("keeps the rows history names as the lifter's own, then empties the table", async () => {
    const repo = mem();
    const base = { equipment: "barbell", category: "compound", primaryMuscles: ["quads"], secondaryMuscles: [], logType: "weight_reps", isCatalog: true } as const;
    await repo.catalog.replaceAll([
      { ...base, id: "fedb-Zercher_Squats", name: "Zercher Squats" } as never,
      { ...base, id: "fedb-Unused", name: "Never logged" } as never,
    ]);
    const s = { ...finished("old"), exercises: [{ id: "e1", exerciseId: "fedb-Zercher_Squats", restSeconds: 90, sets: [] }] };
    await repo.sessions.put(s);
    const r = await bootstrapStores({ repo, durable: true, error: null }, { getItem: () => null });
    detach = r.persistence!.detach;
    await vi.waitFor(async () => expect(await repo.catalog.all()).toEqual([]));
    expect(useExerciseStore.getState().custom.map((e) => e.id)).toEqual(["fedb-Zercher_Squats"]);
    expect((await repo.snapshot()).exercises.map((e) => e.name)).toEqual(["Zercher Squats"]);
  });
});

describe("import through the queue (final review #4)", () => {
  it("runExclusive waits for queued writes before running", async () => {
    const repo = mem();
    const p = await attach(repo);
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    const origSet = repo.kv.set.bind(repo.kv);
    repo.kv.set = async (k, v) => {
      await gate;
      return origSet(k, v);
    };
    useSettingsStore.getState().update({ weightUnit: "lbs" });
    const order: string[] = [];
    const done = p.runExclusive(async () => {
      order.push(`import sees ${(await repo.kv.get("settings"))?.weightUnit}`);
    });
    release();
    await done;
    expect(order).toEqual(["import sees lbs"]);
  });

  it("hydrating a repository without settings resets settings to defaults", async () => {
    useSettingsStore.getState().update({ weightUnit: "lbs", showRpe: true });
    await hydrateStores(mem());
    expect(useSettingsStore.getState().weightUnit).toBe("kg");
    expect(useSettingsStore.getState().showRpe).toBe(false);
  });
});

describe("custom exercise videos", () => {
  it("are saved, reloaded and exported", async () => {
    const repo = mem();
    const p = await attach(repo);
    useExerciseStore.getState().setCustomVideo("bench-press-barbell", "https://youtu.be/dQw4w9WgXcQ");
    await p.flush();
    expect(await repo.kv.get("exerciseMedia")).toEqual({ "bench-press-barbell": { customVideoUrl: "https://youtu.be/dQw4w9WgXcQ" } });
    expect(snapshotFromStores().exerciseMedia).toEqual({ "bench-press-barbell": { customVideoUrl: "https://youtu.be/dQw4w9WgXcQ" } });
    // Simulate a reload: memory is gone, persistence is not watching while it is cleared.
    p.detach();
    useExerciseStore.setState({ mediaOverrides: {} });
    await hydrateStores(repo);
    expect(useExerciseStore.getState().mediaOverrides["bench-press-barbell"]?.customVideoUrl).toBe("https://youtu.be/dQw4w9WgXcQ");
    const p2 = await attach(repo);
    useExerciseStore.getState().setCustomVideo("bench-press-barbell", null);
    await p2.flush();
    expect(await repo.kv.get("exerciseMedia")).toEqual({});
  });
});

describe("bodyweight log", () => {
  it("a weigh-in is saved, sets the current bodyweight, and hydrates back", async () => {
    const repo = createMemoryRepository();
    const p = await attach(repo);
    const day = new Date(2026, 10, 8, 9).getTime();
    useBodyStore.getState().logWeight(80, day - 86_400_000);
    useBodyStore.getState().logWeight(79.5, day);
    expect(useSettingsStore.getState().bodyweightKg).toBe(79.5);
    await p.flush();
    expect((await repo.kv.get("bodyweightLog"))?.map((e) => e.weightKg)).toEqual([80, 79.5]);

    useBodyStore.getState().remove("2026-11-08");
    expect(useSettingsStore.getState().bodyweightKg).toBe(80);
    await p.flush();
    p.detach();
    detach = null;

    useBodyStore.setState({ entries: [] });
    await hydrateStores(repo);
    expect(useBodyStore.getState().entries.map((e) => e.id)).toEqual(["2026-11-07"]);
  });
});
