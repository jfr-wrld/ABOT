# Per-set history regression — 7 December 2026

Fixed the workout shortcut bar and Add set to prefer the matching set from the latest completed workout for the same exercise. Warm-ups and working sets match separately. Machine history respects the active gym. Explicit current values remain unchanged; when no matching historical row exists, the existing same-exercise fallback remains available.

The shortcut bar previously used an earlier set from the current workout, while logger rows already used historical set positions. Add set also preferred the current exercise's last entered values over a matching historical row. No cross-exercise source lookup was found: the regression now explicitly verifies that the next exercise starts from its own history, and has no fallback from the previous exercise when its own history is absent.

Validation:

- Three new unit regressions failed before the implementation and passed afterward.
- Full Vitest suite: 113 files, 796 tests passed.
- Full ESLint run and production build passed; build used Node 22 through npm exec.
- Playwright: both island specs passed on an isolated browser context against the new production build on port 3100. Historical Bench sets 40×12, 50×10, 60×8 were logged in order, followed by Squat's own first set 70×12; the next Squat suggestion was 80×10. Stored first-set weight and reps were checked in the workout UI.
- Initial browser setup attempts failed on font network access and a Turbopack port restriction. Direct build/server/browser execution using the documented Node 22 runtime resolved these environment issues.

No migration of existing workout data; no cloud writes. This change does not fix the separate exercise metadata/load-calculation findings in WORKOUT_LOAD_AUDIT.md.
