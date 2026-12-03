# Import validation — 2026-12-03

## Follow-up: upstream integration and dependency remediation

Merged origin/main through 60e7695 into codex/continue-abot without conflicts.
Updated Capacitor CLI from 8.5.3 to 8.6.3 and refreshed compatible transitive
dependencies, including cross-spawn. Audit findings dropped from 13 to one high.
The remaining package is tar 7.5.24, required by Capacitor CLI's ^7.5.3 range;
the audit reports fixes in tar 8.0.2 or later. No unsupported major override was applied.

Clean installation passed using Node 22.23.5 and npm 11.21.3. This also repaired
optional bundled dependency entries missing when older npm refreshed the lockfile.
The system npm's subsequent offline `npm ci --dry-run --ignore-scripts` passed.

- Unit tests: 112 files, 791 tests passed.
- Lint: passed.
- Production web build: passed as part of Playwright server startup.
- Browser selection: 26 of 27 initially passed; the Flat appearance assertion
  read computed CSS too early. Replaced the immediate read with Playwright's
  retrying toHaveCSS assertion. All five appearance cases passed on repeat.
  Thus all 27 selected cases passed across the runs; the full suite was not run.
- Product UI logic was not changed to address that test timing issue.
- Android export and Capacitor sync with CLI 8.6.3: passed. Signed APK/device
  validation still needs the SDK and signing setup described below.
- `npm audit --omit=dev`: zero vulnerabilities. The remaining tar finding is in
  development tooling and remains an outstanding remediation item.

The original import results below are retained as historical evidence.

Scope: imported baseline b20d152 plus onboarding documentation/configuration.
Validated with Node 22.23.5 downloaded into npm cache; system Node remains 25.2.1.
Use `nvm use` with an installed Node version manager, or run tools through
`npm exec --yes --package=node@22 -- node <tool-entrypoint>`.

| Check | Result |
| --- | --- |
| GitHub authenticated fetch | Passed; all imported commits exist in origin/main |
| npm ci | Passed; lockfile unchanged; initial missing SWC resolved |
| Unit tests on Node 22 | 110 files, 776 tests passed |
| ESLint on Node 22 | Passed |
| Production web build on Node 22 | Passed |
| Android static export on Node 22 | Passed |
| Capacitor Android sync | Passed, six plugins synchronized |
| Signed APK / device test | Not run: SDK not found at default location; JDK 21 and original signing credentials still required |
| Supabase / OAuth / payment / Vercel production | Not verified: service configuration and authenticated access not supplied |
| Git ignore checks | .env.local and supabase/.temp metadata ignored |

## Dependency audit

`npm audit` reports 13 vulnerabilities: 10 moderate, 2 high, 1 critical.
The critical package is cross-spawn; high findings include minimatch and tar.
These are dependency findings, not evidence of an exploited production application.
Review dependency paths and remediation on a dedicated change, rerun tests and builds,
and compare with the 19 commits already present upstream before upgrading.
No force upgrade was applied during import preparation.

## Browser validation

The initial smoke run could not launch because Playwright's Chromium executable was
not installed. Chromium was then installed and the selected Home, backup and
local-first specs were rerun: 10 passed, 1 skipped (27.5 seconds).
The skipped case, logging with the network cut mid-workout, was subsequently rerun
with E2E_REUSE_SERVER=1 and passed (8.7 seconds including server startup).
All 11 selected cases therefore passed across the two runs. The full browser suite was not run.

## Remaining setup

The generated .env.local is intentionally blank and runs local-only. Restore existing
cloud settings using docs/cloud-sync-setup.md and docs/payments-setup.md. Do not paste
secret keys into chat. Existing external connectors and deployment health have not
been inferred from repository documentation.

Local diagnostic logs are at /tmp/abot-import-*.log and are temporary, not release artifacts.
