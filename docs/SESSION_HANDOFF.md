# ABOT session handoff

Prepared 2026-12-03 from the imported checkout, repository documentation and live Git fetch.
The full Brainstorming conversation was not available; its unfinished decisions must not be invented.

## Product and architecture

ABOT is a local-first gym progress tracker for web and Android. See README.md for
features, DESIGN.md for design rules, CLAUDE.md for product constraints and approved
integrations, and AGENTS.md for agent entry instructions. Plans live in docs/plans/.
Stack: Next.js, React, TypeScript, Zustand, Dexie, Capacitor and optional Supabase.
Weights are persisted in kg. Account-free offline operation is a core requirement.

## Git baseline

Update after import preparation: origin/main through 60e7695 was merged into
codex/continue-abot without conflicts. The 19 upstream commits described below
are now included. See the follow-up section in IMPORT_VALIDATION.md for current checks.

- Imported HEAD: b20d152 (privacy/safety fixes, logger, editor and translation polish).
- Original branch: claude/vigilant-fermat-2dcmbe.
- Preparation branch: codex/continue-abot.
- Remote uses HTTPS: https://github.com/jfr-wrld/ABOT.git; authenticated fetch succeeded.
- After fetch, all imported commits are ancestors of origin/main. The reported 389
  ahead commits were relative to the old Claude branch, not missing from GitHub.
- origin/main at inspection: 60e7695, 19 commits ahead of imported HEAD.
- Keep this import baseline for verification; review those upstream changes before
  starting feature work. No main merge or production deployment was requested here.

## Local files

Existing untracked .agents/skills directories and Claude Code Replikasi Aplikasi.png
belong to the user and were retained. They are not automatically staged or published.
Supabase CLI temporary metadata is now ignored. No credentials were copied into docs.

## Environment and access

- Local Node: 25.2.1; npm: 11.6.2. Project documents Node 22; .nvmrc pins that major.
- Local Java: 25.0.1. Android documentation requires JDK 21.
- node_modules exists. A fresh dependency install is not proof of a working deployment.
- No .env or .env.local was found at initial inspection. A blank, ignored .env.local
  was subsequently created for local-only operation; cloud credentials remain unset.
- Supabase CLI is installed. GitHub CLI was not found.
- Android SDK was not found at the usual macOS ~/Library/Android/sdk location.
- Live Supabase, Vercel, OAuth and Midtrans credentials/configuration are not verified.

## Setup references and remaining owner inputs

1. Cloud sync: docs/cloud-sync-setup.md (project URL, public anon key, OAuth redirects).
2. Payments and signed licences: docs/payments-setup.md. Server payment keys and
   LICENSE_PRIVATE_JWK belong in Supabase secrets, never NEXT_PUBLIC variables.
3. Android: docs/android.md. Restore the existing release keystore and passwords
   from the owner's secure storage; do not generate a replacement signing identity.
4. Configure Vercel environment and domain through the existing project when access
   is available. Do not create a duplicate deployment project.
5. Supply the missing Brainstorming session or its accepted next task to continue
   product work with its original decisions.

## Validation

Baseline checks and remaining failures are recorded in docs/IMPORT_VALIDATION.md.
The subsequent full-suite audit, rename fix and integration blockers are recorded
in docs/FULL_VALIDATION.md. Use that report for the latest verification status.
Supabase access and local Google login/sync were subsequently verified live:
see docs/LIVE_SYNC_VALIDATION.md for the callback change and bidirectional test.
Subsequent resilience checks and two-account test preparation are recorded in
docs/SYNC_ISOLATION_VALIDATION.md. On 2026-12-07, both Google test accounts were
verified live and bidirectional QA marker isolation passed through the application.
Direct live REST/RPC isolation checks subsequently passed 27/27 assertions on
`abot_records` and `upsert_if_newer`, with fixture cleanup verified. Other API
surfaces and live offline/conflict recovery remain unverified; see the same report.
Local test results do not establish cloud sync, payment or production health.
