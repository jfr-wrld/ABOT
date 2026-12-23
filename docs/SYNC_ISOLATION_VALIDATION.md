# Sync resilience and account isolation

Date: 2026-12-03. Local branch: `codex/continue-abot`.

## Verified automatically

- PostgreSQL 17 disposable container: `scripts/check-supabase-schema.sh` passed all
  schema checks, including RLS read/write isolation, anonymous restrictions and RPC
  checks. This tests repository migrations, not the deployed database policies.
- Sync engine, adapter, repository contract and callback regression: 43 tests passed.
  Coverage includes conflict retention, tombstones, rejected pushes, pagination and
  preserving pending changes for retry.
- Full unit suite: 793 tests passed in 113 files.
- Mocked cloud browser suite (`e2e/sync.spec.ts`, `e2e/admin.spec.ts`): 8 passed;
  4 local-only admin tests skipped intentionally. Verified account-switch consent,
  upload/pull, sign-out retaining local data, retry UI and OAuth return navigation.
- ESLint passed.

## Fixes from this check

The browser suites now resolve `.env.local` as well as `.env`, using Next's environment
loader. Cloud tests use a dummy URL/key with intercepted responses.

Another startup consumer can instantiate Supabase before sync starts. Its SDK can
finish OAuth and remove the callback code before sync checks the URL. The client now
retains that callback indicator until sync consumes it, preserving the return-to-page
navigation and success notice. A unit regression verifies one-time consumption; the
previously failing browser callback test passes.

## Live account test preparation

Added and read back two allowed callback URLs on the existing Supabase project:
`http://127.0.0.1:3000/settings` and `http://localhost:3001/settings`.
Existing redirects were retained. No other declared configuration changed.

The owner confirmed two Google test accounts are available and will authenticate
manually. Use separate origins for independent ABOT storage, and explicitly select
the test accounts because an existing Google session can otherwise select a personal
account automatically.

## Remaining checks

- Live sign-in and bidirectional UI marker isolation passed on 2026-12-07; see below.
- Live offline/reconnect behavior and conflict recovery.
- Direct API checks for `abot_records` and `upsert_if_newer` passed separately on
  2026-12-07 (below). Other tables/functions and same-origin account-switch isolation
  were not covered by that live API run.

Earlier same-account, bidirectional live sync evidence remains in
`LIVE_SYNC_VALIDATION.md`.

## Live progress

The owner explicitly confirmed the existing signed-in account is a test account.
Account A uses `http://localhost:3001`. Created the empty routine
`ABOT QA Isolation A 2026-12-03` (ID `503b000b-4213-4db3-9f8d-7a3fba2d848b`).
The UI reported `Backed up just now` after creation. Existing workout data was not
edited. Account B authentication and cross-account checks remain pending.

For account B, use `http://127.0.0.1:3000`. The Next dev server blocked resources
from this alternate origin, so it was replaced with the same production build
served locally using `next start` on port 3000; port 3001 also uses that build.

The owner reported Google skipped account selection. Both web and native OAuth
requests now send `prompt=select_account`, per Google's OpenID Connect parameter
documentation. A browser regression intercepts the authorization request and
verifies the provider, prompt and callback URL. All 8 sync browser tests and lint
passed after this change. Actual Google chooser display remains to be verified.

2026-12-07: resumed both local servers. The previous B origin (`127.0.0.1:3000`)
was signed out but retained A's routines, including the isolation marker. This is
not evidence of cross-account server leakage: B has not yet been verified signed
in. Use a fresh origin `http://127.0.0.1:3001` for B; added its exact `/settings`
callback while retaining all existing redirects. Do not upload A's retained local
data into B.

## Live two-account isolation result — 2026-12-07

Google's account chooser visibly displayed both the existing account and
`Gunakan akun lain`. The owner completed B's login manually.

| Check | Account A | Account B |
| --- | --- | --- |
| UI identity | Account A | Account B |
| Origin | `http://localhost:3001` | `http://127.0.0.1:3001` |
| Own marker | `ABOT QA Isolation A 2026-12-03` | `ABOT QA Isolation B 2026-12-07` |
| Own marker ID | `503b000b-4213-4db3-9f8d-7a3fba2d848b` | `e5e2c981-082f-412e-a99c-53f248b1e7d3` |
| Sync UI | `Backed up just now` | `Backed up just now` |
| Other account's marker in routines | Absent | Absent |
| Direct edit URL with other marker's ID | `Routine not found` | `Routine not found` |
| Reload own edit URL | Correct own marker visible | Correct own marker visible |

B's origin had shown `No routines yet` before authentication. After sign-in it
loaded existing routines whose names/IDs overlap A's older routines, but neither
of A's QA markers was present. The provenance of the older overlapping records
was not investigated; overlap alone does not establish a leak. The distinct QA
markers above were used for the isolation check.

Result: the observed application sync/UI paths kept the two QA records separated
in both directions. This does not establish adversarial server-side API read/write
denial, full table coverage, or isolation when switching accounts in the same local
storage. Those require separate checks. The local PostgreSQL RLS tests are separate
evidence. Existing workouts were not modified; both QA markers remain for review.

## Direct live API/RLS verification — 2026-12-07

Result: **27/27 assertions passed**, with all six account/fixture-ID cleanup checks
confirming absence. Machine-readable evidence:
[`validation/live-rls-2026-12-07.json`](validation/live-rls-2026-12-07.json).

Authenticated two dedicated harness sessions using Google OAuth PKCE, verified
each identity through Supabase `/auth/v1/user`, and confirmed distinct user IDs.
Used the public publishable key and each user's bearer token, never a service-role
key. Tokens stayed in process memory; no browser token extraction or credential
logging was used. The harness was stopped after completion and the app server on
port 3000 restored. OAuth mechanism reference:
[Supabase PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow).

The harness issued direct HTTPS requests to the live project's REST/RPC endpoints,
not mocked responses or role simulation. It generated random IDs for disposable
`kind=routine` rows and restricted every read/delete/update to those fixture IDs.
Existing routines, workouts, payment data and entitlements were not targeted.

| Boundary checked | Result in both directions |
| --- | --- |
| Own RPC insert and own SELECT (positive controls) | HTTP 200, own row present |
| SELECT foreign fixture by ID, with/without explicit owner filter | HTTP 200, empty array |
| PATCH foreign fixture | HTTP 403, PostgreSQL `42501` |
| DELETE foreign fixture | HTTP 200, empty array; owner's row remained |
| Direct INSERT claiming the other user's ID | HTTP 403, PostgreSQL `42501` |
| RPC with foreign `user_id` and the same record ID | Only a caller-owned copy created; owner's fixture unchanged |
| RPC tombstone with forged foreign `user_id` | Owner's fixture remained undeleted and unchanged |
| Anonymous SELECT and RPC insert | HTTP 401, PostgreSQL `42501` |
| Owner cleanup of all candidate fixture IDs | HTTP 200; subsequent SELECT empty |

Interpretation: live row visibility/delete isolation and direct write grants were
enforced for the tested rows. The security-definer RPC bound ownership to the
authenticated caller even when an explicit foreign `user_id` was supplied. A
successful HTTP 200 for a foreign DELETE does **not** mean deletion succeeded;
the returned array was empty and the owner read-back confirmed the row survived.

Scope limits: this is a focused two-account check on `abot_records` using routine
fixtures and `upsert_if_newer`. It is not an exhaustive audit of other tables,
record kinds, Storage, Edge Functions, admin roles, or every policy combination.
Physical cleanup was verified at the server; no claim is made about clients that
might have pulled a temporary fixture during the short test window. The earlier
UI QA markers were intentionally retained and are distinct from these fixtures.
