---
name: abot-regression-testing
description: Use for ABOT QA, test plans, bug reproduction, regression checks and pre-release validation across workout flows.
---

# ABOT Regression Testing

Use git status and the diff to define affected flows. Start with a failing case where practical. Read playwright.config.ts and e2e/helpers.ts. Use playwright-best-practices for stable locators, isolated state and observable assertions.

Run npm test, npm run lint and npm run build for app changes. Select Playwright specs by impact. Workout changes include session-actions and gym-floor, progression includes coaching and locations, time budgets include routines and templates, recovery includes backup, sharing includes share and streak. Example command: npm run e2e -- e2e/routines.spec.ts e2e/templates.spec.ts --workers=2. Reuse port 3100 only after confirming the server serves the tested build.

Use synthetic data and isolated browser contexts. Keep live sync tests separate. Verify persistence after reload and negative cases alongside the happy path. Inspect the first failure before rerunning. Record commands, counts, retries, skipped coverage and platform limits. Do not weaken assertions to obtain a pass.
