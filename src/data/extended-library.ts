import { catalogDisplay, matchesPack, type PackFilter } from "./catalog-identity";
import type { Exercise } from "@/types/workout";
import { normalizeExercise } from "./normalize";
import { mapCatalogEntry } from "./catalog";
import { FEDB_COMMIT } from "./fedb-commit";

export async function loadAtlas(): Promise<Exercise[]> {
  const { ATLAS_INPUTS } = await import("./atlas-catalog.generated");
  return ATLAS_INPUTS.map((row) => ({ ...normalizeExercise(row), isCatalog: true }));
}

async function mapRows(rows: unknown[]) {
  const { SEED_EXERCISES } = await import("./exercises");
  const sources = new Set(SEED_EXERCISES.map((e) => e.sourceId).filter((x): x is string => !!x));
  return rows.map((r) => mapCatalogEntry(r, sources)).filter((x): x is Exercise => x !== null);
}

// Only public catalog data lives here. Account changes and backup restores must not opt users in.
async function catalogCache() {
  const { default: Dexie } = await import("dexie");
  const db = new Dexie("abot-public-catalog");
  db.version(1).stores({ packs: "id" });
  return db.table<{ id: string; revision: string; rows: unknown[]; filter?: PackFilter }, string>("packs");
}

export async function freeDbPack(action: "read" | "download" | "remove", filter: PackFilter = {}) {
  const cache = await catalogCache();
  try {
    if (action === "remove") {
      await cache.delete("fedb");
      return { rows: [], filter: null };
    }
    if (action === "read") {
      const cached = await cache.get("fedb");
      if (!cached) return { rows: [], filter: null };
      filter = cached.filter ?? {};
      if (cached.revision === FEDB_COMMIT) return { rows: await mapRows(cached.rows), filter };
    }
    const { FEDB_ROWS } = await import("./fedb-library.generated");
    const rows = (await mapRows(FEDB_ROWS)).filter(row => {
      const e = catalogDisplay(row);
      return matchesPack({ equipment: e.equipment, muscle: e.primaryMuscles[0] }, filter);
    });
    const sources = new Set(rows.map(e => e.sourceId));
    const selected = FEDB_ROWS.filter(row => sources.has((row as { id: string }).id));
    await cache.put({ id: "fedb", revision: FEDB_COMMIT, rows: selected, filter });
    return { rows, filter };
  } finally {
    cache.db.close();
  }
}

/** Complete dataset for catalog validation tests. */
export async function loadExtendedLibrary(): Promise<Exercise[]> {
  const { FEDB_ROWS } = await import("./fedb-library.generated");
  return [...await mapRows(FEDB_ROWS), ...await loadAtlas()];
}
