---
name: abot-workout-engine
description: Use when changing ABOT set entry, exercise substitution, supersets, volume, personal records, or workout history.
---

# ABOT Workout Engine

Trace the action from ExerciseCard and SetRow to src/store/useWorkoutStore.ts, then src/lib/calc.ts. Check the exercise definition and src/data/bodyweight-load.ts before changing arithmetic. Preserve captured loadMode and bodyLoadKg on old sets. Keep assistance negative in storage and avoid applying today's weigh-in to past sessions.

Check total weight including the bar (40 kg × 8 gives 320 kg), paired dumbbells (15 kg per hand × 10 gives 300 kg) and unilateral work (total held for one side × reps per side × two). Keep warm-ups separate from work. Verify PR eligibility independently of volume.

For history, exercise repeated blocks, gym-specific machines and switching exercises. Compare previousFor and historyForBlock with the live capsule. After a mid-session swap, reopen the completed session and verify 620 kg for the two examples combined. Only explicit correction can relabel completed work.

Run relevant calc and useWorkoutStore tests plus e2e/session-actions.spec.ts and e2e/locations.spec.ts. Report inputs, expected and observed values.
