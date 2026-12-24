import type { Exercise, MuscleGroup, WeightUnit, WorkoutSession, WorkoutSet } from "@/types/workout";
import { estimate1RM, isWorkingSet, kgToLbs, lbsToKg, matchesVariant, setVolume, type VariantOptions } from "./calc";
import { tunables } from "./tunables";
import { activePhase } from "./phase-engine";
import { WELCOME_BACK_DAYS } from "./comeback";

/**
 * The Coach Pill: next session's target for one exercise, from its last three sessions.
 *
 * - Load: the last session was clean (every top set reached the same reps, no failure set,
 *   average RPE 8.5 or less when logged). Lower-body compounds on a barbell, Smith machine or
 *   machine (quads, hamstrings, glutes, back) add 2.5 kg, or 5 kg when it felt easy (RPE 7
 *   or less). Everything else follows double progression: add reps (1, or 2 when easy) until
 *   12, then add the smallest jump (2.5 kg, 1 kg on light dumbbells) and drop back to 8.
 * - Deload: volume fell in each of the last three sessions, or the last two averaged RPE 9.5
 *   or more with missed reps, or three sessions at the same weight never came out clean.
 *   Take 10% off, rounded down to a loadable step.
 * - Comeback: the lift was last done COMEBACK_DAYS or more ago. Start 10% lighter and build up
 *   again, instead of asking for a weight the lifter has not touched in weeks.
 * - Nothing: no history, a timed or distance exercise, or a session that was neither.
 * Pounds users get 5 lb and 10 lb jumps instead of 2.5 kg and 5 kg.
 *
 * An active body phase (lib/phase-engine) changes the call:
 * - Cut (muscle retention): a session at RPE 8.5 or more is not pushed; holding the weight is
 *   the target. Signs of fatigue drop one working set instead of taking weight off the bar.
 * - Lean bulk (surplus overload): a clean session on a compound adds weight at the same reps,
 *   and one extra set when the muscles it trains are fully recovered.
 * - Strength peak: compounds move to sets of 3 to 5; above 5 reps the weight is raised to what
 *   the last top set says is a 5-rep load.
 */

export type OverloadKind = "load" | "reps" | "deload" | "hold" | "trim" | "comeback";

/** Days since the lift was last done that count as a break: the same gap as Home's welcome back. */
export const COMEBACK_DAYS = WELCOME_BACK_DAYS;

/** Pill titles and the reasons behind a call (English; the UI translates them). */
export const KIND_LABEL: Record<OverloadKind, string> = {
  load: "Overload target",
  reps: "Volume target",
  deload: "CNS fatigue: deload",
  hold: "Muscle retention target",
  trim: "Fatigue: drop one set",
  comeback: "Welcome back",
};
/** Pill titles while a body phase is active, in place of KIND_LABEL for load and reps. */
export const PHASE_PILL_LABEL = { surplus: "Surplus overload", peak: "Strength peak" } as const;
export const WHY = {
  clean: "Top sets matched in reps with no failure sets.",
  top: "Top of the rep range. Increase the load and return to {n} reps.",
  falling: "Volume fell three sessions in a row",
  grinding: "Two sessions with high average RPE and missed reps.",
  stuck: "Three sessions at this weight without a clean one",
  hold: "Cutting: holding this weight is the win while body weight comes down",
  trim: "Cutting: keep the weight on the bar and do one working set less",
  surplus: "Lean bulk: clean session, add weight",
  peak: "Strength peak: compounds in sets of 3 to 5",
  comeback: "After a break, start lighter and build back up.",
} as const;

export interface OverloadSuggestion {
  kind: OverloadKind;
  /** Target per set, kg (per hand for dumbbells), or null for bodyweight work. */
  weightKg: number | null;
  reps: number;
  /** Change against the last top set, in kg. */
  deltaKg: number;
  deltaReps: number;
  /** Sessions the call was based on. */
  basedOn: number;
  last: SessionSummary;
  history: SessionSummary[];
  /** One line on why, for the pill's accessible label. */
  why: string;
  /** The pill's title when a body phase changed the call; KIND_LABEL otherwise. */
  label?: string;
  /** Lean bulk: the trained muscles are fully recovered, so add one working set. */
  extraSet?: boolean;
}

export interface SessionSummary {
  startedAt: number;
  /** Heaviest working weight, kg (0 for bodyweight). */
  topKg: number;
  /** Reps of each working set at the top weight, in order. */
  topReps: number[];
  avgRpe: number | null;
  fullRpe: boolean;
  adjusted: boolean;
  volume: number;
  failed: boolean;
}

const LOWER: ReadonlySet<MuscleGroup> = new Set(["quads", "hamstrings", "glutes", "back", "lower_back"]);

const counted = (s: WorkoutSet) => isWorkingSet(s) && s.type !== "dropset";

export function summarize(session: WorkoutSession, exerciseId: string, ex?: Exercise): SessionSummary | null {
  const sets = session.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter(s => counted(s) && (!ex?.defaultAssisted || s.loadMode !== undefined || s.bodyLoadKg !== undefined)));
  if (sets.length === 0) return null;
  const topKg = Math.max(...sets.map((s) => s.weightKg ?? 0));
  const top = sets.filter((s) => (s.weightKg ?? 0) === topKg);
  const rpes = sets.filter((s) => s.rpe !== null).map((s) => s.rpe!);
  return {
    startedAt: session.startedAt,
    topKg,
    topReps: top.map((s) => s.reps ?? 0),
    fullRpe: rpes.length === sets.length,
    adjusted: !!session.adaptedRoutine || !!session.timeBudgetMin,
    avgRpe: rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null,
    volume: sets.reduce((v, s) => v + setVolume(s, ex), 0),
    failed: sets.some((s) => s.type === "failure"),
  };
}

/** Every top set reached the reps of the best one, nothing failed, effort in hand. */
function clean(s: SessionSummary): boolean {
  const target = Math.max(...s.topReps);
  return !s.failed && s.topReps.every((r) => r >= target) && (s.avgRpe === null || s.avgRpe <= tunables().coach.cleanRpe);
}

/** The loadable step for this equipment, in kg. */
function step(ex: Exercise, unit: WeightUnit, kg: number): number {
  if (unit === "lbs") return lbsToKg(5);
  if ((ex.equipment === "dumbbell" || ex.equipment === "kettlebell") && kg < 20) return 1;
  return 2.5;
}

/** Rounds kg to the nearest loadable weight in the lifter's unit. */
function roundLoad(kg: number, ex: Exercise, unit: WeightUnit, dir: "near" | "down" = "near"): number {
  const f = dir === "down" ? Math.floor : Math.round;
  if (unit === "lbs") {
    const inc = 5;
    return lbsToKg(f(kgToLbs(kg) / inc + (dir === "down" ? 1e-9 : 0)) * inc);
  }
  const inc = step(ex, unit, kg);
  return Math.round(f(kg / inc + (dir === "down" ? 1e-9 : 0)) * inc * 1000) / 1000;
}

interface CoachOptions {
  unit: WeightUnit;
  excludeSessionId?: string;
  variant?: VariantOptions;
  fresh?: boolean;
  now?: number;
  routineId?: string;
  routineBlockId?: string | null;
  repeated?: boolean;
}

export function suggestOverload(
  ex: Exercise | undefined,
  sessions: WorkoutSession[],
  opts: CoachOptions,
): OverloadSuggestion | null {
  const s = baseSuggestion(ex, sessions, opts);
  const phase = activePhase()?.phaseType;
  if (!s || phase !== "BULKING" || !opts.fresh || (s.kind !== "load" && s.kind !== "reps")) return s;
  return { ...s, extraSet: true };
}

function baseSuggestion(
  ex: Exercise | undefined,
  sessions: WorkoutSession[],
  opts: CoachOptions,
): OverloadSuggestion | null {
  if (!ex || ex.logType === "duration" || ex.logType === "distance_duration") return null;
  const eligible = sessions
    .filter(s => s.status === "completed" && s.id !== opts.excludeSessionId &&
      (opts.now === undefined || s.startedAt <= opts.now) && matchesVariant(ex.id, s, opts.variant))
    .sort((a, b) => b.startedAt - a.startedAt);
  const history: SessionSummary[] = [];
  const fallback: SessionSummary[] = [];
  for (const visit of eligible) {
    const blocks = visit.exercises.filter(b => b.exerciseId === ex.id);
    if (!blocks.length) continue;
    const sameRoutine = opts.routineId && visit.routineId === opts.routineId;
    const linked = sameRoutine && blocks.some(b => b.routineBlockId);
    if (linked) {
      const matches = blocks.filter(b => opts.routineBlockId && b.routineBlockId === opts.routineBlockId);
      if (matches.length !== 1) continue;
      const summary = summarize({ ...visit, exercises: matches }, ex.id, ex);
      if (summary) history.push(summary);
    } else if (!opts.repeated && fallback.length < 3 && (!opts.routineId || blocks.length === 1)) {
      const summary = summarize(visit, ex.id, ex);
      if (summary) fallback.push(summary);
    }
    if (history.length === 3 || (!opts.routineId && fallback.length === 3)) break;
  }
  // Never inflate block confidence with unrelated visits.
  if (!history.length) history.push(...fallback);
  const last = history[0];
  if (!last) return null;
  const reps = Math.max(...last.topReps);
  const loaded = last.topKg > 0;
  const coach = tunables().coach;
  const evidence = { basedOn: history.length, last, history };
  const phase = activePhase()?.phaseType ?? null;
  const compound = ex.category === "compound";

  // Back after a break: the last numbers are out of date, so the first session comes in lighter.
  // `now` is the workout's start; callers without one (previews) skip this.
  if (loaded && opts.now !== undefined && opts.now - last.startedAt >= COMEBACK_DAYS * 86_400_000) {
    const weightKg = roundLoad(last.topKg * (1 - coach.deloadPct / 100), ex, opts.unit, "down");
    return { kind: "comeback", weightKg, reps, deltaKg: weightKg - last.topKg, deltaReps: 0, ...evidence, why: WHY.comeback };
  }

  // Fatigue first: a lifter grinding down should not be told to add weight.
  const falling = history.length >= 3 && !history.some(s => s.adjusted) && history[0]!.volume < history[1]!.volume && history[1]!.volume < history[2]!.volume;
  const grinding =
    history.length >= 2 && history.slice(0, 2).every((s) => s.avgRpe !== null && s.avgRpe >= coach.grindRpe && !clean({ ...s, avgRpe: null }));
  const stuck = history.length >= 3 && history.every((s) => s.topKg === last.topKg) && !history.some(clean);
  if (loaded && (falling || grinding || stuck)) {
    // Cutting: fatigue is answered with volume, not load, so strength is kept.
    if (phase === "CUTTING") return { kind: "trim", weightKg: last.topKg, reps, deltaKg: 0, deltaReps: 0, ...evidence, why: WHY.trim };
    const weightKg = roundLoad(last.topKg * (1 - coach.deloadPct / 100), ex, opts.unit, "down");
    return {
      kind: "deload",
      weightKg,
      reps,
      deltaKg: weightKg - last.topKg,
      deltaReps: 0,
      ...evidence,
      why: falling ? WHY.falling : grinding ? WHY.grinding : WHY.stuck,
    };
  }

  // Strength peak: compounds in sets of 3 to 5.
  if (phase === "STRENGTH_PEAK" && loaded && compound && ex.logType !== "reps_only") {
    const label = PHASE_PILL_LABEL.peak;
    if (reps > 5) {
      const weightKg = roundLoad(estimate1RM(last.topKg, reps) / (1 + 5 / 30), ex, opts.unit, "down");
      return { kind: "load", weightKg, reps: 5, deltaKg: weightKg - last.topKg, deltaReps: 5 - reps, ...evidence, why: WHY.peak, label };
    }
    if (!clean(last)) return null;
    const weightKg = roundLoad(last.topKg + step(ex, opts.unit, last.topKg), ex, opts.unit);
    const target = Math.max(3, reps);
    return { kind: "load", weightKg, reps: target, deltaKg: weightKg - last.topKg, deltaReps: target - reps, ...evidence, why: WHY.peak, label };
  }

  // Cutting: a hard session is not pushed; holding the weight is the target.
  if (phase === "CUTTING" && loaded && !clean(last) && last.avgRpe !== null && last.avgRpe >= coach.cleanRpe) {
    return { kind: "hold", weightKg: last.topKg, reps, deltaKg: 0, deltaReps: 0, ...evidence, why: WHY.hold };
  }

  if (!clean(last)) return null;
  const easy = last.fullRpe && last.avgRpe !== null && last.avgRpe <= 7;

  // Lean bulk: a clean compound adds weight at the same reps.
  if (phase === "BULKING" && loaded && compound && ex.logType !== "reps_only") {
    const weightKg = roundLoad(last.topKg + step(ex, opts.unit, last.topKg), ex, opts.unit);
    return { kind: "load", weightKg, reps, deltaKg: weightKg - last.topKg, deltaReps: 0, ...evidence, why: WHY.surplus, label: PHASE_PILL_LABEL.surplus };
  }

  if (!loaded || ex.logType === "reps_only") {
    const add = easy ? 2 : 1;
    return { kind: "reps", weightKg: last.topKg !== 0 ? last.topKg : null, reps: reps + add, deltaKg: 0, deltaReps: add, ...evidence, why: WHY.clean };
  }

  const lowerCompound =
    (ex.equipment === "barbell" || ex.equipment === "smith_machine" || ex.equipment === "machine") &&
    ex.primaryMuscles.some((m) => LOWER.has(m));
  if (lowerCompound) {
    const jump = opts.unit === "lbs" ? lbsToKg(easy ? 10 : 5) : easy ? 5 : 2.5;
    const weightKg = roundLoad(last.topKg + jump, ex, opts.unit);
    return { kind: "load", weightKg, reps, deltaKg: weightKg - last.topKg, deltaReps: 0, ...evidence, why: WHY.clean };
  }

  if (reps < coach.repCeiling) {
    const add = Math.min(easy ? 2 : 1, coach.repCeiling - reps);
    return { kind: "reps", weightKg: last.topKg, reps: reps + add, deltaKg: 0, deltaReps: add, ...evidence, why: WHY.clean };
  }
  const weightKg = roundLoad(last.topKg + step(ex, opts.unit, last.topKg), ex, opts.unit);
  return {
    kind: "load",
    weightKg,
    reps: coach.repFloor,
    deltaKg: weightKg - last.topKg,
    deltaReps: coach.repFloor - reps,
    ...evidence,
    why: WHY.top,
  };
}

/** Confidence in the supporting log, not a predicted probability of completing a lift. */
export function coachConfidence(s: OverloadSuggestion) {
  const days = new Set(s.history.map(h => new Date(h.startedAt).toDateString()));
  if (s.kind === "comeback") return { level: "Limited confidence", reason: "Your last session was before the break." };
  if (days.size < 2) return { level: "Limited confidence", reason: "Only one training day to compare." };
  if (s.history.some(h => h.adjusted)) return { level: "Limited confidence", reason: "Some sessions were shortened or adjusted." };
  if (s.history.some(h => Math.sign(h.topKg) !== Math.sign(s.last.topKg))) {
    return { level: "Limited confidence", reason: "The loading method changed between sessions." };
  }
  if (days.size < 3) return { level: "Moderate confidence", reason: "Two training days to compare." };
  if (!s.history.every(h => h.fullRpe)) return { level: "Moderate confidence", reason: "Some work sets have no RPE." };
  if ((s.kind === "load" || s.kind === "reps") && s.history.every(clean)) {
    return { level: "High confidence", reason: "Three consistent training days with RPE on every work set." };
  }
  return { level: "Moderate confidence", reason: "Three training days with mixed results." };
}
