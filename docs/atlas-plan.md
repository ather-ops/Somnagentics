# Atlas backend audit and implementation plan

Status: Phase 0 audit. This document is read-only with respect to product code. It records what exists, what is planned, and what a human must configure. Phase 1 adds only Atlas database files, pure Atlas logic, Atlas tests, and Atlas documentation.

Later-run note: Phase 2 was started under a new user instruction, and a later temporary single-recipient test patch was added. This file remains the original Phase 0 audit and run plan. See `docs/atlas.md` for the current implementation status.

## Scope and constraints for this run

- Run mode: Phase 0 and Phase 1 only. Phases 2 to 5 are not implemented in this run.
- The requested branch name `feat/atlas-backend` cannot be used in this workspace. Arena fixes this session to `arena/249f9e6f-atherva-automations`; all work stays on that branch and no direct push to `main` is made.
- Only Atlas files are added. Alerti, Marketify, the marketing site, Alerti n8n documentation, and Alerti workflows are unchanged.
- The n8n export `Atlas_2_0_-_Job_Intelligence___6h_Digest.json` was not present at any path in the workspace, in the connected Google Drive search results, in repository history, or in any remote branch tree. Exact parity against every `jsCode` node is therefore blocked. The node map below is derived from the written task brief and must be replaced or confirmed against the export before cutover.
- Sending domain was supplied as `NONE`. Vercel plan was not supplied. Both are human setup items.
- Default timezone for new users: `Asia/Kolkata`.
- Database: PostgreSQL through `DATABASE_URL` on Supabase, with Supabase Cron, `pg_cron`, and `pg_net` available.

## Baseline recorded before Atlas changes

Command results after `npm ci`:

- `npm test`: 88 tests, 84 pass, 4 fail. These are the known pre-existing failures:
  - `tests/alerti-catalogue.test.js`: accepts www and non-www canonical URLs in a same-store product sitemap.
  - `tests/alerti-session.test.js`: resumes an existing workspace from its HttpOnly cookie.
  - `tests/alerti-store-verification.test.js`: does not classify non-Shopify JSON or generic HTML as Shopify.
  - `tests/alerti-stores.test.js`: saves a normalized report recipient to the current workspace.
- `./node_modules/.bin/tsc --noEmit`: exit 0. The brief mentions an unused `PriceChart` variable; that error is not present in this checkout.
- `npx tsc --noEmit` was also attempted before dependencies were installed and fetched the unrelated `tsc@2.0.4` package. It is not a valid baseline. The repository-local compiler is the correct check.
- Atlas must add zero new failures to the 4 known test failures and must keep the type check at exit 0.

## Existing repository map

### Alerti patterns to reuse

- `server/alerti-session.js`: opaque random tokens, SHA-256 token hashes in PostgreSQL, `HttpOnly`, `SameSite=Lax`, `Secure` cookies in production, same-origin validation, bounded `pg.Pool`, safe database error categories, and a database-backed HMAC rate-limit counter.
- `server/alerti-auth.js`: server-derived identity from a hashed session token. Client-supplied workspace IDs are never authority. Fetch Metadata fallback allows same-origin GET requests without an `Origin` header.
- `server/alerti-reports.js`: `timingSafeEqual` scheduler-secret check, `FOR UPDATE OF ... SKIP LOCKED`, a one-row idempotency ledger, stale-claim recovery, Resend delivery with a stable `Idempotency-Key`, and Groq JSON generation with a timeout and strict post-call validation.
- `server/alerti-monitor.js`: bounded scheduler batch size, lease by moving `next_catalogue_scan_at` forward before network work, failure backoff, and safe count-only logging.
- `server/alerti-store-verification.js`: `resolvePublicHost`, `createPinnedLookup`, and `requestPublicUrl` provide the SSRF-safe HTTPS fetch helper. It pins DNS answers to public addresses, follows at most three redirects, caps response bytes, and sets a User-Agent.
- `server/alerti-url-guard.js`: URL syntax normalization before a URL enters a workflow.
- `server/feature-requests.js`: HMAC IP hashing and a database-backed rate-limit window.
- `server/dev-api.js`: local Node API with a small route map. Phase 2 and later should add one Atlas route here for local testing; this run does not change it.
- `db/011_alerti_supabase_cron.sql` and `db/012_alerti_groq_daily_reports.sql`: `pg_cron`, `pg_net`, and Supabase Vault secret pattern. Atlas will use a separate Vault secret and job names.
- `db/009_alerti_daily_report_runs.sql`: idempotency-ledger style with RLS enabled and browser roles revoked.
- Tests use `node:test`, `node:assert/strict`, fake `req`/`res` objects, and injected pools or fetch functions. No test framework or database server is required for unit tests.

### Vercel function count and time limits

Existing functions found: 8.

- `api/alerti/alerts.js`
- `api/alerti/products.js`
- `api/alerti/reports.js`
- `api/alerti/session.js`
- `api/alerti/stores.js`
- `api/feature-requests.js`
- `api/internal/alerti/monitor.js`
- `api/internal/alerti/reports.js`

The task brief says Hobby allows 12 functions. One consolidated Atlas function, for example `api/atlas.js`, gives 9 total and leaves headroom. A `vercel.json` rewrite such as `/api/atlas/:path*` to `/api/atlas.js` must be placed before the existing SPA catch-all. The current SPA rewrite already excludes `/api/`.

Current Vercel documentation reports a 300 second default and maximum for Hobby with Fluid compute, and 300 seconds default with higher configurable maxima on Pro; older Hobby guidance used 10 seconds default and 60 seconds maximum. The plan was left blank, so the safe design is to keep each bounded cron invocation under 10 seconds: one source or one user per invocation, short outbound timeouts, and no bulk Groq or Resend calls. No `maxDuration` is requested in Phase 1. Confirm the actual deployment limit in the Vercel dashboard before Phase 3. References: <https://vercel.com/docs/functions/limitations> and <https://vercel.com/docs/functions/configuring-functions/duration>.

### Existing Atlas frontend

- `src/atlas/AtlasLanding.tsx`: landing page and honest preview copy.
- `src/atlas/AtlasWorkspace.tsx`: Overview, Matches, Alerts, Applications, Digest schedule, Profile, and Settings pages.
- `src/atlas/AtlasAgent.tsx`: scripted setup flow with resume, profile fields, summary, and confirmation.
- `src/atlas/api.ts`: adapter with three live calls: `PATCH /api/v1/profile`, `POST /api/v1/profile/resume`, and `POST /api/v1/digests/test`. It returns preview results unless `VITE_ATLAS_API_URL` is set.
- `src/atlas/store.tsx` and `src/atlas/data.ts`: local preview state and sample data. `SCHEDULE_HOURS` is `[0, 6, 12, 18]`, matching the requested six-hour cadence.
- `src/atlas/atlas.css`: existing visual design.

Phase 4 should replace preview state with same-origin API calls, add loading, empty, and error states, and keep preview notices only when the backend is not connected. The setup agent can be made faster by parsing a resume into a draft, asking only for missing fields, and showing a review summary before save. That work is not in Phase 0 or Phase 1.

## n8n node replacement map, derived from the written brief

Exact node names and `jsCode` are pending the missing export. The map below is a planning map, not a parity certification.

| n8n responsibility from the brief | Replacement in this repository | Phase |
| --- | --- | --- |
| Schedule trigger, six-hour cadence | Supabase Cron calling `POST /api/atlas/internal/refresh-jobs` and a 15-minute cron calling `POST /api/atlas/internal/run-due-digests` | 3 |
| Greenhouse HTTP request | `server/atlas-jobs.js` with `buildSourceUrl`, fixed host allowlist, timeout, response cap, and User-Agent | 3 |
| Lever HTTP request | Same refresh module, Lever branch | 3 |
| Normalize Code node | `server/atlas-core.js`: `normalizeGreenhouseJob`, `normalizeLeverJob`, `stripHtml`, `inferEmploymentType`, `inferSeniority`, `inferRemote`, `stableJobId` | 1 |
| Dedupe and Verify Code node | `server/atlas-core.js`: `dedupeKey`, `isScamListing`, `verificationFor`, `dedupeAndVerify` | 1 |
| Board failure handling and source status | `atlas_sources`, `atlas_runs`, and bounded refresh in `server/atlas-jobs.js` | 1, 3 |
| Upsert or spreadsheet storage | `atlas_jobs` with `content_hash`, `first_seen_at`, `last_seen_at`, `missed_refreshes`, and `status` | 1, 3 |
| Load users and profiles | `atlas_users`, `atlas_profiles`, and authenticated server-derived user ID | 1, 2 |
| Match Code node | `server/atlas-core.js`: `passesHardFilters`, `scoreJob`, `matchStatus`, `selectDigestJobs` | 1 |
| Explain Groq node | `server/atlas-explain.js` with `parseExplanations`, strict schema validation, caching, and `fallbackExplanation` | 1, 3 |
| Email node | `server/atlas-email.js` and `server/atlas-digest.js` using Resend, stable idempotency key, escaped HTML, and unsubscribe headers | 3 |
| Resume ingest Code node | `server/atlas-profile.js` with PDF validation, extraction, Groq structured output, and `validateStructuredProfile` | 1, 2 |
| Sent-job ledger | `atlas_digests` and `atlas_digest_items`, including a partial unique index on sent `(user_id, job_id)` | 1, 3 |
| User-facing web app | Existing `src/atlas/*` wired to live endpoints | 4 |

## Target architecture

- One Vercel function: `api/atlas.js` with route dispatch. All user-data queries are scoped by the server-derived authenticated user ID.
- Pure modules:
  - `server/atlas-config.js`: default weights, thresholds, vocabularies, trusted hosts, scam patterns, source URL builders, and board-list shape.
  - `server/atlas-core.js`: deterministic normalization, deduplication, verification, hard filters, scoring, selection, fallback explanations, explanation parsing, and structured-profile validation.
  - `server/atlas-auth.js`: magic-link sessions, hashed tokens, consent, and same-origin rules. Phase 2.
  - `server/atlas-profile.js`: resume validation, text extraction, Groq parsing, and review/confirm persistence. Phase 2.
  - `server/atlas-jobs.js`: bounded source refresh, upsert, and close logic. Phase 3.
  - `server/atlas-matching.js`: per-user database matching around the pure core. Phase 3.
  - `server/atlas-explain.js`: one Groq call per user with fallback and caching. Phase 3.
  - `server/atlas-email.js`: HTML escaping and Resend delivery. Phase 3.
  - `server/atlas-digest.js`: slot claiming, DST-aware scheduling, idempotency, and run ledger. Phase 3.
- SQL migrations use `public.atlas_*`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `ON CONFLICT DO NOTHING` seeds, table comments, RLS, and `REVOKE ALL ... FROM anon, authenticated`.
- Supabase Cron uses a Vault secret named `atlas_scheduler_secret` whose value matches `ATLAS_SCHEDULER_SECRET` in Vercel. Cron commands contain no bearer token and no CORS headers.
- No n8n dependency in Atlas code, docs, or environment variables. Alerti's n8n documentation remains untouched.

## Data model

| Table | Purpose and key constraints |
| --- | --- |
| `atlas_users` | Stable user UUID, lowercased unique email, `email_verified_at`, name, IANA timezone, status in `active`, `paused`, `unsubscribed`, `deleted`, consent timestamp and version, `deleted_at`. |
| `atlas_profiles` | One row per user: skills, education, experience years, target roles, locations, employment type, remote flag, experience level, minimum stipend, threshold, profile version, resume filename only, confirmation timestamp, and `updated_at`. No resume file or resume text is stored by default. |
| `atlas_send_slots` | One or more enabled local-time slots or an every-N-hours cadence. Stores `next_send_at`, `lease_until`, `last_run_at`, and a stable `slot_key`. Unique on `(user_id, slot_key)`. |
| `atlas_sessions` | SHA-256 hash of an opaque session token, user ID, expiry, revocation, and last-seen timestamp. |
| `atlas_email_tokens` | SHA-256 hash of single-use sign-in, verification, and unsubscribe tokens; type, expiry, and consumption timestamp. |
| `atlas_sources` | `greenhouse` or `lever`, board token, active flag, refresh status, failure count, cursor, and timestamps. Unique on `(kind, token)`. |
| `atlas_config` | JSONB configuration rows for weights, thresholds, vocabularies, scam patterns, trusted hosts, seniority rules, and board lists. Seeds are additive and can be changed without code edits. |
| `atlas_jobs` | Stable `job_id`, source, source job ID, company, title, location, HTTPS URL, capped description, inferred employment type and seniority, remote flag, verification label, first/last seen timestamps, open or closed status, content hash, and missed-refresh count. |
| `atlas_digests` | Idempotency ledger. Unique `(user_id, slot_key)`, status in `claimed`, `sent`, `failed`, claim/sent timestamps, provider message ID, counts, and safe error code. |
| `atlas_digest_items` | One row per job considered for a digest: score, status label, matching and missing skills, explanation, and send status. A partial unique index on `(user_id, job_id)` where `sent_at` is not null prevents the same job being sent twice to the same user. |
| `atlas_applications` | User-owned stage in `saved`, `applied`, `interview`, `offer`, `rejected`, `withdrawn`; notes, dates, and JSONB history. Atlas never applies on a user's behalf. |
| `atlas_runs` | Type `refresh` or `digest`, start/finish timestamps, count-only JSONB summary, and error codes without personal data. |

Every user-data table has RLS enabled and browser-facing Supabase roles revoked. The Vercel server role uses parameterized SQL only.

## Proposed small endpoint surface

All paths are same-origin under `/api/atlas/...` and dispatch through one function. Phase 4 may change the frontend adapter from `/api/v1/...` to these paths or add explicit aliases.

| Method and path | Purpose | Phase |
| --- | --- | --- |
| `POST /auth/request-link` | Rate-limited magic-link request. Does not send digests. | 2 |
| `GET /auth/verify` | Single-use short-lived email verification and sign-in. | 2 |
| `GET /session` | Current session and verification state. | 2 |
| `GET /profile`, `PATCH /profile` | Read or update the authenticated user's profile. | 2 |
| `POST /profile/resume` | Rate-limited PDF upload, validation, extraction, and draft parse. | 2 |
| `POST /profile/confirm` | Save only the user-reviewed structured profile. | 2 |
| `GET /matches`, `GET /matches/:jobId` | Scored matches and detail. | 3, 4 |
| `GET /applications`, `POST /applications`, `PATCH /applications/:id` | User-owned tracker. | 4 |
| `GET /schedule`, `PATCH /schedule`, `POST /schedule/pause`, `POST /schedule/resume` | Validated slots and pause state. | 3, 4 |
| `GET /alerts` | Derived from sent digests. | 3, 4 |
| `POST /digests/test` | Rate-limited test digest to the verified user's own address only. | 3 |
| `GET /export`, `POST /account/delete` | Export data and delete profile, slots, applications, digests, items, and sessions. | 2 |
| `GET /unsubscribe`, `POST /unsubscribe` | Signed one-click unsubscribe; effective until explicit opt-in. | 2, 3 |
| `POST /internal/refresh-jobs` | Secret-protected bounded job refresh. | 3 |
| `POST /internal/run-due-digests` | Secret-protected bounded due-slot claim and delivery. | 3 |

Consistent error shape: `{ "error": "Safe message." }` with no stack traces, tokens, email addresses in bulk, resume text, or raw job text.

## Environment variables

Existing variables reused: `DATABASE_URL`, `GROQ_API_KEY`, `GROQ_MODEL`, `RESEND_API_KEY`, `RATE_LIMIT_SECRET`.

New Atlas variables, all listed in `.env.example` and `docs/atlas.md` when added:

- `ATLAS_SCHEDULER_SECRET`: random server-only secret, at least 32 characters, also stored in Supabase Vault as `atlas_scheduler_secret`.
- `ATLAS_TOKEN_SECRET`: random server-only secret, at least 32 characters, for HMAC-signed email and unsubscribe tokens. It is separate from the rate-limit secret.
- `ATLAS_FROM_EMAIL`: verified Resend sender on a domain the human controls. Currently unknown (`NONE`).
- `ATLAS_PUBLIC_BASE_URL`: HTTPS public base URL used to build magic, verification, and unsubscribe links. Do not derive these links from an untrusted `Host` header.
- `ATLAS_GROQ_MODEL`: optional model override so Alerti's `GROQ_MODEL` remains unchanged.
- `VITE_ATLAS_API_URL`: browser-visible same-origin base, expected to be `/` in production. It is not a secret.

No secret values are stored in code, SQL, tests, fixtures, or logs.

## Human setup checklist

In Vercel:

1. Confirm whether the project is Hobby or Pro and record the deployment's actual function count limit and maximum duration.
2. Add the server-only environment variables above to Production and Preview as appropriate. Redeploy after changes.
3. Verify the Resend sender domain and set `ATLAS_FROM_EMAIL`. Until this is done, no digest or verification email can be sent.
4. Set `ATLAS_PUBLIC_BASE_URL` to the HTTPS production URL.
5. Confirm the Vercel project serves `api/` functions and that the future `vercel.json` rewrite does not break the SPA catch-all.
6. Do not expose any server secret with a `VITE_` prefix. Only `VITE_ATLAS_API_URL` is browser-visible.

In Supabase:

1. Apply migrations `013` through `016` in order using an authorized administrator and `psql "$DATABASE_URL" -f ...`.
2. Confirm `pg_cron`, `pg_net`, and `supabase_vault` are available. Phase 3 will add Atlas cron jobs following `db/011_alerti_supabase_cron.sql`.
3. Create Vault secret `atlas_scheduler_secret` with the exact value of `ATLAS_SCHEDULER_SECRET`.
4. Do not grant `anon` or `authenticated` direct table access. The Vercel server role uses `DATABASE_URL` and parameterized SQL.
5. Add real Greenhouse and Lever board tokens to `atlas_sources` after confirming each source's terms and rate limits. The task brief did not include the board list and no tokens are invented in this plan.
6. Configure retention and backup policies for personal data before enabling sign-up.

Before cutover:

1. Supply the missing n8n workflow export and rerun exact parity tests against its `jsCode` fixtures.
2. Run the new system in parallel with n8n for at least one full day, compare digests for two or more users with different profiles and time slots, then disable the n8n workflow.
3. Keep the existing Alerti n8n documentation and workflow unchanged.

## Risks and open questions

1. Missing n8n export: exact business-logic parity cannot be proven. The task brief is detailed but does not specify the hash algorithm, exact scam regexes, exact hard-filter thresholds, exact scoring sub-formulas, Groq prompts, or board tokens.
2. Vercel plan is unknown. The design assumes the stricter legacy Hobby limits and keeps each invocation bounded; confirm before setting any `maxDuration`.
3. Sending domain is unknown. Double opt-in and digest email cannot go live until Resend sender verification is complete.
4. PDF text extraction needs a server-side library. No PDF dependency exists in `package.json`. Phase 2 must either add one dependency with a one-line PR justification or use a documented extraction service; it must validate PDF magic bytes and a 5 MB limit either way.
5. Timezone and DST math must use the IANA timezone database and be tested across a DST boundary. Browser-local time is not sufficient.
6. Groq output is untrusted. Strict JSON, schema validation, length clamps, and allowed values are required. Model output must never be used as a URL, shell input, SQL, or tool instruction.
7. Resume text and job descriptions are hostile input. They must be wrapped as data in prompts, omitted from logs, escaped in HTML, and never interpreted as HTML or instructions.
8. Resend retries and partial failures need a ledger row created before sending, a stable provider idempotency key, and a partial unique sent-job index.
9. Unverified and unsubscribed addresses must be excluded in SQL and again before provider delivery. Every digest needs a signed unsubscribe link and the `List-Unsubscribe` and `List-Unsubscribe-Post` headers.
10. Source terms and rate limits are not in the repository. The refresh module must use an allowlist, timeouts, response caps, a User-Agent, and bounded batch size; it must not bypass access controls.
11. The user asked for a faster setup agent, verification email, and six-hour job emails. Those are Phase 2, Phase 4, and Phase 3 respectively and are intentionally outside this run's `Phase 0 and Phase 1 only` limit.
