import { catalogDisplay, visibleCatalog, type PackFilter } from "@/data/catalog-identity";
import { useEffect, useMemo } from "react";
import { create } from "zustand";
import type { Exercise, ExerciseDraft } from "@/types/workout";
import { normalizeExercise } from "@/data/normalize";
import { buildExerciseIndex } from "@/lib/sets";
import { newId } from "@/lib/id";
import { freeDbPack, loadAtlas } from "@/data/extended-library";

let extendedLoading: Promise<void> | null = null;

interface ExerciseState {
  /** The built-in library (data/exercises); empty until loadSeed, which startApp awaits. */
  seed: Exercise[];
  loadSeed: () => Promise<void>;
  /** Custom exercises plus catalog exercises the user has logged (persisted, backed up). */
  custom: Exercise[];
  /** The extended library that ships with the app (data/extended-library); empty until it loads. */
  extended: Exercise[];
  packState: "checking" | "busy" | "ready" | "error";
  packFilter: PackFilter | null;
  changePack: (action: "download" | "remove", filter?: PackFilter) => Promise<void>;
  /** True once loading the extended library has finished, loaded or not. */
  extendedTried: boolean;
  loadExtended: () => Promise<void>;
  /** Videos the user pasted per exercise; works for seed exercises too. */
  mediaOverrides: Record<string, { customVideoUrl: string }>;
  setCustomVideo: (exerciseId: string, url: string | null) => void;
  /** Keeps a copy of a catalog exercise once it is used, so history and backups keep its name. */
  adopt: (e: Exercise) => void;
  addCustom: (ex: ExerciseDraft) => Exercise;
  updateCustom: (id: string, patch: Partial<ExerciseDraft>) => void;
  removeCustom: (id: string) => void;
}

export const useExerciseStore = create<ExerciseState>()(
    (set) => ({
      seed: [],
      loadSeed: async () => {
        if (useExerciseStore.getState().seed.length > 0) return;
        try {
          const { SEED_EXERCISES } = await import("@/data/exercises");
          set({ seed: SEED_EXERCISES });
        } catch {
          // Same as loadExtended: a chunk that fails to load must not stop the app starting.
        }
      },
      custom: [],
      extended: [],
      packState: "checking",
      packFilter: null,
      changePack: async (action, selection) => {
        const { packState, extended } = useExerciseStore.getState();
        if (packState === "busy" || packState === "checking") return;
        set({ packState: "busy" });
        try {
          const { rows, filter } = await freeDbPack(action, selection);
          set({ extended: [...extended.filter(e => !e.id.startsWith("fedb-")), ...rows], packFilter: filter, packState: "ready" });
        } catch {
          set({ packState: "error" });
        }
      },
      extendedTried: false,
      loadExtended: async () => {
        if (useExerciseStore.getState().extendedTried) return;
        // The idle load and a screen that needs the list may ask at once: one load serves both.
        extendedLoading ??= (async () => {
          const [atlas, pack] = await Promise.allSettled([loadAtlas(), freeDbPack("read")]);
          set({
            extended: [...(atlas.status === "fulfilled" ? atlas.value : []), ...(pack.status === "fulfilled" ? pack.value.rows : [])],
            packFilter: pack.status === "fulfilled" ? pack.value.filter : null,
            packState: pack.status === "fulfilled" ? "ready" : "error",
            extendedTried: true,
          });
          extendedLoading = null;
        })();
        return extendedLoading;
      },
      mediaOverrides: {},
      setCustomVideo: (id, url) =>
        set((s) => {
          const next = { ...s.mediaOverrides };
          if (url) next[id] = { customVideoUrl: url };
          else delete next[id];
          return { mediaOverrides: next };
        }),
      adopt: (e) => {
        if (!e.isCatalog) return;
        set((s) => (s.custom.some((c) => c.id === e.id) ? s : { custom: [...s.custom, e] }));
      },
      addCustom: (ex) => {
        const created = normalizeExercise({ ...ex, id: `custom-${newId()}`, isCustom: true });
        set((s) => ({ custom: [...s.custom, created] }));
        return created;
      },
      updateCustom: (id, patch) =>
        set((s) => ({ custom: s.custom.map((e) => (e.id === id ? normalizeExercise({ ...e, ...patch }) : e)) })),
      removeCustom: (id) => set((s) => ({ custom: s.custom.filter((e) => e.id !== id) })),
    }),
);

/**
 * One index for the whole app, rebuilt only when the custom or extended lists change. Built per
 * component before, so a workout with eight cards sorted about 1,000 exercises eight times.
 */
let cached: { seed: unknown; custom: unknown; extended: unknown; index: ReturnType<typeof buildExerciseIndex> } | null = null;
function sharedIndex(seed: Exercise[], custom: Exercise[], extended: Exercise[]) {
  if (!cached || cached.seed !== seed || cached.custom !== custom || cached.extended !== extended) {
    cached = { seed, custom, extended, index: buildExerciseIndex(seed.map(catalogDisplay), custom.map(catalogDisplay), extended.map(catalogDisplay)) };
  }
  return cached.index;
}

export function useAllExercises() {
  const seed = useExerciseStore((s) => s.seed);
  const custom = useExerciseStore((s) => s.custom);
  const extended = useExerciseStore((s) => s.extended);
  return useMemo(() => sharedIndex(seed, custom, extended), [seed, custom, extended]);
}

/** Loads the extended library now, for a screen that lists or searches exercises (idempotent). */
export function useExtendedLibrary(when = true): void {
  useEffect(() => {
    if (when) void useExerciseStore.getState().loadExtended();
  }, [when]);
}

/** One exercise by id, outside React (seed, extended library or custom); undefined when unknown. */
export function exerciseById(id: string): Exercise | undefined {
  const { seed, custom, extended } = useExerciseStore.getState();
  return sharedIndex(seed, custom, extended).byId[id];
}

// Keep adopted copies available to history and routines even when the pack is hidden.
export function useBrowsableExercises(lastDone: Record<string, number>, favorites: ReadonlySet<string>) {
  const index = useAllExercises();
  const installed = useExerciseStore(s => s.packFilter ?? false);
  const list = useMemo(() => visibleCatalog(index.list, installed, lastDone, favorites), [index, installed, lastDone, favorites]);
  return { list, byId: index.byId };
}
