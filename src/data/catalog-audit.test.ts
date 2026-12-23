import { expect, it } from "vitest";
import { SEED_EXERCISES } from "./exercises";
import { loadExtendedLibrary } from "./extended-library";
import { catalogDisplay, catalogGroups, visibleCatalog } from "./catalog-identity";
import { localPhoto } from "@/lib/exercise-photo";
import { buildExerciseIndex } from "@/lib/sets";
import { routineExercisesFrom } from "@/lib/session-routine";
import { buildPRTable, variantKey } from "@/lib/calc";
import type { WorkoutSession } from "@/types/workout";

const full = async () => [...SEED_EXERCISES, ...await loadExtendedLibrary()].map(catalogDisplay);

it("offers one entry per verified movement, retaining every ID for saved routines", async () => {
  const all = await full();
  const index = buildExerciseIndex(all, []);
  const visible = visibleCatalog(all, true, {}, new Set());
  expect(new Set(all.map(e => e.id)).size).toBe(all.length);
  for (const group of catalogGroups) {
    for (const id of group) expect(index.byId[id]?.id).toBe(id);
    expect(visible.filter(e => group.includes(e.id))).toHaveLength(1);
  }
  const names = visible.map(e => e.name.trim().toLowerCase().replace(/\s+/g, " "));
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  const smith = all.filter(e => e.id.startsWith("fedb-") && e.id.includes("Smith"));
  expect(smith).toHaveLength(17);
  for (const e of smith) expect(e).toMatchObject({ equipment: "smith_machine", isMachineDependent: true });
  expect(all.length - visible.length).toBe(11);
});

it("keeps previous IDs, load rules and gym-specific PRs when a pack is hidden", async () => {
  const all = await full();
  const ids = ["fedb-Decline_Smith_Press", "atlas-smith-machine-decline-bench-press"];
  const sessions: WorkoutSession[] = ids.map((exerciseId, i) => ({
    id: exerciseId, name: "Chest", status: "completed", startedAt: i+1, locationId: "gym",
    exercises: [{ id: "block", exerciseId, restSeconds: 90, sets: [
      { id: "set", type: "normal", completed: true, weightKg: 60+i, reps: 5, rpe: null },
    ] }],
  }));
  const index = buildExerciseIndex(all, []);
  const last = { [ids[0]]: 5, [ids[1]]: 2 };
  expect(visibleCatalog(all, true, last, new Set()).filter(e => ids.includes(e.id)).map(e => e.id)).toEqual([ids[0]]);
  expect(visibleCatalog(all, false, last, new Set()).filter(e => ids.includes(e.id)).map(e => e.id)).toEqual([]);
  const records = buildPRTable(sessions, index.byId);
  const adopted = ids.map(id => index.byId[id]);
  const removed = buildExerciseIndex(SEED_EXERCISES, adopted);
  expect(buildPRTable(sessions, removed.byId)).toEqual(records);
  for (const [i, id] of ids.entries()) {
    expect(records[id + "@gym"]?.heaviest_weight?.value).toBe(60 + i);
    const [row] = routineExercisesFrom(sessions[i], () => "fixture");
    expect(row.exerciseId).toBe(id);
    expect(removed.byId[row.exerciseId].id).toBe(id);
    expect(row.sets[0]).toMatchObject({ targetWeightKg: 60 + i, targetReps: 5 });
  }
  const saved = { ...index.byId["fedb-Smith_Incline_Shoulder_Raise"], isMachineDependent: false };
  expect(variantKey(saved.id, catalogDisplay(saved), "gym")).toBe(saved.id);
});

// Refresh with vitest run src/data/catalog-audit.test.ts -u when the public catalog changes.
it("previews the optional movements without loading workout instructions or activating the pack", async () => {
  const all = await full();
  const main = visibleCatalog(all, false, {}, new Set());
  const ids = new Set(main.map(e => e.id));
  expect(main.every(e => localPhoto(e)?.startsWith("/illustrations/") && !e.id.startsWith("fedb-"))).toBe(true);
  const extra = visibleCatalog(all, true, {}, new Set()).filter(e => !ids.has(e.id));
  const preview = extra.map(e => ({
    name: e.name, equipment: e.equipment, muscle: e.primaryMuscles[0], photo: localPhoto(e) ?? null,
  })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  await expect(JSON.stringify(preview, null, 1) + "\n").toMatchFileSnapshot("./optional-preview.generated.json");
});

it("keeps default illustrations when only one optional equipment and muscle pack is installed", async () => {
  const all = await full();
  const main = visibleCatalog(all, false, {}, new Set());
  const filtered = visibleCatalog(all, { equipment: "barbell", muscle: "quads" }, {}, new Set());
  const base = new Set(main.map(e => e.id));
  const added = filtered.filter(e => !base.has(e.id));
  expect(added.some(e => e.name === "Zercher Squats")).toBe(true);
  expect(added.every(e => e.equipment === "barbell" && e.primaryMuscles[0] === "quads")).toBe(true);
  expect(filtered.length).toEqual(main.length + added.length);
});
