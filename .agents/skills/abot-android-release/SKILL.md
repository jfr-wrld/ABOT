---
name: abot-android-release
description: Use for ABOT Capacitor builds, Android packaging, GitHub releases, update checks and APK deployment verification.
---

# ABOT Android Release

Read capacitor.config.ts, .github/workflows/android.yml, android/app/build.gradle and src/lib/app-update.ts. Check Node 22, JDK 21, the lockfile and working tree. Use capacitor-best-practices for native changes and github-actions-hardening for workflow edits. Use npm run build:android when validating bundled assets and inspect generated diffs. Never regenerate or expose the signing key.

For an authorized release, match the intended SHA to the workflow run and abot-N tag. Check APK asset availability and build number against the installed version. Distinguish web success, APK publication, signing verification and actual installation. Do not publish or approve deployment from a review request.

For updater bugs, test primary release discovery, 403/429, offline, fallback redirect validation, older versions and wrong repositories with src/lib/app-update.test.ts. Verify the APK download begins only after explicit user action. Report evidence and any unverified stage.
