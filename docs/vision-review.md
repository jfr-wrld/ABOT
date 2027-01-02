# Optional AI Coach review

Recording, pose detection, rep counts, timing and replay work on-device. Cloud review requires sign-in, a local preview and an explicit tap on Send. Only the three preview JPEGs, exercise ID and language go to the providers. ABOT keeps the video and measurements local to the review flow.

## Deployment order

1. Set `MISTRAL_API_KEY` and `ZAI_API_KEY` in the intended Supabase project's Edge Function secrets. Keep both out of client builds, Git and logs. Mistral usage can be billable. Check the account's [usage](https://admin.mistral.ai/organization/usage) and spending limits before rollout.
2. Deploy `supabase functions deploy vision-review` **before** releasing the web client or APK. The old server rejects the new consent value. Gateway JWT checks are disabled for preflight. The handler checks the bearer token with Supabase Auth and rejects anonymous users.
3. Verify a synthetic clip with a signed-in test account. Preview and cancel without uploading, reopen and send. Confirm the three images, exercise ID, language and consent value. Check that local rep editing remains available after a cloud failure.
4. Removing the Mistral secret routes requests directly to Z.ai. Removing both disables review (503). Legacy clients require the Z.ai key. The per-worker guard blocks concurrent requests per user and enforces ten seconds after completion. It does not enforce a global spending limit.

## Routing

- With `consent: "mistral-zai-v1"`, call Mistral `POST /v1/conversations` using `mistral-medium-2604`, `store: false` and a 320-token output cap. With both keys present, allow six seconds for Mistral. On a provider error, network timeout or unusable observation, try Z.ai `glm-4.6v-flash` once with the same images. Both requests share a 25-second deadline. A single configured provider gets the full deadline.
- Legacy clients send `consent: true` with measurements. Only Z.ai may receive those images. The server discards the measurements after validation.
- Authentication failures, invalid input, cooldowns and observed client cancellations do not trigger fallback. Closing the review cannot recall images already sent. If both services fail, keep the local review and wait for another explicit tap.
- The server returns a temporary observation and a localized replay cue. Unknown cue codes map to a framing check. No cloud output changes sets or certifies form. The handler never forwards login credentials or persists images or replies. Keep body logging disabled. Each provider controls its own processing and retention.
