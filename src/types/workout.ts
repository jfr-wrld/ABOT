/**
 * Core domain model for the gym progress tracker.
 *
 * Design notes
 * - Weights are ALWAYS stored in kilograms. The UI converts to/from lbs
 *   based on the user's `WeightUnit` preference, so analytics never have
 *   to deal with mixed units.
 * - Every entity has a string `id` (nanoid-style). Sessions reference
 *   exercises by id so renaming an exercise never breaks history.
 * - `RoutineExercise` holds *planned* sets; `SessionExercise` holds the
 *   sets that were actually performed. They share the same `SetType`.
 */

import { DEFAULT_ACCENT } from "@/lib/accent";
import { DEFAULT_ENTITLEMENT, type EntitlementState } from "@/lib/entitlements";
import type { ActivePhaseConfig } from "@/lib/phase-engine";
import type { TrainingPlan } from "@/lib/training-plan";

export type WeightUnit = "kg" | "lbs";

export type MuscleGroup =
  | "chest"
  | "back"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "forearms"
  | "abs"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "calves"
  | "traps"
  | "lats"
  | "lower_back"
  | "adductors"
  | "abductors"
  | "neck"
  | "full_body"
  | "cardio";

export type Equipment =
  | "barbell"
  | "dumbbell"
  | "machine"
  | "smith_machine"
  | "cable"
  | "bodyweight"
  | "kettlebell"
  | "band"
  | "other";

/**
 * How the typed weight maps to volume:
 * total      the number is the whole load (barbell, machine, cable)
 * per_hand   the number is one dumbbell; volume counts both hands (x2)
 * unilateral one side at a time; the number and reps are per side, volume counts both sides (x2)
 */
export type LoadMode = "total" | "per_hand" | "unilateral";

/** Which inputs a set row shows. */
export type LogType = "weight_reps" | "reps_only" | "duration" | "distance_duration";

/** W = warm-up (yellow), N = normal (default), D = drop set (purple), F = failure (red). */
export type SetType = "warmup" | "normal" | "dropset" | "failure";

export type ExerciseCategory = "compound" | "isolation" | "cardio" | "mobility";

export interface ExerciseMedia {
  /** Image frames (start, end) or a looping .mp4/.webm/.gif. */
  motionUrls?: string[];
  youtubeId?: string;
  youtubeStart?: number;
  youtubeEnd?: number;
  tiktokUrl?: string;
  /** Pasted by the user: YouTube, Shorts, TikTok or a direct video file. */
  customVideoUrl?: string;
}

export interface Exercise {
  id: string;
  name: string;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  category: ExerciseCategory;
  /** Bodyweight movements: the weight input is optional added load (weighted pull-up). */
  isBodyweight?: boolean;
  loadMode: LoadMode;
  legacyLoadMode?: LoadMode;
  defaultAssisted?: boolean;
  loadRulesVersion?: number;
  logType: LogType;
  /** Machine and cable loads differ between gyms, so records are kept per location. */
  isMachineDependent: boolean;
  instructions: string[];
  formCues: string[];
  media: ExerciseMedia;
  /** free-exercise-db id when the exercise came from that dataset. */
  sourceId?: string;
  /** Set when the user created it, so we can let them edit/delete it. */
  isCustom?: boolean;
  /** Downloaded from the full catalog on demand. */
  isCatalog?: boolean;
  notes?: string;
}

/** What a create/edit form supplies; derived fields are filled by normalizeExercise. */
export type ExerciseDraft = Pick<Exercise, "name" | "primaryMuscles" | "secondaryMuscles" | "equipment" | "isBodyweight"> &
  Partial<Pick<Exercise, "loadMode" | "logType" | "isMachineDependent" | "category" | "instructions" | "formCues" | "media">>;

/** A single performed set inside an active or finished workout. */
export interface WorkoutSet {
  /** Confirmed timing and range measurements only. No frames, landmarks or camera metadata. */
  vision?: import("@/lib/vision/analysis").VisionResult;
  id: string;
  type: SetType;
  /** kg; `null` while the input is empty. */
  weightKg: number | null;
  reps: number | null;
  /** Rate of perceived exertion, 6–10 in 0.5 steps. */
  rpe: number | null;
  completed: boolean;
  completedAt?: number;
  durationSec?: number | null;
  distanceM?: number | null;
  /**
   * Bodyweight exercises: the share of body weight moved, in kg, taken when the set was ticked
   * (body weight then × the exercise's factor), so a later weigh-in never rewrites history.
   * The set's load is this plus `weightKg`, which is added load, or assistance when negative.
   */
  bodyLoadKg?: number;
  /** Load convention captured on completion; later exercise edits cannot change tonnage. */
  loadMode?: LoadMode;
}

export interface SessionExercise {
  /** Source routine row, independent of live order. Null for additions, absent in older sessions. */
  routineBlockId?: string | null;
  /** Original order for visits logged before block IDs were available. */
  routineOrder?: number;
  coachSetAdjusted?: boolean;
  adaptiveRest?: boolean;
  id: string;
  exerciseId: string;
  sets: WorkoutSet[];
  /** Rest timer length (seconds) applied after each completed set. */
  restSeconds: number;
  notes?: string;
  supersetId?: string;
  deferredFrom?: number;
  /** Grip, stance or angle chosen for this workout (a key from data/variations.ts). */
  variation?: string;
  /** Bodyweight exercises: the weight column is assistance (a band or machine), stored negative. */
  assisted?: boolean;
  /** The routine's rep range for this exercise ([8, 12]), shown under its name while logging. */
  repRange?: [number, number];
}

export type SessionStatus = "active" | "completed" | "discarded";

export interface WorkoutSession {
  /** Absent on legacy sessions. An empty snapshot means no applicable goal at finish. */
  goalsAtFinish?: Record<string, number>;
  id: string;
  name: string;
  /** Routine this session was started from, if any. */
  routineId?: string;
  adaptedRoutine?: boolean;
  homeSetup?: { bench: boolean; dumbbells: boolean; wall?: boolean; chair?: boolean };
  timeBudgetMin?: 15 | 20 | 30 | 45;
  /** Gym the workout was done at; drives per-location records for machine exercises. */
  locationId?: string;
  startedAt: number;
  finishedAt?: number;
  /** Set while the workout is paused; the clock stops until it is resumed. */
  pausedAt?: number;
  /** Total time spent paused so far, left out of the duration. */
  pausedMs?: number;
  status: SessionStatus;
  exercises: SessionExercise[];
  notes?: string;
}

/** Planned set inside a routine template. */
export interface RoutineSet {
  id: string;
  type: SetType;
  targetWeightKg: number | null;
  targetReps: number | null;
  /** Top of a rep range ("8-12"): targetReps is the bottom. Absent for a single number. */
  targetRepsMax?: number | null;
}

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  sets: RoutineSet[];
  restSeconds: number;
  notes?: string;
  supersetId?: string;
  variation?: string;
}

export interface Routine {
  id: string;
  name: string;
  /** Free-form grouping label, e.g. "Push / Pull / Legs", "Upper / Lower". */
  folder?: string;
  exercises: RoutineExercise[];
  createdAt: number;
  updatedAt: number;
}

export interface GymLocation {
  id: string;
  name: string;
  barWeightKg: number;
  /** Confirmed empty equipment load by exercise ID, in kg. */
  availableEquipment?: Equipment[];
  startingKg?: Record<string, number>;
  /** Plate sizes available, heaviest first. */
  plateInventoryKg: number[];
  isDefault: boolean;
  /** Where the gym is, if pinned in Settings: lets ABOT pick it when a workout starts there. */
  lat?: number;
  lng?: number;
  /** What the gym's bars and plates are marked in. Values above stay in kg; absent means kg. */
  equipmentUnit?: WeightUnit;
  /**
   * Pairs of each plate size the gym has, keyed by the size in grams ("20000" for 20 kg). A
   * size missing here has enough for any load.
   */
  platePairs?: Record<string, number>;
}

/* ------------------------------------------------------------------ */
/* Derived / analytics types                                           */
/* ------------------------------------------------------------------ */

export type PRKind = "heaviest_weight" | "best_1rm" | "best_set_volume";

export interface PersonalRecord {
  kind: PRKind;
  exerciseId: string;
  value: number;
  weightKg: number;
  reps: number;
  sessionId: string;
  setId: string;
  achievedAt: number;
}

export interface ExerciseHistoryPoint {
  sessionId: string;
  date: number;
  bestSetWeightKg: number;
  bestSetReps: number;
  estimated1RM: number;
  volumeKg: number;
}

export interface UserSettings {
  weightUnit: WeightUnit;
  defaultRestSeconds: number;
  /** Play a sound / vibrate when the rest timer hits zero. */
  restTimerAlert: boolean;
  firstDayOfWeek: 0 | 1; // Sunday | Monday
  activeLocationId: string | null;
  /** Profile, all optional: "" / null mean not filled in. Bodyweight in kg like every weight. */
  profileName: string;
  /** Social handle without the "@", shown on shared story cards; "" when not set. */
  profileHandle: string;
  /** Current bodyweight: the latest log entry, or a value typed before the log existed. */
  bodyweightKg: number | null;
  heightCm: number | null;
  /** Square JPEG data URL (256px), made on the device from a picked photo. */
  profilePhoto: string | null;
  /**
   * The Profile header behind the photo: null for the training skyline, "preset:<id>" for one of
   * the drawn covers (components/profile/coverPresets), or a 960x320 JPEG data URL.
   */
  profileCover: string | null;
  /** Starred exercises (ids), listed first in the library and the picker. At most 200. */
  favoriteExercises: string[];
  /** For the calorie formula in a body phase; asked once, then filled in. */
  birthYear: number | null;
  biologicalSex: "male" | "female" | null;
  /** Foods the lifter saved from Quick add, numbers for one portion. At most 100. */
  myFoods: MyFood[];
  /** "auto" follows the phone: Indonesian when its language is Indonesian, else English. */
  language: AppLanguage;
  /** "system" follows the phone's light or dark mode. */
  theme: AppTheme;
  /** Glass and motion: "auto" picks light effects on modest phones (lib/effects). */
  visualEffects: VisualEffects;
  /** The primary colour, #rrggbb; Graphite by default (lib/accent). */
  accentColor: string;
  /** Raised 3D buttons and cards, or flat ones. */
  componentStyle: ComponentStyle;
  /** The logo, in the app and as the phone's launcher icon (lib/app-icons). */
  appIcon: AppIconId;
  /** Tick, latch and PR sounds with matching vibration on taps (Phase 2 tactile feedback). */
  tapFeedback: boolean;
  checkIn: import("@/lib/check-in").CheckIn | null;
  exerciseGoals: Record<string, number>;
  weeklyGoal: number;
  showRecent: boolean;
  reduceMotion: boolean;
  tapVibration: boolean;

  /** Send each finished workout to Health Connect (Android app). */
  healthAutoSync: boolean;
  /** Last night's sleep from Health Connect; scales the recovery map. */
  lastSleep: { minutes: number; endAt: number } | null;
  /** ABOT Pro tier, founder pass and the monetization simulator (lib/entitlements). */
  entitlement: EntitlementState;
  /** Cut, lean bulk, recomp or strength peak, with its targets (lib/phase-engine); null for none. */
  bodyPhase: ActivePhaseConfig | null;
  /** The week set up at install or from Home (lib/training-plan); null before any. */
  trainingPlan: TrainingPlan | null;
}

export type AppLanguage = "auto" | "en" | "id";
export type AppTheme = "system" | "dark" | "light";
export type VisualEffects = "auto" | "full" | "lite";
export type ComponentStyle = "3d" | "flat";
export const APP_ICON_IDS = ["classic", "inverse", "night", "paper", "ocean", "ember"] as const;
export type AppIconId = (typeof APP_ICON_IDS)[number];

/** One weigh-in per local calendar day; `id` is that day as "YYYY-MM-DD". */
export interface BodyweightEntry {
  id: string;
  date: number;
  weightKg: number;
  /** Optional measurements taken with the weigh-in. */
  bodyFatPercent?: number;
  waistCm?: number;
}

/**
 * One thing eaten: a food from the guide at a weight, or a quick entry of calories and macros
 * (foodId null). Values are stored, not recomputed, so a later change to the guide does not
 * rewrite what was logged.
 */
export interface FoodLogEntry {
  id: string;
  /** Local day, "YYYY-MM-DD". */
  day: string;
  at: number;
  meal: "breakfast" | "lunch" | "pre" | "post" | "dinner" | "snack";
  foodId: string | null;
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Set on a glass of water: the log is where water is counted too (0 kcal, no grams). */
  waterMl?: number;
}

/** A food the lifter entered once and keeps: one portion's calories and macros. */
export interface MyFood {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export const PROFILE_LIMITS = {
  nameMax: 40,
  handleMax: 30,
  bodyweightKg: [20, 400],
  heightCm: [100, 250],
  /** Characters in the photo data URL; a 256px JPEG is about 20-40k. */
  photoMax: 300_000,
  /** Characters in the cover data URL; a 960x320 JPEG is about 60-120k. */
  coverMax: 200_000,
} as const;

export const DEFAULT_SETTINGS: UserSettings = {
  weightUnit: "kg",
  defaultRestSeconds: 90,
  restTimerAlert: true,
  firstDayOfWeek: 1,
  activeLocationId: null,
  profileName: "",
  profileHandle: "",
  language: "auto",
  theme: "system",
  visualEffects: "auto",
  accentColor: DEFAULT_ACCENT,
  componentStyle: "3d",
  appIcon: "night",
  tapFeedback: true,
  checkIn: null,
  exerciseGoals: {},
  weeklyGoal: 0,
  showRecent: true,
  reduceMotion: false,
  tapVibration: true,

  healthAutoSync: false,
  lastSleep: null,
  entitlement: DEFAULT_ENTITLEMENT,
  bodyPhase: null,
  bodyweightKg: null,
  heightCm: null,
  profilePhoto: null,
  profileCover: null,
  favoriteExercises: [],
  birthYear: null,
  biologicalSex: null,
  myFoods: [],
  trainingPlan: null,
};

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: "Chest",
  back: "Back",
  shoulders: "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  abs: "Abs",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
  traps: "Traps",
  lats: "Lats",
  adductors: "Adductors",
  abductors: "Abductors",
  neck: "Neck",
  lower_back: "Lower Back",
  full_body: "Full Body",
  cardio: "Cardio",
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbell",
  machine: "Machine",
  smith_machine: "Smith Machine",
  cable: "Cable",
  bodyweight: "Bodyweight",
  kettlebell: "Kettlebell",
  band: "Band",
  other: "Other",
};

export const SET_TYPE_META: Record<
  SetType,
  { short: string; label: string; colorClass: string }
> = {
  warmup: { short: "W", label: "Warm-up", colorClass: "text-yellow-400" },
  normal: { short: "", label: "Normal", colorClass: "text-zinc-300" },
  dropset: { short: "D", label: "Drop set", colorClass: "text-purple-400" },
  failure: { short: "F", label: "Failure", colorClass: "text-red-400" },
};

/** "Chest" or "Back / Glutes": the primary muscles as one display string. */
export function primaryMusclesLabel(e: Pick<Exercise, "primaryMuscles">): string {
  return e.primaryMuscles.map((m) => MUSCLE_GROUP_LABELS[m]).join(" / ");
}
