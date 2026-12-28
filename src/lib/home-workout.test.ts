import { expect, it } from "vitest";
import { availableAtHome, homePlan } from "./home-workout";
import { SEED_EXERCISES } from "@/data/exercises";
import { loadExtendedLibrary } from "@/data/extended-library";
import { catalogDisplay, visibleCatalog } from "@/data/catalog-identity";
import { normalizeSession } from "@/data/normalize";

it("checks all catalog entries and keeps all four home plans available without packs", async () => {
  const all = [...SEED_EXERCISES, ...await loadExtendedLibrary()].map(catalogDisplay);
  const base = visibleCatalog(all, false, {}, new Set());
  const full = visibleCatalog(all, true, {}, new Set());
  for (const bench of [false, true]) for (const dumbbells of [false, true]) {
    const setup = { bench, dumbbells };
    const ids = base.filter(e => availableAtHome(e, setup)).map(e => e.id);
    const count = (bench ? 1 : 0) + (dumbbells ? 2 : 0);
    expect(ids.length).toBe([32, 36, 52, 67][count]);
    expect(full.filter(e => availableAtHome(e, setup)).length).toBe([169, 190, 240, 308][count]);
    expect(ids).toEqual(expect.arrayContaining(homePlan(setup)));
    expect(ids).not.toContain("pull-up");
    expect(ids.includes("bench-press-dumbbell")).toBe(bench && dumbbells);
    expect(ids.includes("floor-press-dumbbell")).toBe(dumbbells);
    expect(ids.includes("incline-push-up")).toBe(bench);
    expect(ids).not.toContain("incline-bench-press-dumbbell");
    const restored = normalizeSession({id: "home", name: "Home", status: "active", startedAt: 1, exercises: [], homeSetup: setup});
    expect(restored?.homeSetup).toEqual(setup);
  }
});

it("only includes movements supported by the selected household items", async () => {
  const all = [...SEED_EXERCISES, ...await loadExtendedLibrary()].map(catalogDisplay);
  const full = visibleCatalog(all, true, {}, new Set());
  for (const wall of [false, true]) for (const chair of [false, true]) {
    for (const bench of [false, true]) for (const dumbbells of [false, true]) {
      const setup = { wall, chair, bench, dumbbells };
      const ids = new Set(full.filter(e => availableAtHome(e, setup)).map(e => e.id));
      expect(ids.has("atlas-wall-sit")).toBe(wall);
      expect(ids.has("fedb-Chair_Lower_Back_Stretch")).toBe(chair);
      expect(ids.has("atlas-seated-neck-cars")).toBe(bench || chair);
      expect(ids.has("atlas-prone-t-raise")).toBe(bench && dumbbells);
      expect(ids.has("fedb-Standing_Inner-Biceps_Curl")).toBe(dumbbells);
      expect(ids.has("atlas-pistol-squat")).toBe(true);
      for (const id of ["atlas-seal-row", "atlas-weighted-push-up", "atlas-sissy-squat", "shoulder-press-dumbbell"]) {
        expect(ids.has(id)).toBe(false);
      }
      const restored = normalizeSession({ id: "test", startedAt: 1, status: "active", exercises: [], homeSetup: setup });
      expect(full.filter(e => availableAtHome(e, restored!.homeSetup!)).map(e => e.id)).toEqual([...ids]);
    }
  }
});
