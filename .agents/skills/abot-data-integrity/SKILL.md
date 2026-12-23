---
name: abot-data-integrity
description: Use when changing ABOT IndexedDB persistence, import, restore, Supabase sync, conflicts, migrations or account boundaries.
---

# ABOT Data Integrity

Trace the write through src/store/persistence.ts, src/data/normalize.ts, src/data/backup.ts and the affected repository or sync client. Identify which store wins conflicts and how deletes propagate. Check persisted kg, timestamps, paused time and exercise IDs after restart.

Use disposable local records. Compare snapshots before and after offline edits, reconnect and a second sync. Exercise cancel, merge and replace with missing, valid and damaged active sessions. Verify merge preserves local active work, cancel leaves storage unchanged and a damaged session triggers a warning.

For database changes read supabase-postgres-best-practices. Verify ownership policies using authorized test fixtures. Keep credentials, personal data and production records out of artifacts. Never use a live wipe to test recovery. Run src/data/backup.test.ts and relevant isolated tests. Report untested live or cross-device behavior separately.
