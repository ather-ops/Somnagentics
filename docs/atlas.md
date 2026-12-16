# Atlas

Atlas is an AI job discovery and alert product. This document describes the backend work in this repository. It is written to stay honest about what is implemented and tested at each phase.

## Current status

Phase 2 is implemented on this branch, with one later temporary single-recipient delivery test patch. Phase 1 added the Atlas database foundation, pure deterministic core logic, configuration seeds, and tests. Phase 2 adds:

- One consolidated Vercel function at `api/atlas.js`, routed by additive `/api/atlas` rewrites in `vercel.json`.
- A local development route in `server/dev-api.js` for the same handler.
- Magic-link sign-in, single-use verification tokens, hashed sessions, and HttpOnly cookies.
- Double opt-in with an exact consent version, an explicit opt-in endpoint, and a delivery gate for later digest code.
- Signed one-click unsubscribe tokens, a hashed token ledger, a GET confirmation page, and a POST that records unsubscribe permanently until explicit opt-in.
- Authenticated profile read and user-reviewed profile save, plus a resume-to-draft endpoint that does not save a profile by itself.
- PDF validation, server-side text extraction, strict Groq JSON-schema output, local validation and clamping, resume grounding, and a deterministic fallback.
- Data export and account deletion scoped to the server-derived session user.
- Database-backed rate limits, isolation tests, endpoint validation tests, and migration/hygiene tests.

The temporary test patch adds `POST /internal/test-message`. It sends one plain-text message to the single address in `ATLAS_TEST_RECIPIENT`, using a timing-safe internal secret, the verified Atlas user row for that address, a rate limit, a stable provider idempotency key, a working signed unsubscribe link, and `List-Unsubscribe` headers. It does not send a job digest, does not create a schedule, and does not send to any other address. This patch is for delivery testing only; it is not a production-ready multi-user digest system.

Not implemented yet: job-source refresh, live matching against a populated job index, digest delivery, six-hour job emails, Supabase Cron, test digests, frontend wiring, the advanced setup conversation, and production cutover. A verification email is sent only when an eligible user explicitly requests a sign-in link and email delivery is configured. The single-recipient test message is sent only through the protected internal endpoint. No job digest is sent by Phase 2 or by the test patch.

The source workflow export was not supplied in the earlier run. The shipped core follows the written task brief. Exact parity against every Code node remains open and must be completed before production cutover. Phase 2 identity and profile work does not depend on that export.

## Architecture

Atlas follows the Alerti pattern: a Vite and React frontend, Vercel serverless functions in `api/`, shared logic in `server/`, SQL migrations in `db/`, and `node:test` tests in `tests/`.

Implemented modules:

- `server/atlas-config.js`: weights, thresholds, vocabularies, scam patterns, trusted ATS hosts, and board-list shape.
- `server/atlas-core.js`: normalization, deduplication, verification, hard filters, scoring, selection, fallback explanations, explanation parsing, and structured-profile validation.
- `server/atlas-auth.js`: email normalization, consent, opaque and signed tokens, hashes, cookies, same-origin checks, timing-safe secret comparison, rate-limit subjects, public URL construction, digest eligibility, and session lookup.
- `server/atlas-email.js`: Resend transport, stable idempotency keys, verification and single-recipient test message construction, HTML escaping, and unsubscribe headers.
- `server/atlas-profile.js`: PDF and multipart validation, text extraction, deterministic resume facts, strict JSON schema, Groq request construction, model-output grounding, and fallback handling.
- `server/atlas-store.js`: parameterized PostgreSQL access for users, tokens, sessions, profiles, unsubscribe state, export, and deletion.
- `server/atlas-http.js`: one request dispatcher with per-route validation, configuration gates, rate limits, and safe errors.
- `api/atlas.js`: the single Vercel function entrypoint.
- `server/atlas-jobs.js`, `server/atlas-matching.js`, `server/atlas-explain.js`, `server/atlas-digest.js`: planned Phase 3 modules.

Authenticated user endpoints are scoped by the server-derived session user id. The internal single-recipient test endpoint uses an operator-configured verified user row and never accepts a client user id or recipient. No endpoint accepts a client-supplied user id as authority. Internal and browser endpoints have no CORS headers. One protected internal test endpoint exists; production cron endpoints remain Phase 3.

## Configuration

`server/atlas-config.js` holds safe defaults. `db/016_atlas_config.sql` seeds the same values as JSONB rows in `public.atlas_config`. Tests compare the two sources for drift. Changing a weight, threshold, vocabulary, scam pattern, trusted host, or board list does not require a code edit after the database is loaded.

The default timezone is `Asia/Kolkata`. The default digest cadence is every 6 hours at `00:00`, `06:00`, `12:00`, and `18:00`. Phase 3 will create and schedule per-user slots with DST-correct IANA time math. Phase 2 and the test patch do not create send slots or claim that a digest is scheduled.

Board lists are intentionally empty. Add only approved Greenhouse and Lever tokens after reviewing each source's terms and rate limits. Do not invent tokens.

## Identity and consent

Consent version: `atlas-consent-v1`.

Consent text: `Atlas may use the profile details I review and confirm to find job matches and email me job digests at my chosen schedule. I can unsubscribe or delete my data at any time. Atlas does not apply to jobs for me.`

The exact text is stored in `public.atlas_consent_texts` by `db/017_atlas_phase2_consent.sql` and mirrored in `server/atlas-auth.js`. A human must review this wording before enabling public sign-up. To change it later, add a new version and require re-consent; do not rewrite history.

Double opt-in works as follows:

1. `POST /auth/request-link` requires a valid email, `accepted: true`, and the current consent version. The address is rate limited by HMAC hashes of both client network and normalized email.
2. A single-use 15-minute opaque token is hashed into `public.atlas_email_tokens` with the consent version in count-only metadata. A plain-text verification email is sent through Resend with a stable idempotency key.
3. `GET /auth/verify` consumes the token, verifies the address, records `email_verified_at` and `consent_at`, and creates a 14-day hashed session in an HttpOnly cookie.
4. `POST /profile/confirm` requires another explicit confirmation and current consent before a reviewed profile is saved.
5. `canReceiveAtlasDigest` requires a verified address, active status, current consent, and no unsubscribe or deletion timestamp. Phase 3 and the single-recipient test endpoint call this before provider delivery.

Unverified addresses receive only the requested verification link, never job digests or test messages. Unsubscribed and deleted addresses are suppressed at sign-in request time and excluded by the delivery gate. Unsubscribe remains effective until the user explicitly opts in again.

## Endpoints

All paths are same-origin under `/api/atlas` and dispatch through `api/atlas.js`.

| Method and path | Purpose |
| --- | --- |
| `GET /health` | Small readiness response. It does not expose configuration values. |
| `POST /auth/request-link` | Rate-limited verification and sign-in link request. Requires explicit consent. |
| `GET /auth/verify?token=...` | Single-use email verification and sign-in. Redirects to the Atlas agent with a session cookie. |
| `GET /session` | Current session, safe user fields, profile, consent version, and digest eligibility. |
| `POST /logout` | Revokes the current session and clears its cookie. |
| `POST /auth/consent`, `POST /opt-in` | Explicit re-opt-in after unsubscribe. Requires a verified session. |
| `GET /profile` | Reads the authenticated user's structured profile. |
| `PATCH /profile` | Saves a user-reviewed structured profile after validation and clamping. |
| `POST /profile/resume` | Rate-limited PDF upload. Returns a draft only; it does not store the PDF or save the profile. |
| `POST /profile/confirm` | Saves a reviewed profile after explicit confirmation and current consent. |
| `GET /account/unsubscribe-link` | Creates a signed HTTPS unsubscribe link for the authenticated user. |
| `GET /unsubscribe?token=...` | Shows a no-script confirmation form. It does not change state. |
| `POST /unsubscribe` | Verifies and consumes a signed token, then records unsubscribe. Supports one-click POST links. |
| `GET /export` | Returns the authenticated user's own data without token hashes or raw resume text. |
| `POST /account/delete` | Deletes user-owned rows, scrubs the account email, and clears the cookie after exact confirmation. |
| `POST /internal/test-message` | Temporary protected endpoint that sends one plain-text test message to the single configured recipient. No client body, recipient, or user id is accepted. |

Consistent error shape: `{ "error": "Safe message." }` with no stack traces, tokens, bulk email addresses, resume text, provider payloads, or raw database errors. `GET /unsubscribe` and `POST /unsubscribe` return a minimal HTML response because they are used from email clients.

## Resume handling

Phase 2 accepts only PDF files up to 5 MB whose first five bytes are `%PDF-`. Multipart form uploads and raw `application/pdf` uploads are supported. The original PDF is never stored. Extraction reads at most the first 10 pages, caps selectable text at 20,000 characters, and uses a fixed serverless PDF parser with a capped image size. Scanned PDFs without selectable text are rejected with a safe message; no OCR is performed.

`unpdf` 3.1.0 is the one new dependency. Justification: it provides a serverless PDF.js text extractor with no native build step, which keeps the Vercel function deployable and avoids adding a general-purpose document framework.

Resume text is untrusted data. The Groq request wraps it as a JSON string, instructs the model to ignore embedded instructions, requests strict JSON-schema output, permits no tools, and uses a fixed API URL with a timeout. `validateStructuredProfile` validates and clamps every field. `groundDraftInResume` removes model-proposed facts that are not present in the resume, keeps deterministic values for experience and preferences, and falls back to a vocabulary-only draft when the model is unavailable, rejects the request, or returns invalid JSON. The model cannot send email, change a schedule, call a tool, choose a URL, or write SQL. Raw resume text, model output, file bytes, tokens, and API keys are never logged or returned.

The resume endpoint returns a draft for user review. The user-reviewed confirm endpoint is the only save path in Phase 2. Atlas never states a qualification that is not grounded in the resume and never applies to jobs for the user.

## Environment variables

All variables are listed in `.env.example`. The temporary single-recipient test patch adds `ATLAS_TEST_RECIPIENT` and uses the existing `ATLAS_SCHEDULER_SECRET`.

| Variable | Visibility | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Server only | Existing PostgreSQL connection string for Supabase. |
| `RATE_LIMIT_SECRET` | Server only | Existing secret, at least 32 characters, used for HMAC rate-limit subjects. |
| `GROQ_API_KEY` | Server only | Existing Groq API key. Optional for deterministic resume fallback. |
| `GROQ_MODEL` | Server only | Existing Alerti model setting. |
| `RESEND_API_KEY` | Server only | Existing Resend API key. |
| `ATLAS_SCHEDULER_SECRET` | Server only | Timing-safe secret for the temporary internal test endpoint; reserved for Phase 3 cron and Supabase Vault. |
| `ATLAS_TOKEN_SECRET` | Server only | Independent random 32 character or longer secret for HMAC unsubscribe tokens. |
| `ATLAS_FROM_EMAIL` | Server only | Verified Resend sender address. |
| `ATLAS_PUBLIC_BASE_URL` | Server only | HTTPS production base URL used for verification, redirect, test, and unsubscribe links. |
| `ATLAS_TEST_RECIPIENT` | Server only | Temporary single address for the one-recipient test. Leave blank in production. |
| `ATLAS_GROQ_MODEL` | Server only | Optional Atlas model override. Use a Groq model that supports strict JSON-schema output. |
| `VITE_ATLAS_API_URL` | Browser visible | Same-origin API base for Phase 4. Leave unset while the frontend remains a preview. |

Never place a server secret behind a `VITE_` prefix. Never commit real values or personal addresses. Logs contain stage names, safe categories, and counts only.

## Human setup

### Vercel

1. Confirm the project plan is Hobby or Pro and record the deployment's actual function count and duration limits. This phase adds one function, bringing the repository to nine.
2. Confirm the Vercel Node runtime is Node 22 or newer. `unpdf` was tested in this workspace on Node 22.22.3.
3. Add the server-only environment variables from `.env.example` to the appropriate Vercel environments. Redeploy after changing them.
4. Verify the sender domain in Resend and set `ATLAS_FROM_EMAIL`. The current single-recipient test assumes `RESEND_API_KEY` and a verified sender are already configured in Vercel; repeat this step for new environments.
5. Set `ATLAS_PUBLIC_BASE_URL` to the HTTPS production origin, with no path, query, fragment, userinfo, or non-default port. Email links are never derived from an untrusted `Host` header.
6. Set `ATLAS_SCHEDULER_SECRET` to a random value of at least 32 characters and keep it out of URLs, logs, and browser-visible settings.
7. Set `ATLAS_TEST_RECIPIENT` to the one address that should receive the temporary test message. Leave it blank in production.
8. Leave `VITE_ATLAS_API_URL` unset until Phase 4 wires the frontend. Do not expose server secrets with a `VITE_` prefix.
9. Confirm the two Atlas rewrites appear before the SPA catch-all and that existing Alerti API functions still resolve.

### Supabase

1. Apply migrations in order with an authorized administrator:

   ```sh
   psql "$DATABASE_URL" -f db/013_atlas_identity.sql
   psql "$DATABASE_URL" -f db/014_atlas_jobs.sql
   psql "$DATABASE_URL" -f db/015_atlas_digests.sql
   psql "$DATABASE_URL" -f db/016_atlas_config.sql
   psql "$DATABASE_URL" -f db/017_atlas_phase2_consent.sql
   ```

2. Confirm `pg_cron`, `pg_net`, and `supabase_vault` are available for Phase 3.
3. Create Vault secret `atlas_scheduler_secret` with the exact value of `ATLAS_SCHEDULER_SECRET` before Phase 3 cron work. Cron commands must reference the Vault secret, not contain a bearer token.
4. Do not grant `anon` or `authenticated` direct table access. The Vercel server role uses `DATABASE_URL` and parameterized SQL.
5. Add approved source rows to `public.atlas_sources` only after reviewing terms and rate limits.
6. Configure retention, backup, and deletion policies for personal data before enabling public sign-up.
7. Review and approve the consent text and version before enabling sign-up.

### Single-recipient test message

1. Set `ATLAS_TEST_RECIPIENT` to your own address in Vercel and redeploy.
2. Make that address an eligible Atlas user: request a sign-in link with `POST /auth/request-link`, then click the verification link. The resulting row must have `email_verified_at`, `consent_at`, `status = 'active'`, and the current consent version. If the address was unsubscribed, call `POST /auth/consent` from a verified session first.
3. Call the protected endpoint with the secret in a header, never in a URL:

   ```sh
   curl -i -X POST https://YOUR-DOMAIN/api/atlas/internal/test-message \
     -H "X-Atlas-Scheduler-Secret: $ATLAS_SCHEDULER_SECRET"
   ```

4. Check that address only. The message is plain text, says no job search or six-hour digest schedule is running, and includes a signed unsubscribe link plus `List-Unsubscribe` and `List-Unsubscribe-Post` headers. A generic 202 response does not reveal the recipient or token.
5. The endpoint is rate limited to three attempts per hour and uses an hourly provider idempotency key. Unset `ATLAS_TEST_RECIPIENT` or remove this endpoint before the production-ready multi-user build.

### Cron

Phase 3 will add a Supabase Cron migration following the Alerti pattern:

- Every 15 minutes: call `POST /api/atlas/internal/run-due-digests` with the Vault secret.
- Every 6 hours: call `POST /api/atlas/internal/refresh-jobs` with the Vault secret.
- Both endpoints will be POST only, have no CORS, compare the secret in constant time, and perform bounded work.

No Atlas cron job is created by Phase 2 or the test patch. No six-hour job email is sent by Phase 2 or the test patch.

## Security notes

- Raw magic-link, session, and unsubscribe tokens are never stored in PostgreSQL; SHA-256 hashes are. Signed unsubscribe tokens also require an HMAC check with `ATLAS_TOKEN_SECRET`.
- Session cookies are `HttpOnly`, `SameSite=Lax`, path-scoped, and `Secure` in production. No CORS headers are set.
- Every authenticated user-data query uses the session user id. Client payload fields such as `user_id` are ignored.
- The internal test endpoint compares `ATLAS_SCHEDULER_SECRET` in constant time, is POST only, has no CORS, ignores the request body, and uses only the operator-configured recipient and its verified user row.
- Rate limits store HMAC subject hashes and count-only windows, never raw IP addresses or email addresses.
- Export omits session and email-token hashes. Deletion removes profiles, slots, applications, digest items, digests, sessions, and email tokens, then replaces the account email with an opaque invalid address.
- `GET /unsubscribe` has no side effects. `POST /unsubscribe` consumes the token in a transaction and is safe for one-click email clients.
- Every future digest must include a working signed unsubscribe link plus `List-Unsubscribe` and `List-Unsubscribe-Post` headers. The temporary single-recipient test message already does this; helpers exist in `server/atlas-email.js`.
- HTML email in later phases must escape all user and job content and use only HTTPS links. The Phase 2 verification email and the test message are plain text and contain no user-generated content.
- Job-board requests in Phase 3 must use the fixed host allowlist, timeouts, response size caps, a User-Agent, and bounded batch size.
- Structured model output is never passed to a URL fetch, shell, SQL, or arbitrary tool.
- Atlas never applies to jobs on a user's behalf.

## Web smoke tests

After deployment and configuration:

```sh
curl -i https://YOUR-DOMAIN/api/atlas/health
curl -i -X POST https://YOUR-DOMAIN/api/atlas/auth/request-link \
  -H 'Content-Type: application/json' \
  -H 'Origin: https://YOUR-DOMAIN' \
  --data '{"email":"you@example.com","accepted":true,"version":"atlas-consent-v1"}'
```

The first request should return JSON with `"phase":2`. The second request requires the same-origin header, a verified Resend sender, a valid public base URL, database access, and a rate-limit secret. It returns a generic 202 response; the single-use link arrives only in the email. Do not test with a real resume or personal data until retention and deletion policies are approved. The Atlas frontend remains a preview and does not call these endpoints until Phase 4.

For the one-recipient test, see the exact `curl` command in the setup section above. Keep the scheduler secret in a header and never put it in a URL.

## Runbook

Phase 2 and the test patch have no live scheduler or digest provider calls. For sign-in, profile, and test-message incidents:

1. Check Vercel function logs for safe stage and category codes only. Do not inspect raw request bodies.
2. For configuration failures, confirm `DATABASE_URL`, `RATE_LIMIT_SECRET`, `ATLAS_TOKEN_SECRET`, `ATLAS_SCHEDULER_SECRET`, `ATLAS_TEST_RECIPIENT`, `RESEND_API_KEY`, `ATLAS_FROM_EMAIL`, and `ATLAS_PUBLIC_BASE_URL` in the correct Vercel environment, then redeploy.
3. For provider failures, confirm the Resend sender domain and message-id response. A failed sign-in or test message is never marked successful.
4. For database failures, confirm migrations 013 through 017 were applied in order and that the server role has the expected grants.
5. For repeated rate-limit responses, wait for the one-hour window or adjust the documented limits in code and tests after review.
6. For an ineligible test recipient, verify that the address is verified, active, consented to the current version, and not unsubscribed or deleted.
7. Record incidents with ids, counts, stages, and safe categories only.

## Rollback

Phase 2 adds new Atlas files and makes small additive changes to `vercel.json`, `server/dev-api.js`, `package.json`, `package-lock.json`, `.env.example`, and this document. The later test patch adds one internal endpoint, one environment variable, tests, and documentation; it adds no migration. Before migration 017 is applied, rollback is a normal revert of the relevant commits and redeploy. After migration 017 is applied, export any data that must be retained, then have an authorized administrator remove the `metadata` column and `public.atlas_consent_texts` table. Remove the remaining Atlas tables in reverse dependency order only if a full rollback is intended. Do not remove Alerti tables. Because no Atlas cron exists yet, no scheduled work needs to be paused. Unsetting `ATLAS_TEST_RECIPIENT` disables the single-recipient test endpoint with a safe configuration error.

## Testing

```sh
npm ci
node --test tests/atlas-*.test.js
npm test
./node_modules/.bin/tsc --noEmit
npm run build
```

Baseline before Phase 2, after syncing the branch with `main`: 158 tests, 158 passing, and `tsc --noEmit` exit 0. Phase 2 added 44 tests and ended at 202 full-suite tests and 87 Atlas tests. The temporary single-recipient test patch adds 10 tests. After this patch: `node --test tests/atlas-*.test.js` has 97 tests with 97 passing; `npm test` has 212 tests with 212 passing and zero failures; `./node_modules/.bin/tsc --noEmit` exits 0; `npm run build` exits 0; `git diff --check` exits 0. Atlas adds zero new failures.

The migrations were not applied to a live Supabase database in this sandbox because `DATABASE_URL` is not configured there and `psql` is not installed. A human must apply them as part of the setup checklist.
