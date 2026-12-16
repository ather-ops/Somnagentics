/**
 * Atlas PostgreSQL access.
 *
 * Every function receives the authenticated user's id from the server. Client
 * payloads are never used as a user id. Queries are parameterized; no raw token,
 * resume text, provider response or API key is stored in these tables.
 */

import { randomUUID } from "node:crypto";
import { ATLAS_DEFAULTS } from "./atlas-config.js";
import {
  ATLAS_CONSENT_TEXT,
  ATLAS_CONSENT_VERSION,
  hashAtlasToken,
} from "./atlas-auth.js";

const USER_FIELDS = "id, email, name, timezone, status, email_verified_at, consent_at, consent_text_version, unsubscribed_at, deleted_at, created_at";
const PROFILE_FIELDS = "user_id, skills, education, projects, certifications, experience_years, target_roles, locations, employment_type, remote_ok, experience_level, min_stipend, threshold, profile_version, resume_filename, confirmed_at, updated_at";

export function defaultAtlasProfile() {
  return {
    skills: [],
    education: [],
    projects: [],
    certifications: [],
    experience_years: 0,
    target_roles: [],
    locations: [],
    employment_type: "any",
    remote_ok: false,
    experience_level: "entry",
    min_stipend: 0,
    threshold: ATLAS_DEFAULTS.default_threshold,
    profile_version: 1,
    resume_filename: null,
    confirmed_at: null,
    updated_at: null,
  };
}

export function serializeAtlasProfile(row) {
  if (!row) return defaultAtlasProfile();
  return {
    skills: Array.isArray(row.skills) ? row.skills : [],
    education: row.education || [],
    projects: row.projects || [],
    certifications: Array.isArray(row.certifications) ? row.certifications : [],
    experience_years: Number(row.experience_years || 0),
    target_roles: Array.isArray(row.target_roles) ? row.target_roles : [],
    locations: Array.isArray(row.locations) ? row.locations : [],
    employment_type: row.employment_type || "any",
    remote_ok: Boolean(row.remote_ok),
    experience_level: row.experience_level || "entry",
    min_stipend: Number(row.min_stipend || 0),
    threshold: Number(row.threshold || ATLAS_DEFAULTS.default_threshold),
    profile_version: Number(row.profile_version || 1),
    resume_filename: row.resume_filename || null,
    confirmed_at: row.confirmed_at || null,
    updated_at: row.updated_at || null,
  };
}

export async function findAtlasUserByEmail(client, email) {
  const result = await client.query(
    `SELECT ${USER_FIELDS} FROM public.atlas_users WHERE email = $1 LIMIT 1`,
    [email],
  );
  return result.rows[0] || null;
}

export async function createAtlasUser(client, { email, name }) {
  const result = await client.query(
    `INSERT INTO public.atlas_users
       (id, email, name, timezone, consent_text_version)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (email) DO NOTHING
     RETURNING ${USER_FIELDS}`,
    [randomUUID(), email, name, ATLAS_DEFAULTS.default_timezone, ATLAS_CONSENT_VERSION],
  );
  return result.rows[0] || await findAtlasUserByEmail(client, email);
}

export async function invalidateAtlasSignInTokens(client, userId) {
  await client.query(
    `UPDATE public.atlas_email_tokens
        SET consumed_at = now()
      WHERE user_id = $1
        AND purpose IN ('sign_in', 'verify_email')
        AND consumed_at IS NULL`,
    [userId],
  );
}

export async function insertAtlasEmailToken(client, options) {
  const {
    userId, token, purpose, ttlSeconds = null, metadata = {},
  } = options;
  const result = await client.query(
    `INSERT INTO public.atlas_email_tokens
       (id, user_id, token_hash, purpose, expires_at, metadata)
     VALUES ($1, $2, $3, $4,
       CASE WHEN $5::int IS NULL THEN NULL ELSE now() + make_interval(secs => $5::int) END,
       $6::jsonb)
     ON CONFLICT (token_hash) DO NOTHING
     RETURNING id, expires_at`,
    [
      randomUUID(),
      userId,
      hashAtlasToken(token),
      purpose,
      ttlSeconds,
      JSON.stringify(metadata),
    ],
  );
  return result.rows[0] || null;
}

export async function findAtlasSignInTokenForUpdate(client, tokenHash) {
  const result = await client.query(
    `SELECT id, user_id, purpose, expires_at, consumed_at, metadata
       FROM public.atlas_email_tokens
      WHERE token_hash = $1
        AND purpose IN ('sign_in', 'verify_email')
        AND consumed_at IS NULL
        AND expires_at > now()
      FOR UPDATE`,
    [tokenHash],
  );
  return result.rows[0] || null;
}

export async function findAtlasUserForUpdate(client, userId) {
  const result = await client.query(
    `SELECT ${USER_FIELDS} FROM public.atlas_users WHERE id = $1 FOR UPDATE`,
    [userId],
  );
  return result.rows[0] || null;
}

export async function markAtlasEmailTokenConsumed(client, tokenId) {
  await client.query(
    "UPDATE public.atlas_email_tokens SET consumed_at = now() WHERE id = $1",
    [tokenId],
  );
}

export async function markAtlasUserVerifiedAndConsented(client, userId) {
  const result = await client.query(
    `UPDATE public.atlas_users
        SET email_verified_at = COALESCE(email_verified_at, now()),
            consent_at = now(),
            consent_text_version = $2,
            status = CASE WHEN status = 'paused' THEN status ELSE 'active' END,
            unsubscribed_at = NULL
      WHERE id = $1
        AND deleted_at IS NULL
        AND status <> 'unsubscribed'
      RETURNING ${USER_FIELDS}`,
    [userId, ATLAS_CONSENT_VERSION],
  );
  return result.rows[0] || null;
}

export async function createAtlasSession(client, { userId, token, ttlSeconds }) {
  const result = await client.query(
    `INSERT INTO public.atlas_sessions
       (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(secs => $4::int))
     RETURNING expires_at`,
    [randomUUID(), userId, hashAtlasToken(token), ttlSeconds],
  );
  return result.rows[0] || null;
}

export async function revokeAtlasSession(client, tokenHash) {
  await client.query(
    "UPDATE public.atlas_sessions SET revoked_at = now() WHERE token_hash = $1",
    [tokenHash],
  );
}

export async function getAtlasProfile(client, userId) {
  const result = await client.query(
    `SELECT ${PROFILE_FIELDS} FROM public.atlas_profiles WHERE user_id = $1 LIMIT 1`,
    [userId],
  );
  return serializeAtlasProfile(result.rows[0]);
}

export async function upsertAtlasProfile(client, userId, profile) {
  const result = await client.query(
    `INSERT INTO public.atlas_profiles
       (${PROFILE_FIELDS.replace(/, confirmed_at, updated_at/, "")}, confirmed_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, now(), now())
     ON CONFLICT (user_id) DO UPDATE SET
       skills = EXCLUDED.skills,
       education = EXCLUDED.education,
       projects = EXCLUDED.projects,
       certifications = EXCLUDED.certifications,
       experience_years = EXCLUDED.experience_years,
       target_roles = EXCLUDED.target_roles,
       locations = EXCLUDED.locations,
       employment_type = EXCLUDED.employment_type,
       remote_ok = EXCLUDED.remote_ok,
       experience_level = EXCLUDED.experience_level,
       min_stipend = EXCLUDED.min_stipend,
       threshold = EXCLUDED.threshold,
       profile_version = atlas_profiles.profile_version + 1,
       resume_filename = COALESCE(EXCLUDED.resume_filename, atlas_profiles.resume_filename),
       confirmed_at = now(),
       updated_at = now()
     RETURNING ${PROFILE_FIELDS}`,
    [
      userId,
      profile.skills,
      JSON.stringify(profile.education || []),
      JSON.stringify(profile.projects || []),
      profile.certifications,
      profile.experience_years,
      profile.target_roles,
      profile.locations,
      profile.employment_type,
      profile.remote_ok,
      profile.experience_level,
      profile.min_stipend,
      profile.threshold,
      profile.resume_filename || null,
    ],
  );
  return serializeAtlasProfile(result.rows[0]);
}

export async function insertAtlasUnsubscribeToken(client, { userId, token }) {
  const result = await client.query(
    `INSERT INTO public.atlas_email_tokens
       (id, user_id, token_hash, purpose, expires_at, metadata)
     VALUES ($1, $2, $3, 'unsubscribe', NULL, $4::jsonb)
     ON CONFLICT (token_hash) DO NOTHING
     RETURNING id`,
    [randomUUID(), userId, hashAtlasToken(token), JSON.stringify({ source: "account" })],
  );
  return result.rows[0] || null;
}

export async function findAtlasUnsubscribeToken(client, tokenHash, forUpdate = false) {
  const result = await client.query(
    `SELECT id, user_id, consumed_at, expires_at, metadata
       FROM public.atlas_email_tokens
      WHERE token_hash = $1
        AND purpose = 'unsubscribe'
        AND consumed_at IS NULL
        AND expires_at IS NULL
      ${forUpdate ? "FOR UPDATE" : "LIMIT 1"}`,
    [tokenHash],
  );
  return result.rows[0] || null;
}

export async function markAtlasUnsubscribed(client, { userId, tokenHash }) {
  const token = await client.query(
    `UPDATE public.atlas_email_tokens
        SET consumed_at = now()
      WHERE token_hash = $1
        AND user_id = $2
        AND purpose = 'unsubscribe'
        AND consumed_at IS NULL
      RETURNING id`,
    [tokenHash, userId],
  );
  const user = await client.query(
    `UPDATE public.atlas_users
        SET status = 'unsubscribed',
            unsubscribed_at = now(),
            consent_at = NULL
      WHERE id = $1
        AND deleted_at IS NULL
      RETURNING id`,
    [userId],
  );
  return { tokenUpdated: token.rowCount, userUpdated: user.rowCount };
}

export async function optInAtlasUser(client, userId) {
  const result = await client.query(
    `UPDATE public.atlas_users
        SET status = 'active',
            unsubscribed_at = NULL,
            consent_at = now(),
            consent_text_version = $2
      WHERE id = $1
        AND email_verified_at IS NOT NULL
        AND deleted_at IS NULL
      RETURNING ${USER_FIELDS}`,
    [userId, ATLAS_CONSENT_VERSION],
  );
  return result.rows[0] || null;
}

export async function exportAtlasUserData(client, userId) {
  const queries = {
    user: `SELECT ${USER_FIELDS} FROM public.atlas_users WHERE id = $1`,
    profile: `SELECT ${PROFILE_FIELDS} FROM public.atlas_profiles WHERE user_id = $1`,
    slots: "SELECT id, slot_key, local_time, interval_hours, enabled, next_send_at, lease_until, last_run_at, created_at, updated_at FROM public.atlas_send_slots WHERE user_id = $1 ORDER BY created_at",
    applications: "SELECT id, job_id, stage, notes, history, applied_at, created_at, updated_at FROM public.atlas_applications WHERE user_id = $1 ORDER BY created_at",
    digests: "SELECT id, slot_key, status, claimed_at, sent_at, failed_at, provider_message_id, counts, error_code, created_at FROM public.atlas_digests WHERE user_id = $1 ORDER BY created_at",
    digestItems: "SELECT id, digest_id, job_id, score, status_label, matching_skills, missing_skills, explanation, send_status, sent_at, created_at FROM public.atlas_digest_items WHERE user_id = $1 ORDER BY created_at",
    sessions: "SELECT id, created_at, last_seen_at, expires_at, revoked_at FROM public.atlas_sessions WHERE user_id = $1 ORDER BY created_at",
    emailTokens: "SELECT id, purpose, expires_at, consumed_at, metadata, created_at FROM public.atlas_email_tokens WHERE user_id = $1 ORDER BY created_at",
  };
  const data = { generated_at: new Date().toISOString(), consent_text: ATLAS_CONSENT_TEXT, consent_version: ATLAS_CONSENT_VERSION };
  for (const [key, sql] of Object.entries(queries)) {
    const result = await client.query(sql, [userId]);
    data[key] = key === "user" || key === "profile" ? result.rows[0] || null : result.rows;
    if (key === "profile" && data[key]) data[key] = serializeAtlasProfile(data[key]);
  }
  return data;
}

export async function deleteAtlasUserData(client, userId) {
  const statements = [
    "DELETE FROM public.atlas_digest_items WHERE user_id = $1",
    "DELETE FROM public.atlas_digests WHERE user_id = $1",
    "DELETE FROM public.atlas_applications WHERE user_id = $1",
    "DELETE FROM public.atlas_send_slots WHERE user_id = $1",
    "DELETE FROM public.atlas_profiles WHERE user_id = $1",
    "DELETE FROM public.atlas_sessions WHERE user_id = $1",
    "DELETE FROM public.atlas_email_tokens WHERE user_id = $1",
  ];
  for (const sql of statements) await client.query(sql, [userId]);
  await client.query(
    `UPDATE public.atlas_users
        SET email = $2,
            name = '',
            email_verified_at = NULL,
            status = 'deleted',
            consent_at = NULL,
            unsubscribed_at = now(),
            deleted_at = now()
      WHERE id = $1`,
    [userId, `deleted-${randomUUID()}@example.invalid`],
  );
  return { ok: true };
}
