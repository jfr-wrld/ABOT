import { SEED_EXERCISES } from "@/data/exercises";
import { buildStoryData, type StoryData } from "@/lib/story-data";
import { streakCardData, type StreakCardData } from "@/lib/streak-moment";
import { fuelTarget, PHASE_TYPES, type ActivePhaseConfig, type BodyPhaseType } from "@/lib/phase-engine";
import type { Exercise, WorkoutSession } from "@/types/workout";

/**
 * The promo's figures, all from the sample data the screens were captured on
 * (scripts/sample-data.mjs): Raka's Push Day of 23 November, his 15-week streak, his weekly
 * volume and his lean bulk profile. The story and streak cards and the macros are worked out by
 * the app's own code from these.
 */
const NOW = new Date(2026, 10, 23, 19, 0).getTime();
const DAY = 86_400_000;
const byId: Record<string, Exercise> = Object.fromEntries(SEED_EXERCISES.map((e) => [e.id, e]));

let n = 0;
function session(lifts: Record<string, [number, number][]>, startedAt: number, name: string): WorkoutSession {
  return {
    id: `promo-${++n}`,
    name,
    startedAt,
    finishedAt: startedAt + 45 * 60_000,
    status: "completed",
    exercises: Object.entries(lifts).map(([exerciseId, sets]) => ({
      id: `item-${++n}`,
      exerciseId,
      restSeconds: 120,
      sets: sets.map(([weightKg, reps], i) => ({ id: `set-${++n}`, type: "normal", weightKg, reps, rpe: null, completed: true, completedAt: startedAt + (i + 1) * 150_000 })),
    })),
  };
}

const PUSH = session(
  {
    "bench-press-barbell": [[80, 8], [80, 8], [80, 8], [80, 7]],
    "overhead-press-barbell": [[45, 8], [45, 8], [45, 7]],
    "incline-bench-press-dumbbell": [[32, 10], [32, 10], [32, 9]],
    "lateral-raise-dumbbell": [[18, 15], [18, 15], [18, 14]],
    "triceps-pushdown-cable": [[35, 12], [35, 12], [35, 11]],
  },
  NOW,
  "Push Day",
);

/** One Push Day a week for the 14 weeks before (a 15-week streak, as on the captured screens), a little lighter: the streak and the records. */
const EARLIER = Array.from({ length: 14 }, (_, i) =>
  session({ "bench-press-barbell": [[60 + Math.floor((13 - i) / 3) * 5, 8]], "overhead-press-barbell": [[35, 8]] }, NOW - (i + 1) * 7 * DAY, "Push Day"),
);

export const storyData: StoryData = { ...buildStoryData(PUSH, [...EARLIER, PUSH], byId, "kg"), handle: "rakalifts" };
export const streakData: StreakCardData = streakCardData([...EARLIER, PUSH], "rakalifts", NOW)!;

/** Weekly volume (kg) of the sample's 15 weeks of Push / Pull / Legs. */
export const WEEKLY_VOLUME = [21360, 21360, 21360, 22938, 22938, 22938, 24515, 24515, 24515, 26092, 26092, 26092, 27670, 27670, 27670];

/** Raka's lean bulk profile, and each phase's training-day targets at his trend weight. */
const PROFILE: ActivePhaseConfig = {
  id: "phase-sample",
  phaseType: "BULKING",
  title: "LEAN BULK // 12 WEEKS",
  startDate: "2026-10-26",
  durationWeeks: 12,
  startWeightKg: 72.4,
  targetWeightKg: 75.4,
  heightCm: 175,
  age: 27,
  biologicalSex: "male",
  activityMultiplier: 1.45,
  weeklyRatePercent: 0.35,
  isActive: true,
} as ActivePhaseConfig;
const RATE: Record<BodyPhaseType, number> = { CUTTING: -0.5, BULKING: 0.35, RECOMP: 0, STRENGTH_PEAK: 0 };

export const MACROS = PHASE_TYPES.map((phaseType) => {
  const f = fuelTarget({ ...PROFILE, phaseType, weeklyRatePercent: RATE[phaseType] }, 73.9, 300, true);
  return { phaseType, kcal: f.kcal, protein: f.proteinG, carbs: f.carbsG, fat: f.fatG };
});
