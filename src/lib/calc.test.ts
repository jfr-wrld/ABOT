import { describe, expect, it } from "vitest";
import {
  buildPRTable,
  detectSessionPRs,
  estimate1RM,
  muscleSplit,
  historyForBlock,
  previousSets,
  previousExerciseHistory,
  sessionVolume,
  setLoadKg,
} from "./calc";
import type { WorkoutSession, WorkoutSet } from "@/types/workout";
import { SEED_EXERCISES_BY_ID } from "@/data/exercises";

const set = (p: Partial<WorkoutSet> & { id: string }): WorkoutSet => ({
  type: "normal",
  weightKg: 100,
  reps: 5,
  rpe: null,
  completed: true,
  ...p,
});

const session = (
  id: string,
  startedAt: number,
  sets: WorkoutSet[],
  exerciseId = "bench-press-barbell",
): WorkoutSession => ({
  id,
  name: id,
  startedAt,
  finishedAt: startedAt + 3600_000,
  status: "completed",
  exercises: [{ id: `${id}-ex`, exerciseId, sets, restSeconds: 90 }],
});

describe("estimate1RM (Epley)", () => {
  it("returns the weight itself for a single", () => {
    expect(estimate1RM(100, 1)).toBe(100);
  });
  it("scales with reps", () => {
    expect(estimate1RM(100, 5)).toBeCloseTo(116.67, 2);
    expect(estimate1RM(60, 10)).toBeCloseTo(80, 5);
  });
  it("is zero for invalid input", () => {
    expect(estimate1RM(0, 5)).toBe(0);
    expect(estimate1RM(100, 0)).toBe(0);
  });
});

describe("sessionVolume", () => {
  it("sums weight × reps for completed working sets only", () => {
    const s = session("s1", 1, [
      set({ id: "a", weightKg: 100, reps: 5 }), // 500
      set({ id: "b", weightKg: 40, reps: 10, type: "warmup" }), // excluded
      set({ id: "c", weightKg: 100, reps: 5, completed: false }), // excluded
      set({ id: "d", weightKg: 80, reps: 8, type: "dropset" }), // 640
    ]);
    expect(sessionVolume(s)).toBe(1140);
  });
});

describe("PR detection", () => {
  const day = 86_400_000;
  const past = session("old", day, [set({ id: "o1", weightKg: 100, reps: 5 })]);

  it("builds all three PR kinds from history", () => {
    const table = buildPRTable([past]);
    const prs = table["bench-press-barbell"]!;
    expect(prs.heaviest_weight?.value).toBe(100);
    expect(prs.best_set_volume?.value).toBe(500);
    expect(prs.best_1rm?.value).toBeCloseTo(116.67, 2);
  });

  it("flags only sets that beat prior history", () => {
    const today = session("new", day * 2, [
      set({ id: "n1", weightKg: 102.5, reps: 3 }), // heaviest weight PR (1RM 112.75 < 116.67)
      set({ id: "n2", weightKg: 90, reps: 8 }), // volume 720 PR, 1RM 114 no
      set({ id: "n3", weightKg: 100, reps: 5 }), // ties everything — no PR
    ]);
    const prs = detectSessionPRs(today, [past, today]);
    const kinds = prs.map((p) => `${p.kind}:${p.setId}`).sort();
    expect(kinds).toEqual(["best_set_volume:n2", "heaviest_weight:n1"]);
  });

  it("awards the badge to the single best set per kind within a session", () => {
    const today = session("new", day * 2, [
      set({ id: "n1", weightKg: 105, reps: 1 }),
      set({ id: "n2", weightKg: 110, reps: 1 }),
    ]);
    const prs = detectSessionPRs(today, [past, today]);
    const heavy = prs.filter((p) => p.kind === "heaviest_weight");
    expect(heavy).toHaveLength(1);
    expect(heavy[0]!.setId).toBe("n2");
  });

  it("treats a brand-new exercise as all PRs", () => {
    const today = session("new", day * 2, [set({ id: "n1", weightKg: 50, reps: 10 })], "squat-barbell");
    const prs = detectSessionPRs(today, [past, today]);
    expect(prs).toHaveLength(3);
  });
});

describe("previousSets", () => {
  it("selects the latest eligible routine visit from unordered history without changing it", () => {
    const visit = (id: string, at: number, routineId = "r", completed = true) =>
      ({ ...session(id, at, [set({ id, completed })]), routineId });
    const visits = [visit("other", 8, "s"), visit("older", 2), visit("empty", 7, "r", false),
      visit("best", 4), visit("tie", 4), visit("active", 9), visit("future", 11)];
    const lookup = (routineId: string) => previousExerciseHistory("bench-press-barbell", visits, "active",
      { startedAt: 10, routineId })?.sets[0]?.id;
    expect(lookup("r")).toBe("best");
    expect(lookup("new")).toBe("other");
    expect(visits[0]?.id).toBe("other");
  });

  it("keeps empty note slots and ignores unfinished blocks", () => {
    const a = session("a", 1, [set({id:"first"})]);
    a.exercises.push(
      {...a.exercises[0]!, id:"skip", notes:"Plan", sets:[set({id:"unchecked", completed:false})]},
      {...a.exercises[0]!, id:"second", notes:"  Pause  ", sets:[set({id:"last"})]},
    );
    const history = previousExerciseHistory("bench-press-barbell", [a]);
    expect(history?.notes).toEqual([undefined,"Pause"]);
    expect(history?.sets.map(s=>s.id)).toEqual(["first","last"]);
  });
  it("keeps completed sets from repeated blocks in order", () => {
    const a = session("a", 1, [set({ id: "w", type: "warmup" })]);
    a.exercises.push({ ...a.exercises[0]!, id: "second", sets: [set({ id: "work" }), set({ id: "skip", completed: false })] });
    const history = previousSets("bench-press-barbell", [a]);
    expect(history?.map(st => st.id)).toEqual(["w", "work"]);
    expect(historyForBlock(a.exercises, a.exercises[1]!, history)?.map(st => st.id)).toEqual(["work"]);
  });
  it("returns completed sets from the most recent session containing the exercise", () => {
    const a = session("a", 1, [set({ id: "a1", weightKg: 80, reps: 8 })]);
    const b = session("b", 2, [set({ id: "b1", weightKg: 85, reps: 6 })]);
    const active = session("c", 3, [set({ id: "c1", completed: false })]);
    const prev = previousSets("bench-press-barbell", [a, b, active], "c");
    expect(prev?.map((s) => s.weightKg)).toEqual([85]);
  });
});

describe("muscleSplit", () => {
  it("credits primary muscles fully and secondaries by half", () => {
    const s = session("s", 1, [set({ id: "1" }), set({ id: "2" })]);
    const split = muscleSplit([s], SEED_EXERCISES_BY_ID);
    expect(split.chest).toBe(2);
    expect(split.triceps).toBe(1);
    expect(split.shoulders).toBe(1);
  });
});

import { variantKey, volumeFactor, setVolume, exerciseHistory } from "./calc";
import type { Exercise } from "@/types/workout";

const ex = (id: string, sets: WorkoutSet[], locationId?: string, startedAt = 1): WorkoutSession => ({
  ...session(`${id}-${startedAt}-${locationId ?? "none"}`, startedAt, sets, id),
  locationId,
});

describe("load mode volume", () => {
  it("doubles per-hand and unilateral volume (both sides moved the load)", () => {
    expect(volumeFactor("per_hand")).toBe(2);
    expect(volumeFactor("unilateral")).toBe(2);
    expect(volumeFactor("total")).toBe(1);
    const s = set({ id: "x", weightKg: 30, reps: 10 });
    expect(setVolume(s, "per_hand")).toBe(600);
    expect(setVolume(s, "unilateral")).toBe(600);
    expect(setVolume(s)).toBe(300);
  });
  it("sessionVolume uses the exercise's load mode when given the lookup", () => {
    const s = ex("bench-press-dumbbell", [set({ id: "d", weightKg: 30, reps: 10 })]);
    expect(sessionVolume(s)).toBe(300);
    expect(sessionVolume(s, SEED_EXERCISES_BY_ID)).toBe(600);
  });
});

describe("variantKey", () => {
  const pulldown = SEED_EXERCISES_BY_ID["lat-pulldown-cable"]!;
  const bench = SEED_EXERCISES_BY_ID["bench-press-barbell"]!;
  it("splits machine exercises by location", () => {
    expect(variantKey(pulldown.id, pulldown, "A")).toBe("lat-pulldown-cable@A");
    expect(variantKey(pulldown.id, pulldown, undefined)).toBe("lat-pulldown-cable");
  });
  it("shares free-weight exercises across locations", () => {
    expect(variantKey(bench.id, bench, "A")).toBe("bench-press-barbell");
  });
  it("falls back to the id for an unknown exercise", () => {
    expect(variantKey("gone", undefined as unknown as Exercise, "A")).toBe("gone");
  });
});

describe("per-location records", () => {
  const day = 86_400_000;
  it("keeps machine records apart per gym", () => {
    const a = ex("lat-pulldown-cable", [set({ id: "a1", weightKg: 60, reps: 10 })], "A", day);
    const b = ex("lat-pulldown-cable", [set({ id: "b1", weightKg: 50, reps: 10 })], "B", 2 * day);
    const prs = detectSessionPRs(b, [a, b], SEED_EXERCISES_BY_ID);
    expect(prs.find((p) => p.kind === "heaviest_weight")?.weightKg).toBe(50);
    const table = buildPRTable([a, b], SEED_EXERCISES_BY_ID);
    expect(table["lat-pulldown-cable@A"]?.heaviest_weight?.value).toBe(60);
    expect(table["lat-pulldown-cable@B"]?.heaviest_weight?.value).toBe(50);
  });
  it("shares barbell records across gyms", () => {
    const a = ex("bench-press-barbell", [set({ id: "a1", weightKg: 100, reps: 5 })], "A", day);
    const b = ex("bench-press-barbell", [set({ id: "b1", weightKg: 90, reps: 5 })], "B", 2 * day);
    expect(detectSessionPRs(b, [a, b], SEED_EXERCISES_BY_ID)).toHaveLength(0);
  });
  it("previousSets for a machine at gym B ignores gym A", () => {
    const a = ex("lat-pulldown-cable", [set({ id: "a1", weightKg: 60, reps: 10 })], "A", day);
    const opts = { byId: SEED_EXERCISES_BY_ID, locationId: "B" };
    expect(previousSets("lat-pulldown-cable", [a], undefined, opts)).toBeNull();
    expect(previousSets("lat-pulldown-cable", [a], undefined, { ...opts, locationId: "A" })?.[0]?.weightKg).toBe(60);
  });
  it("exerciseHistory can be filtered to one gym", () => {
    const a = ex("lat-pulldown-cable", [set({ id: "a1", weightKg: 60, reps: 10 })], "A", day);
    const b = ex("lat-pulldown-cable", [set({ id: "b1", weightKg: 50, reps: 10 })], "B", 2 * day);
    expect(exerciseHistory("lat-pulldown-cable", [a, b])).toHaveLength(2);
    expect(exerciseHistory("lat-pulldown-cable", [a, b], { byId: SEED_EXERCISES_BY_ID, locationId: "B" })).toHaveLength(1);
  });
});

describe("bodyweight sets", () => {
  it("count as working sets for the muscle split even without added weight", () => {
    const s = session("bw", 1, [set({ id: "p1", weightKg: null, reps: 8 }), set({ id: "p2", weightKg: 0, reps: 6 })], "pull-up");
    expect(muscleSplit([s], SEED_EXERCISES_BY_ID).lats).toBe(2);
    expect(sessionVolume(s)).toBe(0);
  });
  it("added weight counts toward volume", () => {
    const s = session("bw", 1, [set({ id: "p1", weightKg: 10, reps: 8 })], "pull-up");
    expect(sessionVolume(s)).toBe(80);
  });
  it("sets without reps are not working sets", () => {
    const s = session("bw", 1, [set({ id: "p1", weightKg: null, reps: null })], "pull-up");
    expect(muscleSplit([s], SEED_EXERCISES_BY_ID).lats).toBeUndefined();
  });
  it("with body weight on record, the body counts toward volume, plus added load or minus assistance", () => {
    const s = session(
      "bw",
      1,
      [
        set({ id: "p1", weightKg: null, reps: 10, bodyLoadKg: 70 }),
        set({ id: "p2", weightKg: 10, reps: 8, bodyLoadKg: 70 }),
        set({ id: "p3", weightKg: -20, reps: 10, bodyLoadKg: 70 }),
      ],
      "pull-up",
    );
    expect(sessionVolume(s)).toBe(700 + 640 + 500);
    expect(setLoadKg(s.exercises[0].sets[2])).toBe(50);
  });
  it("assistance never takes the load below zero", () => {
    expect(setLoadKg(set({ id: "p", weightKg: -90, reps: 5, bodyLoadKg: 70 }))).toBe(0);
  });
  it("records use the full load", () => {
    const s = session("bw", 1, [set({ id: "p1", weightKg: 10, reps: 5, bodyLoadKg: 70 })], "pull-up");
    const table = buildPRTable([s]);
    expect(table["pull-up"]?.heaviest_weight?.value).toBe(80);
  });
});

describe("multiple primary muscles (Task 18)", () => {
  it("credits every primary muscle a full set", () => {
    const byId = {
      ...SEED_EXERCISES_BY_ID,
      combo: { ...SEED_EXERCISES_BY_ID["deadlift-barbell"]!, id: "combo", primaryMuscles: ["back", "glutes"], secondaryMuscles: ["hamstrings"] },
    } as typeof SEED_EXERCISES_BY_ID;
    const s = session("m", 1, [set({ id: "1" })], "combo");
    const split = muscleSplit([s], byId);
    expect(split.back).toBe(1);
    expect(split.glutes).toBe(1);
    expect(split.hamstrings).toBe(0.5);
  });
});

describe("per-hand PR and history volume (owner decision 2026-11-08)", () => {
  const db = (sets: WorkoutSet[], startedAt = 1) => ex("bench-press-dumbbell", sets, undefined, startedAt);
  it("best set volume counts both dumbbells", () => {
    const s = db([set({ id: "d1", weightKg: 20, reps: 10 })]);
    const pr = detectSessionPRs(s, [s], SEED_EXERCISES_BY_ID).find((p) => p.kind === "best_set_volume")!;
    expect(pr.value).toBe(400);
    expect(pr.weightKg).toBe(20); // the number typed, per hand
    expect(buildPRTable([s], SEED_EXERCISES_BY_ID)["bench-press-dumbbell"]!.best_set_volume!.value).toBe(400);
  });
  it("heaviest weight and e1RM stay per hand", () => {
    const s = db([set({ id: "d1", weightKg: 20, reps: 10 })]);
    const t = buildPRTable([s], SEED_EXERCISES_BY_ID)["bench-press-dumbbell"]!;
    expect(t.heaviest_weight!.value).toBe(20);
    expect(t.best_1rm!.value).toBeCloseTo(26.67, 2);
  });
  it("exercise history volume matches session volume", () => {
    const s = db([set({ id: "d1", weightKg: 20, reps: 10 }), set({ id: "d2", weightKg: 20, reps: 8 })]);
    const h = exerciseHistory("bench-press-dumbbell", [s], { byId: SEED_EXERCISES_BY_ID });
    expect(h[0]!.volumeKg).toBe(sessionVolume(s, SEED_EXERCISES_BY_ID));
    expect(h[0]!.volumeKg).toBe(720);
  });
});

describe("all-gyms view still applies the load factor", () => {
  const day = 86_400_000;
  it("buildPRTable with allGyms merges gyms but counts both dumbbells", () => {
    const a = ex("lat-pulldown-cable", [set({ id: "a1", weightKg: 60, reps: 10 })], "A", day);
    const b = ex("lat-pulldown-cable", [set({ id: "b1", weightKg: 50, reps: 10 })], "B", 2 * day);
    const d = ex("bench-press-dumbbell", [set({ id: "d1", weightKg: 20, reps: 10 })], "A", day);
    const t = buildPRTable([a, b, d], SEED_EXERCISES_BY_ID, { allGyms: true });
    expect(t["lat-pulldown-cable"]!.heaviest_weight!.value).toBe(60);
    expect(t["lat-pulldown-cable@A"]).toBeUndefined();
    expect(t["bench-press-dumbbell"]!.best_set_volume!.value).toBe(400);
  });
  it("exerciseHistory with allGyms includes every gym and applies the factor", () => {
    const a = ex("lat-pulldown-cable", [set({ id: "a1", weightKg: 60, reps: 10 })], "A", day);
    const b = ex("lat-pulldown-cable", [set({ id: "b1", weightKg: 50, reps: 10 })], "B", 2 * day);
    expect(exerciseHistory("lat-pulldown-cable", [a, b], { byId: SEED_EXERCISES_BY_ID, allGyms: true })).toHaveLength(2);
    const d = ex("bench-press-dumbbell", [set({ id: "d1", weightKg: 20, reps: 10 })], "A", day);
    expect(exerciseHistory("bench-press-dumbbell", [d], { byId: SEED_EXERCISES_BY_ID, allGyms: true })[0]!.volumeKg).toBe(400);
  });
});

describe("previousFor", () => {
  it("lines warm-ups up with warm-ups and working sets with working sets", async () => {
    const { previousFor } = await import("./calc");
    const last = [set({ id: "w1", type: "warmup", weightKg: 40 }), set({ id: "w2", type: "warmup", weightKg: 60 }), set({ id: "k1", weightKg: 100 }), set({ id: "k2", weightKg: 102.5 })];
    const today = [{ type: "normal" as const }, { type: "normal" as const }, { type: "normal" as const }];
    expect(previousFor(today, 0, last)?.weightKg).toBe(100);
    expect(previousFor(today, 1, last)?.weightKg).toBe(102.5);
    expect(previousFor(today, 2, last)).toBeUndefined();
    expect(previousFor([{ type: "warmup" }, { type: "normal" }], 0, last)?.weightKg).toBe(40);
  });
});

describe("recordsBeaten and beatenCounts", () => {
  it("counts a record only when there was one to beat", async () => {
    const { beatenCounts, recordsBeaten } = await import("./calc");
    const a = session("a", 1000, [set({ id: "a1", weightKg: 100 })]);
    const b = session("b", 2000, [set({ id: "b1", weightKg: 110 })]);
    const first = session("c", 3000, [set({ id: "c1", weightKg: 50 })], "squat-barbell");
    const all = [a, b, first];
    expect(recordsBeaten(first, all).length).toBe(0);
    expect(recordsBeaten(b, all).length).toBeGreaterThan(0);
    expect(beatenCounts(all)).toEqual({ a: 0, b: 1, c: 0 });
  });
});
