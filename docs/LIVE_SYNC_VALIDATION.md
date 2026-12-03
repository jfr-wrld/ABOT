# Local Supabase and live sync verification — 2026-12-03

## Setup

The ignored .env.local now contains the existing ABOT Supabase URL and its public
publishable key in NEXT_PUBLIC_SUPABASE_ANON_KEY. No service-role or secret key is
used by the browser. Local development runs at http://localhost:3000 on Node 22.
The licence public key remains unset; signed PRO verification is outside this check.

## OAuth redirect correction

Google was already enabled on the existing ABOT project. The first local login
returned to the production Site URL because localhost was absent from Auth's
additional_redirect_urls. Added only http://localhost:3000/settings, preserving
all six existing Android, Vercel and production redirect patterns. The CLI preview
showed exactly one managed property changing; push reported one property updated.
The production Site URL and all undeclared settings were left unchanged.

## Live observations

- Repeated login from localhost returned to localhost/settings and completed its
  code exchange. An existing Google session completed sign-in without manual entry.
- Backup & Sync displayed the signed-in account and "Backed up just now".
- Existing routines downloaded into the local app.
- Created one empty routine named "ABOT Sync QA 2026-12-03" locally and ran Sync now.
- Signed into the production website with the same account. The website has
  separate origin storage from localhost. After sync, the same routine appeared
  with the same record ID: 9bb76d96-ab82-433e-a43c-55b6dc16be8f.
- Renamed only that test routine on the website to
  "ABOT Sync QA 2026-12-03 VERIFIED" and synced again.
- Reloaded localhost, ran Sync now, and verified the renamed routine appeared.

This verifies Google login, authenticated cloud pull, local-to-cloud create and
cloud-to-local update across two browser origins using the live project.
The test routine remains in the account as explicit verification evidence.
No real workout was created, edited or deleted for the test.

## Limits

This does not verify physical-device Android OAuth, offline conflict resolution,
account switching, deletion propagation, payment, or signed licences. The earlier
mocked browser-suite cloud cases are separate from these live observations.
