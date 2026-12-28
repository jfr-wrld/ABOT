import { create } from "zustand";
import type {
  RoutineExercise,
  Routine,
  SessionExercise,
  SetType,
  WorkoutSession,
  WorkoutSet,
} from "@/types/workout";
import { readyToComplete } from "@/lib/sets";
import { newId } from "@/lib/id";
import { linkSupersetIn, removeFromList, supersetNext, unlinkSupersetIn, type SupersetHandoff } from "@/lib/superset";
import { useLocationStore } from "./useLocationStore";
import { currentT } from "@/i18n";
import { activePhase, peakRestSec } from "@/lib/phase-engine";
import { exerciseById } from "./useExerciseStore";
import { useSettingsStore } from "./useSettingsStore";
import { bodyLoadFor } from "@/data/bodyweight-load";
import { hasMeasure } from "@/lib/set-metrics";
import { targetsFor } from "@/lib/exercise-goals";
import { variantKey, matchingLoad, historyForBlock, previousFor, previousExerciseHistory, previousBlockSets, blockHistory, type VariantOptions } from "@/lib/calc";

/** A ticked set records the body weight it lifted (bodyweight exercises); unticking clears it. */
function ticked(st: WorkoutSet, exerciseId: string, completed: boolean, at: number, assisted?: boolean): WorkoutSet {
  const { bodyLoadKg: _drop, ...rest } = st;
  void _drop;
  if (!completed) return { ...rest, completed, completedAt: undefined };
  const definition = exerciseById(exerciseId);
  const body = bodyLoadFor(definition, useSettingsStore.getState().bodyweightKg);
  const weightKg = definition?.isBodyweight && st.weightKg != null
    ? ((assisted ?? definition.defaultAssisted ?? st.weightKg < 0) ? -1 : 1) * Math.abs(st.weightKg) : st.weightKg;
  return { ...rest, weightKg, completed, completedAt: at, loadMode: st.loadMode ?? definition?.loadMode ?? "total", ...(definition?.isBodyweight && definition.equipment === "band" ? { weightKg: null } : {}), ...(body !== undefined ? { bodyLoadKg: body } : {}) };
}

/** Rest after a set: the exercise's own, or at least the strength-peak rest after a compound. */
function restFor(ex: SessionExercise): number {
  if (activePhase()?.phaseType !== "STRENGTH_PEAK") return ex.restSeconds;
  const peak = peakRestSec(exerciseById(ex.exerciseId));
  return peak === null ? ex.restSeconds : Math.max(ex.restSeconds, peak);
}

export interface RestTimer {
  /** Epoch ms when the countdown reaches zero. Persisted so a refresh keeps the clock. */
  endsAt: number;
  totalSec: number;
  sessionExerciseId: string;
}

interface WorkoutState {
  sessions: WorkoutSession[];
  active: WorkoutSession | null;
  restTimer: RestTimer | null;
  /**
   * Set after a superset set is ticked and the next exercise of the group is waiting, with no
   * rest in between. Shown in the island; not persisted, since it only lives between two sets.
   */
  handoff: SupersetHandoff | null;

  startEmpty: (defaultRest: number, homeSetup?: WorkoutSession["homeSetup"]) => void;
  startFromRoutine: (routine: Routine, timeBudgetMin?: WorkoutSession["timeBudgetMin"], adaptedRoutine?: boolean) => void;
  renameActive: (name: string) => void;
  /** Which gym this workout is at; undefined when no gym is set. */
  setLocation: (locationId: string | undefined) => void;
  addExercise: (exerciseId: string, restSeconds: number) => void;
  removeExercise: (sessionExerciseId: string) => (() => void) | undefined;
  deferExercise: (id: string, undo?: boolean) => string | undefined;
  moveExercise: (sessionExerciseId: string, dir: -1 | 1) => void;
  /** Puts the exercises in this order (ids from the current workout; unknown or missing ids are ignored). */
  reorderExercises: (sessionExerciseIds: string[]) => void;
  /** Swaps the movement of one exercise, keeping its sets as typed (for picking the wrong variant). */
  replaceExercise: (sessionExerciseId: string, exerciseId: string, correctDone?: boolean, carryNote?: boolean) => void;
  /**
   * Smart swap mid-workout: the sets still to do move to `exerciseId` at `weightKg` (null leaves
   * them empty). Sets already ticked stay on the old exercise as what was done, and the new one
   * goes right after it, in the same superset. With nothing ticked it is a plain replace.
   */
  swapExercise: (sessionExerciseId: string, exerciseId: string, weightKg: number | null, carryNote?: boolean, updateRoutine?: boolean) => void;
  /** Stops the workout clock and the rest timer; ticking a set or resume starts it again. */
  pauseActive: () => void;
  resumeActive: () => void;
  /** Puts two exercises in one superset (joining the one either is already in). */
  linkSuperset: (sessionExerciseId: string, withSessionExerciseId: string) => void;
  /** Takes an exercise out of its superset; a superset left with one exercise dissolves. */
  unlinkSuperset: (sessionExerciseId: string) => void;
  setAdaptiveRest: (id: string, enabled: boolean) => void;
  setExerciseRest: (sessionExerciseId: string, restSeconds: number) => void;
  setExerciseNotes: (sessionExerciseId: string, notes: string) => void;
  /** Grip, stance or angle for this exercise in this workout; undefined clears it. */
  setExerciseVariation: (sessionExerciseId: string, variation: string | undefined) => void;
  /** Bodyweight exercises: the weight column means assistance; existing weights change sign. */
  setAssisted: (sessionExerciseId: string, assisted: boolean) => void;
  applyCoach: (id: string, weightKg: number | null, reps: number, adjustment?: "extra" | "trim") => void;
  addSet: (sessionExerciseId: string) => void;
  removeSet: (sessionExerciseId: string, setId: string) => void;
  /** Puts a removed set back where it was (the undo after a swipe delete). */
  restoreSet: (sessionExerciseId: string, set: WorkoutSet, index: number) => void;
  updateSet: (sessionExerciseId: string, setId: string, patch: Partial<WorkoutSet>) => void;
  /** Puts warm-up sets (lightest first) ahead of the exercise's sets. */
  addWarmups: (sessionExerciseId: string, sets: { weightKg: number; reps: number }[]) => void;
  setSetType: (sessionExerciseId: string, setId: string, type: SetType) => void;
  /** Marks complete and starts the rest timer; or un-completes and clears the timer for that set. */
  completeSet: (sessionExerciseId: string, setId: string, completed: boolean) => void;

  /** Ticks every unticked set that has reps, a time or a distance; returns how many. Does not start the rest timer. */
  /** Ticks every set with a measure; a blank weight takes last time's (by set position), as the rows show it. */
  completeAllRemaining: (previous?: Record<string, WorkoutSet[] | null>) => number;
  /** Moves the workout start earlier, e.g. when the timer was started late or left running. */
  setStartedAt: (ts: number) => { ok: true } | { ok: false; reason: string };

  adjustRest: (deltaSec: number) => void;
  skipRest: () => void;

  continueSession: (id: string) => boolean;
  finishActive: () => WorkoutSession | null;
  discardActive: () => void;
  deleteSession: (id: string) => void;
  /** Renames a finished workout; a blank name is ignored. */
  renameSession: (id: string, name: string) => void;
  /** Changes the gym of a finished workout; undefined clears it. */
  setSessionLocation: (id: string, locationId: string | undefined) => void;
  /**
   * Writes a finished workout from the editor (history edit, or a workout logged afterwards):
   * replaces the one with the same id, or adds it. Sets without a measure and exercises left
   * with no sets are dropped; false (nothing written) when no set is left.
   */
  saveSession: (session: WorkoutSession) => boolean;
}

/** A finished workout as the editor hands it in, cleaned to what a finished workout holds. */
export function finishedFromDraft(draft: WorkoutSession): WorkoutSession | null {
  const at = draft.finishedAt ?? draft.startedAt;
  const exercises = draft.exercises
    .map((ex) => {
      const logType = exerciseById(ex.exerciseId)?.logType;
      const sets = ex.sets
        .filter((st) => hasMeasure(st, logType))
        // A set added in the editor is done work: it is ticked with the workout's end time, and a
        // bodyweight lift takes today's body weight (a set from the original keeps its own).
        .map((st) =>
          st.completed && st.completedAt !== undefined
            ? // Kept inside the workout, so a shortened workout does not leave sets after its end.
              st.completedAt > at || st.completedAt < draft.startedAt
              ? { ...st, completedAt: Math.min(at, Math.max(draft.startedAt, st.completedAt)) }
              : st
            : ticked(st, ex.exerciseId, true, at),
        );
      return { ...ex, sets };
    })
    .filter((ex) => ex.sets.length > 0);
  if (exercises.length === 0) return null;
  const { pausedAt: _p, ...rest } = draft;
  void _p;
  return { ...rest, status: "completed", finishedAt: at, pausedMs: Math.min(Math.max(0, at - draft.startedAt), draft.pausedMs ?? 0), exercises };
}

/** The first rep range planned for a routine exercise, to show while logging it. */
function repRangeOf(re: RoutineExercise): { repRange?: [number, number] } {
  const s = re.sets.find((x) => x.targetReps != null && x.targetRepsMax != null && x.targetRepsMax > x.targetReps);
  return s ? { repRange: [s.targetReps!, s.targetRepsMax!] } : {};
}

export function newSet(partial: Partial<WorkoutSet> = {}): WorkoutSet {
  return { id: newId(), type: "normal", weightKg: null, reps: null, rpe: null, completed: false, ...partial };
}

function patchActive(
  s: WorkoutState,
  fn: (active: WorkoutSession) => WorkoutSession,
): Partial<WorkoutState> {
  if (!s.active) return {};
  return { active: fn(s.active) };
}

function patchExercise(
  active: WorkoutSession,
  sessionExerciseId: string,
  fn: (ex: SessionExercise) => SessionExercise,
): WorkoutSession {
  return {
    ...active,
    exercises: active.exercises.map((ex) => (ex.id === sessionExerciseId ? fn(ex) : ex)),
  };
}

export const useWorkoutStore = create<WorkoutState>()(
    (set, get) => ({
      sessions: [],
      active: null,
      restTimer: null, handoff: null,

      startEmpty: (_rest, homeSetup) => {
        if (get().active) return;
        set({
          active: {
            id: newId(),
            name: homeSetup ? currentT()("Home workout") : defaultWorkoutName(),
            ...(homeSetup ? { homeSetup } : { locationId: defaultLocationId() }),
            startedAt: Date.now(),
            status: "active",
            exercises: [],
          },
          restTimer: null, handoff: null,
        });
      },

      startFromRoutine: (routine, timeBudgetMin, adaptedRoutine) => {
        if (get().active) return;
        const locationId = defaultLocationId();
        const exercises: SessionExercise[] = routine.exercises.map((re, routineOrder) => ({
          id: newId(),
          exerciseId: re.exerciseId,
          routineBlockId: re.id,
          routineOrder,
          assisted: exerciseById(re.exerciseId)?.defaultAssisted || undefined,
          restSeconds: re.restSeconds,
          notes: re.notes,
          ...(re.supersetId ? { supersetId: re.supersetId } : {}),
          ...(re.variation ? { variation: re.variation } : {}),
          ...repRangeOf(re),
          sets: re.sets.map((rs) =>
            newSet({ type: rs.type, weightKg: exerciseById(re.exerciseId)?.defaultAssisted && rs.targetWeightKg != null ? -Math.abs(rs.targetWeightKg) : rs.targetWeightKg, reps: rs.targetReps }),
          ),
        }));
        // Only seed new routine targets. Untargeted sets follow live history until edited or confirmed.
        const history = new Map<string, ReturnType<typeof previousExerciseHistory>>();
        for (const block of exercises) {
          const id = block.exerciseId;
          if (!history.has(id)) {
            const definition = exerciseById(id);
            history.set(id, previousExerciseHistory(id, get().sessions, undefined, {
              routineId: routine.id, startedAt: Date.now(),
              byId: definition ? { [id]: definition } : {}, locationId,
            }));
          }
          const previous = blockHistory(exercises, block, routine.id, history.get(id) ?? null).sets;
          block.sets.forEach((st, index) => {
            const last = matchingLoad(previousFor(block.sets, index, previous), exerciseById(id), block.assisted);
            if (st.reps != null && last?.reps != null && last.reps > 0) st.reps = last.reps;
            if (st.weightKg != null && last?.weightKg != null) st.weightKg = last.weightKg;
          });
        }
        set({
          active: {
            id: newId(),
            name: routine.name,
            routineId: routine.id,
            ...(adaptedRoutine ? { adaptedRoutine: true } : {}),
            ...(timeBudgetMin ? { timeBudgetMin } : {}),
            locationId,
            startedAt: Date.now(),
            status: "active",
            exercises,
          },
          restTimer: null, handoff: null,
        });
      },

      renameActive: (name) => set((s) => patchActive(s, (a) => ({ ...a, name }))),

      setLocation: (locationId) => set((s) => patchActive(s, (a) => ({ ...a, locationId }))),

      addExercise: (exerciseId, restSeconds) =>
        set((s) =>
          patchActive(s, (a) => ({
            ...a,
            exercises: [
              ...a.exercises,
              { id: newId(), routineBlockId: null, exerciseId, restSeconds, assisted: exerciseById(exerciseId)?.defaultAssisted || undefined, sets: [newSet(), newSet(), newSet()] },
            ],
          })),
        ),

      removeExercise: (id) => {
        const { active, restTimer } = get();
        const index = active?.exercises.findIndex(e => e.id === id) ?? -1;
        if (!active || index < 0) return;
        const removed = active.exercises[index]!;
        const remaining = removeFromList(active.exercises, id);
        set(s => ({
          active: { ...active, exercises: remaining },
          restTimer: s.restTimer?.sessionExerciseId === id ? null : s.restTimer,
          handoff: s.handoff?.sessionExerciseId === id ? null : s.handoff,
        }));
        return () => {
          const current = get();
          if (current.active?.id !== active.id) return;
          const rows = current.active.exercises;
          if (rows.some(e => e.id === id)) return;
          // Reconnect a dissolved pair only if its partner has not joined another group.
          const partners = active.exercises.filter(e => e.id !== id && removed.supersetId && e.supersetId === removed.supersetId);
          const restoreGroup = partners.length > 0 && partners.every(p => rows.some(e =>
            e.id === p.id && e.exerciseId === p.exerciseId && e.supersetId === remaining.find(r => r.id === p.id)?.supersetId));
          const exercises = rows.map(e => restoreGroup && partners.some(p => p.id === e.id)
            ? { ...e, supersetId: removed.supersetId } : e);
          exercises.splice(index, 0, restoreGroup ? removed : { ...removed, supersetId: undefined });
          const resumeRest = !current.restTimer && restTimer?.sessionExerciseId === id && restTimer.endsAt > Date.now();
          set({ active: { ...current.active, exercises }, ...(resumeRest ? { restTimer } : {}) });
        };
      },

      deferExercise: (id, undo = false) => {
        const active = get().active;
        const item = active?.exercises.find(e => e.id === id);
        if (!active || !item) return;
        const grouped = (e: SessionExercise) => e.id === id || (!!item.supersetId && item.supersetId === e.supersetId);
        const rest = active.exercises.filter(e => !grouped(e));
        const group = active.exercises.filter(grouped);
        const next = rest.find(e => e.sets.some(st => !st.completed));
        if (undo) {
          for (const e of group) {
            rest.splice(e.deferredFrom ?? rest.length, 0, { ...e, deferredFrom: undefined });
          }
        } else {
          if (!next || !group.some(e => e.sets.some(st => !st.completed))) return;
          for (const e of group) rest.push({ ...e, deferredFrom: active.exercises.indexOf(e) });
        }
        set({ active: { ...active, exercises: rest } });
        return undo ? id : next?.id;
      },

      moveExercise: (id, dir) =>
        set((s) =>
          patchActive(s, (a) => {
            const i = a.exercises.findIndex((e) => e.id === id);
            const j = i + dir;
            if (i < 0 || j < 0 || j >= a.exercises.length) return a;
            const next = [...a.exercises];
            [next[i], next[j]] = [next[j]!, next[i]!];
            return { ...a, exercises: next };
          }),
        ),

      reorderExercises: (ids) =>
        set((s) =>
          patchActive(s, (a) => {
            const byId = new Map(a.exercises.map((e) => [e.id, e]));
            const ordered = ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
            // Only a full permutation of the current exercises is applied.
            if (ordered.length !== a.exercises.length || new Set(ids).size !== ids.length) return a;
            return { ...a, exercises: ordered };
          }),
        ),

      swapExercise: (id, exerciseId, weightKg, carryNote = false, updateRoutine = false) =>
        set((s) =>
          patchActive(s, (a) => {
            const i = a.exercises.findIndex((e) => e.id === id);
            const ex = a.exercises[i];
            if (!ex || ex.exerciseId === exerciseId) return a;
            const notes = carryNote ? ex.notes : undefined;
            const assisted = exerciseById(exerciseId)?.defaultAssisted || undefined;
            const todo = ex.sets.filter((st) => !st.completed).map((st) => ({ ...st, vision: undefined, loadMode: undefined, weightKg: assisted && weightKg != null ? -Math.abs(weightKg) : weightKg }));
            const done = ex.sets.filter((st) => st.completed);
            if (done.length === 0) {
              return { ...a, exercises: a.exercises.map((e) => (e.id === id ? { ...e, exerciseId, assisted, notes, variation: undefined, coachSetAdjusted: undefined, sets: todo } : e)) };
            }
            const next = {
              id: newId(),
              exerciseId,
              routineBlockId: updateRoutine ? ex.routineBlockId : null,
              routineOrder: updateRoutine ? ex.routineOrder : undefined,
              assisted,
              notes,
              restSeconds: ex.restSeconds,
              sets: todo.length ? todo : [newSet({ weightKg })],
              ...(ex.supersetId ? { supersetId: ex.supersetId } : {}),
            };
            const exercises = [...a.exercises];
            exercises.splice(i, 1, { ...ex, routineBlockId: updateRoutine ? null : ex.routineBlockId, sets: done }, next);
            return { ...a, exercises };
          }),
        ),

      replaceExercise: (id, exerciseId, correctDone = false, carryNote = false) => {
        const item = get().active?.exercises.find(e => e.id === id);
        if (!item || item.exerciseId === exerciseId) return;
        if (!correctDone && item.sets.some(st => st.completed)) {
          if (item.sets.some(st => !st.completed)) get().swapExercise(id, exerciseId, null, carryNote);
          return;
        }
        const assisted = exerciseById(exerciseId)?.defaultAssisted || undefined;
        set(s => patchActive(s, a => patchExercise(a, id, e => ({
          ...e, exerciseId, assisted, notes: carryNote ? e.notes : undefined, coachSetAdjusted: undefined, variation: undefined,
          sets: e.sets.map(st => {
            const clean = { ...st, vision: undefined, weightKg: st.weightKg == null ? null : (assisted ? -1 : 1) * Math.abs(st.weightKg), loadMode: undefined, bodyLoadKg: undefined };
            return st.completed ? ticked(clean, exerciseId, true, st.completedAt ?? a.startedAt, assisted) : clean;
          }),
        }))));
      },

      pauseActive: () =>
        set((s) => {
          if (!s.active || s.active.pausedAt !== undefined) return {};
          return { active: { ...s.active, pausedAt: Date.now() }, restTimer: null, handoff: null };
        }),

      linkSuperset: (id, withId) =>
        set((s) => patchActive(s, (a) => ({ ...a, exercises: linkSupersetIn(a.exercises, id, withId, newId) }))),

      unlinkSuperset: (id) => set((s) => patchActive(s, (a) => ({ ...a, exercises: unlinkSupersetIn(a.exercises, id) }))),

      resumeActive: () => set((s) => (s.active ? { active: resumed(s.active, Date.now()) } : {})),

      setAdaptiveRest: (id, adaptiveRest) =>
        set((s) => patchActive(s, (a) => patchExercise(a, id, (ex) => ({ ...ex, adaptiveRest })))),
      setExerciseRest: (id, restSeconds) =>
        set((s) => patchActive(s, (a) => patchExercise(a, id, (ex) => ({ ...ex, restSeconds })))),

      setExerciseNotes: (id, notes) =>
        set((s) => patchActive(s, (a) => patchExercise(a, id, (ex) => ({ ...ex, notes })))),

      setExerciseVariation: (id, variation) =>
        set((s) =>
          patchActive(s, (a) =>
            patchExercise(a, id, (ex) => {
              const { variation: _old, ...rest } = ex;
              void _old;
              return variation ? { ...rest, variation } : rest;
            }),
          ),
        ),

      setAssisted: (id, assisted) =>
        set((s) =>
          patchActive(s, (a) =>
            patchExercise(a, id, (ex) => ({
              ...ex,
              assisted,
              sets: ex.sets.map((st) =>
                st.completed || st.weightKg === null || st.weightKg === 0 ? st : { ...st, weightKg: (assisted ? -1 : 1) * Math.abs(st.weightKg) },
              ),
            })),
          ),
        ),

      applyCoach: (id, weightKg, reps, adjustment) =>
        set(s => patchActive(s, a => patchExercise(a, id, ex => {
          const todo = ex.sets.filter(st => !st.completed && st.type !== "warmup");
          if (!todo.length) return ex;
          if (adjustment === "trim") {
            if (ex.coachSetAdjusted || todo.length < 2) return ex;
            return { ...ex, coachSetAdjusted: true, sets: ex.sets.filter(st => st.id !== todo.at(-1)!.id) };
          }
          const sets = ex.sets.map(st => st.completed || st.type === "warmup" ? st : {
            ...st, weightKg, reps, vision: st.vision?.detected === reps ? st.vision : undefined,
          });
          const extra = adjustment === "extra" && !ex.coachSetAdjusted && !a.timeBudgetMin && !a.adaptedRoutine;
          if (extra) sets.push(newSet({ weightKg, reps }));
          return {
            ...ex, sets,
            ...(extra ? { coachSetAdjusted: true } : {}),
            ...(exerciseById(ex.exerciseId)?.isBodyweight ? { assisted: (weightKg ?? 0) < 0 } : {}),
          };
        }))),

      addSet: (id) =>
        set((s) =>
          patchActive(s, (a) =>
            patchExercise(a, id, (ex) => {
              const definition = exerciseById(ex.exerciseId);
              const from = matchingLoad(carryFrom(ex, s.sessions, { byId: definition ? { [ex.exerciseId]: definition } : {}, locationId: a.locationId }, a), definition, ex.assisted);
              return {
                ...ex,
                sets: [
                  ...ex.sets,
                  newSet({
                    weightKg: from?.weightKg ?? null,
                    reps: from?.reps ?? null,
                    ...(from?.durationSec != null ? { durationSec: from.durationSec } : {}),
                    ...(from?.distanceM != null ? { distanceM: from.distanceM } : {}),
                  }),
                ],
              };
            }),
          ),
        ),

      removeSet: (id, setId) =>
        set((s) =>
          patchActive(s, (a) =>
            patchExercise(a, id, (ex) => ({ ...ex, sets: ex.sets.filter((st) => st.id !== setId) })),
          ),
        ),

      restoreSet: (id, restored, index) =>
        set((s) =>
          patchActive(s, (a) =>
            patchExercise(a, id, (ex) =>
              ex.sets.some((st) => st.id === restored.id)
                ? ex
                : { ...ex, sets: [...ex.sets.slice(0, index), restored, ...ex.sets.slice(index)] },
            ),
          ),
        ),

      addWarmups: (id, warmups) =>
        set((s) =>
          patchActive(s, (a) =>
            patchExercise(a, id, (ex) => ({
              ...ex,
              sets: [...warmups.map((w) => newSet({ type: "warmup", weightKg: w.weightKg, reps: w.reps })), ...ex.sets],
            })),
          ),
        ),

      updateSet: (id, setId, patch) =>
        set((s) =>
          patchActive(s, (a) =>
            patchExercise(a, id, (ex) => ({
              ...ex,
              sets: ex.sets.map((st) => {
                if (st.id !== setId) return st;
                const definition = exerciseById(ex.exerciseId);
                const assisted = ex.assisted ?? definition?.defaultAssisted ?? false;
                const weight = !st.completed && definition?.isBodyweight && patch.weightKg != null
                  ? { weightKg: (assisted ? -1 : 1) * Math.abs(patch.weightKg) } : {};
                const updated = { ...st, ...patch, ...weight };
                if (updated.vision && updated.vision.detected !== updated.reps) updated.vision = undefined;
                return updated;
              }),
            })),
          ),
        ),

      setSetType: (id, setId, type) => get().updateSet(id, setId, { type }),

      completeSet: (id, setId, completed) =>
        set((s) => {
          if (!s.active) return {};
          const ex = s.active.exercises.find((e) => e.id === id);
          if (!ex) return {};
          // Ticking a set means training again: a paused workout resumes.
          const active = patchExercise(completed ? resumed(s.active, Date.now()) : s.active, id, (e) => ({
            ...e,
            sets: e.sets.map((st) => (st.id === setId ? ticked(st, e.exerciseId, completed, Date.now(), e.assisted ?? exerciseById(e.exerciseId)?.defaultAssisted ?? false) : st)),
          }));
          // In a superset the lifter moves straight to the next exercise with a set left; rest comes
          // after the last one.
          const handoff = completed ? supersetNext(active.exercises, id) : null;
          const logged = ex.sets.find((st) => st.id === setId);
          const hard = logged && logged.type !== "warmup" && (logged.type === "failure" || (logged.rpe ?? 0) >= 9);
          const seconds = completed && !handoff ? restFor(ex) + (ex.adaptiveRest && ex.restSeconds > 0 && hard ? 30 : 0) : 0;
          const restTimer: RestTimer | null = completed
            ? seconds > 0
              ? { endsAt: Date.now() + seconds * 1000, totalSec: seconds, sessionExerciseId: id }
              : null
            : s.restTimer?.sessionExerciseId === id
              ? null
              : s.restTimer;
          return { active, restTimer, handoff };
        }),

      completeAllRemaining: (previous) => {
        const a = get().active;
        if (!a) return 0;
        const now = Date.now();
        let n = 0;
        const exercises = a.exercises.map(ex => {
          const definition = exerciseById(ex.exerciseId);
          const prior = previous
            ? historyForBlock(a.exercises, ex, previous[ex.exerciseId] ?? null)
            : previousBlockSets(a, ex, get().sessions, { byId: definition ? { [ex.exerciseId]: definition } : {} });
          const sets = ex.sets.map((st, i) => {
            if (ex.deferredFrom !== undefined || !readyToComplete(st)) return st;
            n++;
            const last = previousFor(ex.sets, i, prior);
            const weightKg = st.weightKg ?? matchingLoad(last, definition, ex.assisted)?.weightKg ?? null;
            return ticked(weightKg === st.weightKg ? st : { ...st, weightKg }, ex.exerciseId, true, now, ex.assisted ?? definition?.defaultAssisted ?? false);
          });
          return { ...ex, sets };
        });
        if (n > 0) set({ active: { ...a, exercises } });
        return n;
      },

      setStartedAt: (ts) => {
        const a = get().active;
        if (!a) return { ok: false, reason: "No workout in progress" };
        if (ts > Date.now()) return { ok: false, reason: "The start time cannot be in the future" };
        const firstDone = Math.min(
          ...a.exercises.flatMap((ex) => ex.sets.map((st) => st.completedAt ?? Infinity)),
        );
        if (ts > firstDone) {
          return { ok: false, reason: "The start time must be before your first completed set" };
        }
        set({ active: { ...a, startedAt: ts } });
        return { ok: true };
      },

      adjustRest: (deltaSec) =>
        set((s) => {
          if (!s.restTimer) return {};
          const endsAt = Math.max(Date.now(), s.restTimer.endsAt + deltaSec * 1000);
          const totalSec = Math.max(1, s.restTimer.totalSec + deltaSec);
          return { restTimer: { ...s.restTimer, endsAt, totalSec } };
        }),

      skipRest: () => set({ restTimer: null }),

      // Leave the completed snapshot in history until Finish, so Discard is reversible.
      continueSession: (id) => {
        const { active, sessions } = get();
        const saved = sessions.find((x) => x.id === id);
        const now = Date.now();
        if (active || saved?.status !== "completed" || saved.finishedAt == null || saved.finishedAt > now) return false;
        set({
          active: {
            ...structuredClone(saved),
            status: "active",
            finishedAt: undefined,
            pausedAt: undefined,
            pausedMs: (saved.pausedMs ?? 0) + (now - saved.finishedAt),
          },
          restTimer: null, handoff: null,
        });
        return true;
      },

      finishActive: () => {
        const a = get().active;
        if (!a) return null;
        const now = Date.now();
        const done: WorkoutSession = {
          ...resumed(a, now),
          status: "completed",
          finishedAt: now,
          // Drop sets the lifter never ticked; they were plans, not work.
          exercises: a.exercises
            .map((ex) => ({ ...ex, deferredFrom: undefined, sets: ex.sets.filter((st) => st.completed) }))
            .filter((ex) => ex.sets.length > 0),
        };
        const goals = useSettingsStore.getState().exerciseGoals;
        const snapshot: Record<string,number> = {};
        if (!done.adaptedRoutine && Object.keys(goals).length) {
          for (const id of new Set(done.exercises.map(e => e.exerciseId))) {
            const key = variantKey(id, exerciseById(id), done.locationId);
            for (const goal of targetsFor(key,goals)) snapshot[goal.id] = goal.target;
          }
        }
        done.goalsAtFinish = { ...snapshot, ...a.goalsAtFinish };
        set((s) => ({
          sessions: s.sessions.some((x) => x.id === done.id)
            ? s.sessions.map((x) => x.id === done.id ? done : x)
            : [...s.sessions, done],
          active: null, restTimer: null, handoff: null,
        }));
        return done;
      },

      discardActive: () => set({ active: null, restTimer: null, handoff: null }),

      deleteSession: (id) => set((s) => s.active?.id === id ? s : { sessions: s.sessions.filter((x) => x.id !== id) }),

      renameSession: (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((s) => ({ sessions: s.sessions.map((x) => (x.id === id && x.name !== trimmed ? { ...x, name: trimmed } : x)) }));
      },

      saveSession: (draft) => {
        if (get().active?.id === draft.id) return false;
        const done = finishedFromDraft(draft);
        if (!done) return false;
        set((s) => ({
          sessions: s.sessions.some((x) => x.id === done.id) ? s.sessions.map((x) => (x.id === done.id ? done : x)) : [...s.sessions, done],
        }));
        return true;
      },

      setSessionLocation: (id, locationId) =>
        set((s) => ({
          sessions: s.sessions.map((x) => {
            if (x.id !== id || x.locationId === locationId) return x;
            const { locationId: _old, ...rest } = x;
            void _old;
            return locationId ? { ...rest, locationId } : rest;
          }),
        })),
    }),
);

const filled = (st: WorkoutSet) => st.weightKg !== null || st.reps !== null || st.durationSec != null || st.distanceM != null;

/**
 * Match the new working set's position in the last workout before falling back to this exercise's numbers.
 */
export function carryFrom(ex: SessionExercise, sessions: WorkoutSession[], opts?: VariantOptions, active?: WorkoutSession): WorkoutSet | undefined {
  const previous = active ? previousBlockSets(active, ex, sessions, opts)
    : previousExerciseHistory(ex.exerciseId, sessions, undefined, opts)?.sets ?? null;
  const matched = previousFor([...ex.sets, { type: "normal" }], ex.sets.length, previous);
  if (matched) return matched;
  const sets = [...ex.sets].reverse();
  const here = sets.find((st) => filled(st) && st.type !== "warmup") ?? sets.find(filled);
  if (here) return here;
  return previous ? [...previous].reverse().find((st) => st.type !== "warmup" && filled(st)) : undefined;
}

/** Closes a running pause, adding its length to pausedMs. */
function resumed(a: WorkoutSession, now: number): WorkoutSession {
  if (a.pausedAt === undefined) return a;
  const { pausedAt, ...rest } = a;
  return { ...rest, pausedMs: (a.pausedMs ?? 0) + Math.max(0, now - pausedAt) };
}

function defaultLocationId(): string | undefined {
  return useLocationStore.getState().locations.find((l) => l.isDefault)?.id;
}

/** Named in the app's language when the workout starts; the name is then the workout's own. */
function defaultWorkoutName(): string {
  const h = new Date().getHours();
  const t = currentT();
  if (h < 11) return t("Morning Workout");
  if (h < 17) return t("Afternoon Workout");
  return t("Evening Workout");
}
