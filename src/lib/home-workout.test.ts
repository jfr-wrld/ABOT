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
    expect(ids.length).toBe([31, 35, 51, 65][count]);
    expect(full.filter(e => availableAtHome(e, setup)).length).toBe([157, 168, 225, 276][count]);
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
