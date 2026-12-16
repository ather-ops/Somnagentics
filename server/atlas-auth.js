/**
 * Atlas identity helpers.
 *
 * These helpers do not decide business eligibility and never accept a
 * client-supplied user id as authority. Raw tokens exist only in email links or
 * HttpOnly cookies; PostgreSQL stores SHA-256 hashes. Signed unsubscribe tokens
 * are verified with a server-only HMAC secret and checked against the hashed
 * token ledger before use.
 */

import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { normalizeText } from "./atlas-core.js";

export const ATLAS_SESSION_COOKIE = "atlas_session";
export const ATLAS_SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;
export const ATLAS_MAGIC_LINK_TTL_SECONDS = 60 * 15;
export const ATLAS_CONSENT_VERSION = "atlas-consent-v1";
export const ATLAS_CONSENT_TEXT = "Atlas may use the profile details I review and confirm to find job matches and email me job digests at my chosen schedule. I can unsubscribe or delete my data at any time. Atlas does not apply to jobs for me.";

const OPAQUE_TOKEN_RE = /^[A-Za-z0-9_-]{40,100}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNED_TOKEN_VERSION = 1;

export function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return null;
  return email;
}

export function cleanAtlasName(value) {
  return normalizeText(value, 120);
}

export function isAtlasUuid(value) {
  return typeof value === "string" && UUID_RE.test(value);
}

export function isOpaqueAtlasToken(value) {
  return typeof value === "string" && OPAQUE_TOKEN_RE.test(value);
}

export function newOpaqueAtlasToken() {
  return randomBytes(32).toString("base64url");
}

export function hashAtlasToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

export function validateConsent(body) {
  const accepted = body?.accepted ?? body?.consentAccepted ?? body?.consent;
  const version = body?.version ?? body?.consentTextVersion;
  return accepted === true && version === ATLAS_CONSENT_VERSION;
}

export function signAtlasToken({ purpose, userId, now = Date.now() }, secret) {
  if (!["unsubscribe"].includes(purpose) || !isAtlasUuid(userId)) {
    throw new Error("invalid_atlas_token_payload");
  }
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("missing_atlas_token_secret");
  }
  const payload = {
    v: SIGNED_TOKEN_VERSION,
    purpose,
    uid: userId,
    iat: now,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function verifyAtlasToken(token, secret, purpose) {
  if (typeof token !== "string" || token.length > 1024) return null;
  if (typeof secret !== "string" || secret.length < 32) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = createHmac("sha256", secret).update(parts[0]).digest("base64url");
  const suppliedBuffer = Buffer.from(parts[1], "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (suppliedBuffer.length !== expectedBuffer.length) return null;
  if (!timingSafeEqual(suppliedBuffer, expectedBuffer)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (payload?.v !== SIGNED_TOKEN_VERSION || payload?.purpose !== purpose) return null;
    if (!isAtlasUuid(payload?.uid) || !Number.isFinite(payload?.iat)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function safeAtlasSecretEqual(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string" || expected.length < 32) return false;
  const suppliedBuffer = Buffer.from(provided, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  return suppliedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(suppliedBuffer, expectedBuffer);
}

export function readAtlasCookie(header, name = ATLAS_SESSION_COOKIE) {
  for (const part of String(header || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

export function readAtlasSessionToken(req) {
  const token = readAtlasCookie(req?.headers?.cookie, ATLAS_SESSION_COOKIE);
  return isOpaqueAtlasToken(token) ? token : null;
}

export function atlasSessionCookie(token, maxAge, secure) {
  return `${ATLAS_SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

export function clearAtlasSessionCookie(secure) {
  return `${ATLAS_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function isAtlasSameOrigin(req) {
  const origin = req?.headers?.origin;
  const host = req?.headers?.host;
  if (!host) return false;
  if (!origin) {
    return req.method === "GET" && req.headers?.["sec-fetch-site"] === "same-origin";
  }
  try {
    const parsed = new URL(origin);
    const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    return parsed.host === host &&
      (parsed.protocol === "https:" || (local && parsed.protocol === "http:"));
  } catch {
    return false;
  }
}

export function getAtlasClientIp(req, env = process.env) {
  const value = env.VERCEL || env.vercel
    ? req?.headers?.["x-vercel-forwarded-for"] || req?.headers?.["x-forwarded-for"] || req?.headers?.["x-real-ip"]
    : req?.socket?.remoteAddress;
  return String(value || "").split(",")[0].trim() || null;
}

export function hashRateLimitSubject(secret, bucket, value) {
  if (typeof secret !== "string" || secret.length < 32 || !value) return null;
  return createHmac("sha256", secret).update(`${bucket}:${value}`).digest("hex");
}

export function atlasEnvironmentConfig(env = process.env) {
  const read = name => typeof env[name] === "string" ? env[name].trim() : "";
  return {
    databaseUrl: read("DATABASE_URL"),
    rateLimitSecret: read("RATE_LIMIT_SECRET"),
    tokenSecret: read("ATLAS_TOKEN_SECRET"),
    schedulerSecret: read("ATLAS_SCHEDULER_SECRET"),
    testRecipient: normalizeEmail(read("ATLAS_TEST_RECIPIENT")),
    resendApiKey: read("RESEND_API_KEY"),
    fromEmail: read("ATLAS_FROM_EMAIL"),
    publicBaseUrl: read("ATLAS_PUBLIC_BASE_URL"),
    groqApiKey: read("GROQ_API_KEY"),
    groqModel: read("ATLAS_GROQ_MODEL") || read("GROQ_MODEL") || "openai/gpt-oss-120b",
    secureCookies: env.NODE_ENV === "production" || Boolean(env.VERCEL),
    vercel: Boolean(env.VERCEL),
  };
}

export function isValidAtlasBaseUrl(value) {
  try {
    const parsed = new URL(String(value || ""));
    const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return false;
    if (parsed.pathname !== "/") return false;
    if (parsed.port && !local) return false;
    return parsed.protocol === "https:" || (local && parsed.protocol === "http:");
  } catch {
    return false;
  }
}

export function publicAtlasUrl(baseUrl, pathname, params = {}) {
  if (!isValidAtlasBaseUrl(baseUrl) || !pathname.startsWith("/")) return null;
  const url = new URL(baseUrl);
  url.pathname = pathname;
  url.search = "";
  url.hash = "";
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  return url.toString();
}

function hasTimestamp(value) {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value === "string") return !Number.isNaN(Date.parse(value));
  return false;
}

/** Server-side delivery gate. Phase 3 must call this again immediately before provider delivery. */
export function canReceiveAtlasDigest(user, version = ATLAS_CONSENT_VERSION) {
  return Boolean(user) &&
    user.status === "active" &&
    hasTimestamp(user.email_verified_at) &&
    hasTimestamp(user.consent_at) &&
    user.consent_text_version === version &&
    !user.unsubscribed_at &&
    !user.deleted_at;
}

export async function getAuthenticatedAtlasUser(req, client) {
  const token = readAtlasSessionToken(req);
  if (!token) return null;
  const tokenHash = hashAtlasToken(token);
  const result = await client.query(
    `SELECT u.id, u.email, u.name, u.timezone, u.status,
            u.email_verified_at, u.consent_at, u.consent_text_version,
            u.unsubscribed_at, u.deleted_at, s.expires_at AS session_expires_at
       FROM public.atlas_sessions s
       JOIN public.atlas_users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.revoked_at IS NULL
        AND s.expires_at > now()
        AND u.deleted_at IS NULL
      LIMIT 1`,
    [tokenHash],
  );
  if (!result.rowCount) return null;
  await client.query(
    "UPDATE public.atlas_sessions SET last_seen_at = now() WHERE token_hash = $1",
    [tokenHash],
  );
  return result.rows[0];
}

export async function consumeAtlasRateLimit(client, options) {
  const { bucket, subject, secret, limit, windowMinutes = 60 } = options;
  const subjectHash = hashRateLimitSubject(secret, bucket, subject);
  if (!subjectHash) return { ok: false, reason: "rate_limit_not_configured" };
  const result = await client.query(
    `INSERT INTO public.atlas_rate_limits AS limits
       (bucket, subject_hash, window_start, count)
     VALUES ($1, $2, now(), 1)
     ON CONFLICT (bucket, subject_hash) DO UPDATE SET
       window_start = CASE
         WHEN limits.window_start < now() - make_interval(mins => $3::int) THEN now()
         ELSE limits.window_start
       END,
       count = CASE
         WHEN limits.window_start < now() - make_interval(mins => $3::int) THEN 1
         ELSE limits.count + 1
       END
     RETURNING count`,
    [bucket, subjectHash, windowMinutes],
  );
  const count = Number(result.rows[0]?.count || 0);
  return { ok: count <= limit, count };
}
