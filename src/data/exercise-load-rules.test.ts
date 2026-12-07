import { expect, test } from "vitest";
import { SEED_EXERCISES_BY_ID } from "./exercises";
import { loadExtendedLibrary } from "./extended-library";
import { bodyweightFactor } from "./bodyweight-load";
import { setVolume, buildPRTable, previousSets } from "@/lib/calc";
import { normalizeSession } from "./normalize";

test("ballistic hang lifts log weight and reps, not hanging time", async () => {
  const lifts = (await loadExtendedLibrary()).filter(e => /hang\b/i.test(e.name) && /clean|snatch/i.test(e.name));
  expect(lifts.length).toBe(10);
  expect(lifts.every(e => e.logType === "weight_reps")).toBe(true);
});

test("single dumbbells and unilateral cables have explicit load semantics", async () => {
  expect(SEED_EXERCISES_BY_ID["pullover-dumbbell"].loadMode).toBe("total");
  expect(SEED_EXERCISES_BY_ID["overhead-triceps-extension-dumbbell"].loadMode).toBe("total");
  const row = (await loadExtendedLibrary()).find(e => e.id === "atlas-seated-one-arm-cable-row")!;
  expect(row.loadMode).toBe("unilateral");
});

test("reviewed catalog instructions distinguish shared bells from one-side lifts", async () => {
  const rows=await loadExtendedLibrary();
  for (const id of ["fedb-Kettlebell_Overhead_Triceps_Extension","fedb-Straight-Arm_Dumbbell_Pullover","atlas-lying-overhead-dumbbell-triceps-extension"]) expect(rows.find(e=>e.id===id)?.loadMode).toBe("total");
  for (const id of ["fedb-Advanced_Kettlebell_Windmill","fedb-Double_Kettlebell_Windmill","fedb-Kettlebell_Windmill","fedb-Kettlebell_Turkish_Get-Up_Lunge_style","fedb-Kettlebell_Turkish_Get-Up_Squat_style"]) expect(rows.find(e=>e.id===id)?.loadMode).toBe("unilateral");
});

test("assisted machines subtract assistance from bodyweight", async () => {
  const rows = await loadExtendedLibrary();
  for (const id of ["atlas-assisted-pull-up", "atlas-assisted-chin-up", "atlas-assisted-dip"]) {
    const e = rows.find(e => e.id === id)!;
    expect(e.isBodyweight).toBe(true);
    expect(e.defaultAssisted).toBe(true);
    expect(bodyweightFactor(e)).toBe(1);
  }
});

test("band assistance logs reps without claiming a fixed body load", async () => {
  const e = (await loadExtendedLibrary()).find(e => e.id === "fedb-Band_Assisted_Pull-Up")!;
  expect(e.isBodyweight).toBe(true);
  expect(e.logType).toBe("reps_only");
  expect(bodyweightFactor(e)).toBe(0);
});

test("legacy positive machine assistance is not a strength PR or a bodyweight previous set", async () => {
  const e = (await loadExtendedLibrary()).find(e=>e.id==="atlas-assisted-pull-up")!;
  const old = normalizeSession({id:"w",startedAt:1,status:"completed",exercises:[{id:"e",exerciseId:e.id,sets:[{id:"s",type:"normal",weightKg:20,reps:10,completed:true}]}]})!;
  expect(buildPRTable([old],{[e.id]:e})).toEqual({});
  expect(previousSets(e.id,[old],undefined,{byId:{[e.id]:e}})).toBeNull();
});

test("volume snapshots survive backup normalization and later metadata changes", () => {
  const s = { id: "s", type: "normal" as const, weightKg: 20, reps: 10, rpe: null, completed: true, loadMode: "total" as const };
  const restored = normalizeSession({ id: "w", startedAt: 1, exercises: [{id:"e",exerciseId:"pullover-dumbbell",sets:[s]}] })!;
  expect(setVolume(restored.exercises[0].sets[0], "per_hand")).toBe(200);
});

test("correcting a catalog mode preserves old volume while new sets use the corrected mode", () => {
  const e = SEED_EXERCISES_BY_ID["pullover-dumbbell"];
  const old = { id:"s", type:"normal" as const, weightKg:20, reps:10, rpe:null, completed:true };
  expect(setVolume(old, e)).toBe(400);
  expect(setVolume({ ...old, loadMode: "total" }, e)).toBe(200);
});
