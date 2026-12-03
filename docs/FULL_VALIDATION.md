# Full local validation — 2026-12-03

## Scope

Imported project plus upstream main through 60e7695 and the dependency fixes on
codex/continue-abot. Node 22 is used. This is local-only validation, not production
or real payment/OAuth verification.

## Findings and changes

The first full Playwright run selected 260 tests: 243 passed, 7 skipped and 10 failed
in 9.4 minutes. Failures were inspected before changes were made.

- Admin exercise creation, gym creation, rest cancellation, custom video links,
  reminders and routine changes were followed immediately by full page reloads in
  tests. The UI updates before asynchronous IndexedDB writes finish. Tests now wait
  for the expected stored rows/values before reloading; assertions still verify
  the reloaded behavior. No arbitrary sleep or automatic retry was added.
- The muscle filter test scrolled down while selecting a pill, hiding the floating
  Sort & filter button as designed. It now scrolls up before opening that control.
- RenameWorkoutSheet initialized its input using a deferred timer on opening.
  That timer could overwrite newly typed text. The form now mounts when opened,
  initializes state from the current session synchronously, and unmounts when closed.
  The input and save-button behavior are otherwise retained.

The nine affected browser suites were rerun against a fresh production build:
53 passed, one skipped, and one still failed because tagging the gym needed its
own session-write wait. After adding that wait, the final targeted case passed.
All 253 non-skipped cases therefore have passing evidence across the full run and
targeted reruns; this is not a claim of a single clean full-suite run after edits.
Unit tests remain 791 passing across 112 files, and lint passes.
Production web build and Android static export/Capacitor sync pass with the rename
fix. Signed APK and physical-device behavior are still unverified.

## Integration readiness

- Local Supabase metadata identifies an existing project named ABOT. CLI 3.1.0
  project-list commands did not return, including agent mode. These processes were
  stopped. A request to api.supabase.com returned an HTTP response, so general
  connectivity alone does not establish authenticated CLI access.
- Docker Desktop was installed but stopped. It was started successfully (daemon
  29.4.0). The attempted temporary PostgreSQL container did not progress or produce
  a result and its client process was stopped. Schema tests remain unverified.
  No production database command or migration was executed.
- Android SDK and JDK 21 were not found in the checked standard locations; Java 25
  is installed. Signed APK and physical-device checks still require the SDK/JDK
  setup and the existing release signing identity.
- The seven skipped full-suite cases cover admin server mode and six sign-in/sync
  flows requiring a Supabase-configured build. They were not counted as passing.
- Midtrans, Google OAuth and Vercel production configuration remain unverified.
- The previously recorded high-severity tar development dependency finding remains.

## Next inputs

Restore working access to the existing Supabase project and deployment accounts
through their normal sign-in interfaces. Keep secret values out of chat. Restore
the original Android signing key from secure storage; do not generate a replacement
for existing installs. Once access works, validate cloud mode and schema before
any production migration or payment test.

Local logs: /tmp/abot-full-e2e.log, /tmp/abot-full-fixed.log,
/tmp/abot-complete-unit.log, /tmp/abot-complete-lint.log.
