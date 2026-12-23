---
name: abot-coach-engine
description: Use when changing ABOT Coach suggestions, progression, recovery, phase rules, warm-ups or equipment-aware targets.
---

# ABOT Coach Engine

Trace suggestOverload in src/lib/progressive-overload.ts through OverloadBanner. Read phase-engine.ts, muscle-recovery.ts and tunables.ts in src/lib for active overrides. Derive the reason from the same eligible history as the target. Distinguish logged results from estimates. Avoid presenting a fatigue heuristic as a diagnosis.

Test missing history, clean top sets, misses, long breaks and active phases. Check unit conversion, assisted load signs and equipment limits using src/lib/gym-equipment.ts and src/lib/plate-calculator.ts. With a 20 kg bar and one pair of 10 kg plates, show 40 kg as an option for a 42.5 kg target. Never silently exceed a target below the empty bar.

Verify Apply respects entitlement, completed sets, warm-ups and extra-set limits. For time budgets, check src/lib/time-workout.ts and preserve rest and superset groups. Run related Vitest suites and e2e/coaching.spec.ts. Report the rule, evidence, target and actual changed sets.
