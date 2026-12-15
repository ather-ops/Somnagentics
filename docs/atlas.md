# Atlas

Atlas is an AI job discovery and alert product. This document describes the backend work in this repository. It is written to stay honest about what is implemented and tested at each phase.

## Current status

Phase 1 only. This phase adds:

- Idempotent PostgreSQL migrations for Atlas identity, profiles, slots, sources, jobs, digest ledger, applications, runs, sessions, email tokens, rate limits, and runtime configuration.
- Pure deterministic logic in `server/atlas-core.js`.
- Operator-editable defaults in `server/atlas-config.js` and `db/016_atlas_config.sql`.
- Unit, edge-case, specification-fixture, and migration tests.

Not implemented yet: sign-in, email verification, resume parsing, scheduled refresh, matching against live jobs, digest delivery, unsubscribe, frontend wiring, and cutover. No email is sent by this phase. No user-facing copy should claim these features are live.

The source workflow export was not supplied in this run. The shipped core follows the written task brief. Exact parity against every Code node remains open and must be completed before production cutover.

## Architecture

Atlas follows the Alerti pattern: a Vite and React frontend, Vercel serverless functions in `api/`, shared pure logic in `server/`, SQL migrations in `db/`, and `node:test` tests in `tests/`.

Planned modules:

- `server/atlas-config.js`: weights, thresholds, vocabularies, scam patterns, trusted ATS hosts, and board-list shape.
- `server/atlas-core.js`: normalization, deduplication, verification, hard filters, scoring, selection, fallback explanations, explanation parsing, and structured-profile validation.
- `server/atlas-auth.js`: magic links, hashed sessions, consent, and isolation.
- `server/atlas-profile.js`: PDF validation, text extraction, model parsing, and user-reviewed profile save.
- `server/atlas-jobs.js`: bounded source refresh, upsert, and close logic.
- `server/atlas-matching.js`, `server/atlas-explain.js`, `server/atlas-email.js`, `server/atlas-digest.js`: per-user matching, explanations, Resend delivery, scheduling, and idempotency.
- `api/atlas.js`: one consolidated function with route dispatch, kept under the Vercel function limit.
- `vercel.json`: rewrite `/api/atlas/:path*` to the consolidated function in a later phase.

All queries that touch user data will be scoped by the server-derived authenticated user id. No endpoint will accept a client-supplied user id as authority.

## Configuration

`server/atlas-config.js` holds safe defaults. `db/016_atlas_config.sql` seeds the same values as JSONB rows in `public.atlas_config`. Tests compare the two sources for drift. Changing a weight, threshold, vocabulary, scam pattern, trusted host, or board list does not require a code edit after the database is loaded.

The default timezone is `Asia/Kolkata`. The default digest cadence is every 6 hours at `00:00`, `06:00`, `12:00`, and `18:00`. Users will be able to choose their own slots in a later phase.

Board lists are intentionally empty. Add only approved Greenhouse and Lever tokens after reviewing each source's terms and rate limits. Do not invent tokens.

## Environment variables

All new variables are listed in `.env.example`.

| Variable | Visibility | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Server only | Existing PostgreSQL connection string for Supabase. |
| `RATE_LIMIT_SECRET` | Server only | Existing secret used for HMAC rate-limit subjects. |
| `GROQ_API_KEY` | Server only | Existing Groq API key. |
| `GROQ_MODEL` | Server only | Existing Alerti model setting. |
| `RESEND_API_KEY` | Server only | Existing Resend API key. |
| `ATLAS_SCHEDULER_SECRET` | Server only | Random 32 character or longer secret for protected internal endpoints. Also stored in Supabase Vault as `atlas_scheduler_secret`. |
| `ATLAS_TOKEN_SECRET` | Server only | Independent random 32 character or longer secret for signed email and unsubscribe tokens. |
| `ATLAS_FROM_EMAIL` | Server only | Verified Resend sender address. |
| `ATLAS_PUBLIC_BASE_URL` | Server only | HTTPS production base URL used to build magic, verification, and unsubscribe links. |
| `ATLAS_GROQ_MODEL` | Server only | Optional Atlas model override. |
| `VITE_ATLAS_API_URL` | Browser visible | Same-origin API base, expected to be `/` in production. Not a secret. |

Never place a server secret behind a `VITE_` prefix. Never commit real values. Logs must contain ids and counts only, never resume text, job text in bulk, email addresses in bulk, tokens, or API keys.

## Human setup

### Vercel

1. Confirm the project plan is Hobby or Pro and record the deployment's actual function count and duration limits.
2. Add the server-only environment variables from `.env.example` to the appropriate Vercel environments. Redeploy after changing them.
3. Verify the sender domain in Resend and set `ATLAS_FROM_EMAIL`. Sending domain was supplied as `NONE` in this run, so email cannot be enabled yet.
4. Set `ATLAS_PUBLIC_BASE_URL` to the HTTPS production URL. Do not derive email links from an untrusted `Host` header.
5. Set `VITE_ATLAS_API_URL=/` when the frontend is wired in Phase 4.
6. Confirm the future `/api/atlas/:path*` rewrite does not break the existing SPA catch-all.

### Supabase

1. Apply migrations in order with an authorized administrator:

   ```sh
   psql "$DATABASE_URL" -f db/013_atlas_identity.sql
   psql "$DATABASE_URL" -f db/014_atlas_jobs.sql
   psql "$DATABASE_URL" -f db/015_atlas_digests.sql
   psql "$DATABASE_URL" -f db/016_atlas_config.sql
   ```

2. Confirm `pg_cron`, `pg_net`, and `supabase_vault` are available.
3. Create Vault secret `atlas_scheduler_secret` with the exact value of `ATLAS_SCHEDULER_SECRET`. Cron commands must reference the Vault secret, not contain a bearer token.
4. Do not grant `anon` or `authenticated` direct table access. The Vercel server role uses `DATABASE_URL` and parameterized SQL.
5. Add approved source rows to `public.atlas_sources` after reviewing terms and rate limits.
6. Configure retention, backup, and deletion policies for personal data before enabling sign-up.

### Cron

Phase 3 will add a Supabase Cron migration following the Alerti pattern:

- Every 15 minutes: call `POST /api/atlas/internal/run-due-digests` with the Vault secret.
- Every 6 hours: call `POST /api/atlas/internal/refresh-jobs` with the Vault secret.
- Both endpoints will be POST only, have no CORS, compare the secret in constant time, and perform bounded work.

No Atlas cron job is created by Phase 1.

## Security notes

- Resume text and job text are untrusted. Model prompts must wrap them as data, instruct the model to ignore embedded instructions, force strict JSON, and validate every field.
- Structured model output is clamped by `validateStructuredProfile`. It is never passed to a URL fetch, shell, SQL, or arbitrary tool.
- Only PDF files up to 5 MB with valid magic bytes will be accepted in Phase 2. The original PDF is not stored by default; only the user-reviewed structured profile is saved.
- Job-board requests must use an allowlist of fixed hosts, timeouts, response size caps, and a User-Agent. The SSRF-safe fetch helper in `server/alerti-store-verification.js` is reused where the destination is not a fixed trusted host.
- HTML email will escape all user and job content and use only HTTPS links.
- Every digest will contain a signed one-click unsubscribe link and the `List-Unsubscribe` and `List-Unsubscribe-Post` headers.
- Digests require a verified address, active status, and stored consent. Unsubscribing remains effective until the user explicitly opts back in.
- Atlas never applies to jobs on a user's behalf.

## Runbook

Phase 1 has no live scheduler or provider calls, so there is no production refresh or digest to fail yet. The following steps are the planned operator runbook for Phase 3 and later:

1. Inspect `public.atlas_runs` for the failing run type and count-only summary. Do not inspect raw resume or job text in logs.
2. For a source refresh failure, check `public.atlas_sources.last_status` and `failure_count`, confirm the source host is still allowlisted, then let the bounded retry claim the source again. Disable a source that repeatedly fails or violates terms.
3. For a digest failure, check the `atlas_digests` status and safe error code. A claimed row with an expired lease can be retried; a sent row must never be sent again.
4. Confirm the provider idempotency key and the partial unique sent-job index before any manual retry.
5. If a model call fails, use the deterministic fallback explanation. Never let a model decide eligibility or score.
6. If an email provider fails, leave the ledger row retryable and release the slot lease. Do not send to an unverified or unsubscribed address.
7. Record the incident with ids and counts only.

## Adding a job source

1. Confirm the board's public API terms and rate limits.
2. Insert one row into `public.atlas_sources` with `kind` set to `greenhouse` or `lever`, a validated token, and an optional display company. The application supplies a UUID id.
3. If the deployment reads board lists from `public.atlas_config`, update the `source_lists` value with the same token. Do not put secrets or personal data in configuration.
4. Run a bounded refresh and inspect `public.atlas_runs` and `public.atlas_jobs` counts.
5. Confirm that failing sources are skipped and that other users' digests are unaffected.

## Rollback

Phase 1 adds only new Atlas files. Before migrations are applied, rollback is a normal revert of the Phase 1 commit. After migrations are applied, export any data that must be retained and have an authorized administrator remove the Atlas tables in reverse dependency order. Do not remove Alerti tables. Reapply the migrations from this phase to restore the schema. Because no live endpoints or cron jobs exist in Phase 1, no scheduled work needs to be paused.

## Testing

```sh
npm ci
npm test
./node_modules/.bin/tsc --noEmit
```

The baseline before Atlas changes was 88 tests with 84 passing and 4 known Alerti failures, and `tsc --noEmit` exit 0. After Phase 1 the full suite has 131 tests with 127 passing and the same 4 known Alerti failures; the 43 new Atlas tests all pass. `tsc --noEmit` and `npm run build` both exit 0. Migration tests check idempotency, RLS, revoke statements, safe seeds, and no committed secrets. Core tests cover normalization, deduplication, scam patterns, verification, hard filters, scoring boundaries, repeat-job exclusion, explanation validation, and structured-profile clamping.

The migrations were not applied to a live Supabase database in this sandbox because `DATABASE_URL` is not configured there and `psql` is not installed. A human must apply them as part of the setup checklist.
