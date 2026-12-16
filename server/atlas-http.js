/**
 * Consolidated Atlas HTTP handler.
 *
 * One Vercel function dispatches all Atlas routes. Authenticated endpoints use
 * only the server-derived session user id. Verification and unsubscribe links
 * do not require a browser session, but their tokens are hashed, single-use or
 * HMAC-signed, and checked in PostgreSQL before any state change.
 */

import pg from "pg";
import {
  ATLAS_CONSENT_VERSION,
  ATLAS_MAGIC_LINK_TTL_SECONDS,
  ATLAS_SESSION_TTL_SECONDS,
  atlasEnvironmentConfig,
  atlasSessionCookie,
  canReceiveAtlasDigest,
  clearAtlasSessionCookie,
  cleanAtlasName,
  consumeAtlasRateLimit,
  getAtlasClientIp,
  getAuthenticatedAtlasUser,
  hashAtlasToken,
  isAtlasSameOrigin,
  isOpaqueAtlasToken,
  isValidAtlasBaseUrl,
  newOpaqueAtlasToken,
  normalizeEmail,
  publicAtlasUrl,
  readAtlasSessionToken,
  safeAtlasSecretEqual,
  signAtlasToken,
  validateConsent,
  verifyAtlasToken,
} from "./atlas-auth.js";
import {
  atlasUnsubscribeHeaders,
  buildAtlasTestMessage,
  buildVerificationEmail,
  createAtlasEmailSender,
  escapeAtlasHtml,
} from "./atlas-email.js";
import { validateStructuredProfile } from "./atlas-core.js";
import {
  MAX_RESUME_BYTES,
  createResumeDraftParser,
  parseMultipartResume,
  validateResumeFile,
} from "./atlas-profile.js";
import * as store from "./atlas-store.js";

const JSON_BODY_LIMIT = 65536;
const RESUME_BODY_LIMIT = MAX_RESUME_BYTES + 65536;

function defaultGetPool(env) {
  if (!globalThis.__atlasPool) {
    globalThis.__atlasPool = new pg.Pool({
      connectionString: env.databaseUrl,
      max: 3,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }
  return globalThis.__atlasPool;
}

function setSecurityHeaders(res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Vary", "Cookie, Origin");
}

function jsonReply(res, status, body, headers = {}) {
  res.statusCode = status;
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
  return { status, body };
}

function htmlReply(res, status, html, headers = {}) {
  res.statusCode = status;
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Security-Policy", "default-src 'none'; form-action 'self'; base-uri 'none'");
  res.end(html);
  return { status, body: html };
}

function redirectReply(res, location, headers = {}) {
  res.statusCode = 303;
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
  res.setHeader("Location", location);
  res.end();
  return { status: 303, location };
}

function methodNotAllowed(res, allow) {
  return jsonReply(res, 405, { error: "Method not allowed." }, { Allow: allow });
}

function configurationCodes(env, needs) {
  const codes = [];
  if (needs.database && !env.databaseUrl) codes.push("database");
  if (needs.rateLimit && String(env.rateLimitSecret || "").length < 32) codes.push("rate_limit");
  if (needs.token && String(env.tokenSecret || "").length < 32) codes.push("token_secret");
  if (needs.scheduler && String(env.schedulerSecret || "").length < 32) codes.push("scheduler_secret");
  if (needs.testRecipient && !env.testRecipient) codes.push("test_recipient");
  if (needs.email && (!env.resendApiKey || !normalizeEmail(env.fromEmail))) codes.push("email");
  if (needs.baseUrl && !isValidAtlasBaseUrl(env.publicBaseUrl)) codes.push("base_url");
  return codes;
}

function configError(res, codes) {
  console.error(`Atlas configuration incomplete: missing=${codes.join(",") || "unknown"}`);
  return jsonReply(res, 503, { error: "Atlas is not configured yet." });
}

function storageFailureCategory(error) {
  const categories = {
    "42P01": "missing_table", "42703": "schema_mismatch", "42P10": "schema_mismatch",
    "42501": "permission_denied", "28P01": "authentication_failed", "28000": "authentication_failed",
    "3D000": "database_not_found", ECONNREFUSED: "connection_refused", ENOTFOUND: "dns_failure",
    EAI_AGAIN: "dns_failure", ETIMEDOUT: "connection_timeout", ECONNRESET: "connection_reset",
  };
  return categories[error?.code] || "other";
}

function safeStorageLog(stage, error) {
  console.error(`Atlas request failed: stage=${stage} category=${storageFailureCategory(error)} code=${error?.code || "unknown"}`);
}

async function readAtlasBody(req, maxBytes) {
  if (Buffer.isBuffer(req.body)) {
    return req.body.length <= maxBytes ? { ok: true, buffer: req.body } : { ok: false, reason: "body_too_large" };
  }
  if (typeof req.body === "string") {
    const buffer = Buffer.from(req.body, "latin1");
    return buffer.length <= maxBytes ? { ok: true, buffer } : { ok: false, reason: "body_too_large" };
  }
  if (req.body && typeof req.body === "object") {
    const buffer = Buffer.from(JSON.stringify(req.body), "utf8");
    return buffer.length <= maxBytes ? { ok: true, buffer } : { ok: false, reason: "body_too_large" };
  }
  if (typeof req[Symbol.asyncIterator] !== "function") return { ok: true, buffer: Buffer.alloc(0) };
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > maxBytes) return { ok: false, reason: "body_too_large" };
    chunks.push(buffer);
  }
  return { ok: true, buffer: Buffer.concat(chunks) };
}

export async function parseAtlasJsonBody(req, maxBytes = JSON_BODY_LIMIT) {
  const contentType = String(req.headers?.["content-type"] || "").toLowerCase();
  if (!contentType.startsWith("application/json")) return { ok: false, reason: "expected_json" };
  const body = await readAtlasBody(req, maxBytes);
  if (!body.ok) return body;
  if (!body.buffer.length) return { ok: true, value: {} };
  try {
    const value = JSON.parse(body.buffer.toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, reason: "invalid_json" };
    return { ok: true, value };
  } catch {
    return { ok: false, reason: "invalid_json" };
  }
}

export async function parseAtlasResumeRequest(req) {
  const contentType = String(req.headers?.["content-type"] || "").toLowerCase();
  const candidate = req.body?.resume;
  if (candidate) {
    if (Buffer.isBuffer(candidate)) return validateResumeFile({ bytes: candidate, filename: req.headers?.["x-atlas-filename"] });
    if (typeof candidate === "string" && /^data:application\/pdf;base64,/i.test(candidate)) {
      return validateResumeFile({
        bytes: Buffer.from(candidate.slice(candidate.indexOf(",") + 1), "base64"),
        filename: req.headers?.["x-atlas-filename"],
      });
    }
    if (Array.isArray(candidate.data)) {
      return validateResumeFile({ bytes: Buffer.from(candidate.data), filename: req.headers?.["x-atlas-filename"] });
    }
  }
  const body = await readAtlasBody(req, RESUME_BODY_LIMIT);
  if (!body.ok) return body;
  if (contentType.startsWith("multipart/form-data")) {
    return parseMultipartResume(body.buffer, contentType);
  }
  if (contentType.startsWith("application/pdf")) {
    return validateResumeFile({ bytes: body.buffer, filename: req.headers?.["x-atlas-filename"] });
  }
  return { ok: false, reason: "unsupported_content_type" };
}

async function parseUnsubscribeToken(req, url) {
  const fromQuery = url.searchParams.get("token");
  if (fromQuery) return fromQuery;
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body) && typeof req.body.token === "string") {
    return req.body.token;
  }
  const body = await readAtlasBody(req, 8192);
  if (!body.ok || !body.buffer.length) return null;
  const contentType = String(req.headers?.["content-type"] || "").toLowerCase();
  if (contentType.includes("application/json")) {
    try { return JSON.parse(body.buffer.toString("utf8"))?.token || null; }
    catch { return null; }
  }
  return new URLSearchParams(body.buffer.toString("utf8")).get("token");
}

function routeFromRequest(req) {
  const url = new URL(String(req.url || "/"), "https://atlas.invalid");
  let path = url.pathname;
  if (path === "/api/atlas.js") {
    const captured = url.searchParams.get("route") || url.searchParams.get("path");
    if (captured) {
      const clean = captured.replace(/^\/+/, "");
      path = clean.startsWith("api/atlas/") ? `/${clean}` : `/api/atlas/${clean}`;
    } else {
      path = "/api/atlas";
    }
  }
  if (path === "/api/atlas" || path === "/api/atlas/") return { path: "/", url };
  if (path.startsWith("/api/atlas/")) return { path: path.slice("/api/atlas".length), url };
  return { path, url };
}

async function withAtlasClient(ctx, env, fn) {
  const pool = await ctx.getPool(env);
  const client = await pool.connect();
  try { return await fn(client); }
  finally { client?.release?.(); }
}

async function withTransaction(client, fn) {
  await client.query("BEGIN");
  try {
    const value = await fn();
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name || "",
    timezone: user.timezone,
    status: user.status,
    email_verified_at: user.email_verified_at || null,
    consent_at: user.consent_at || null,
    consent_text_version: user.consent_text_version,
    unsubscribed_at: user.unsubscribed_at || null,
    deleted_at: user.deleted_at || null,
    session_expires_at: user.session_expires_at || null,
  };
}

function bodyErrorStatus(reason) {
  if (reason === "body_too_large" || reason === "pdf_too_large") return 413;
  if (reason === "expected_json" || reason === "unsupported_content_type") return 415;
  return 400;
}

function parseMetadata(value) {
  if (value && typeof value === "object") return value;
  if (typeof value === "string") {
    try { return JSON.parse(value); }
    catch { return {}; }
  }
  return {};
}

async function requireUser(ctx, env, req, res, client) {
  const user = await getAuthenticatedAtlasUser(req, client);
  if (!user) {
    jsonReply(res, 401, { error: "Sign in required." });
    return null;
  }
  return user;
}

async function handleHealth(ctx, res) {
  return jsonReply(res, 200, { ok: true, service: "atlas", phase: 2 });
}

async function handleRequestLink(ctx, req, res, url, env) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true, rateLimit: true, email: true, baseUrl: true });
  if (codes.length) return configError(res, codes);
  const body = await parseAtlasJsonBody(req, 8192);
  if (!body.ok) return jsonReply(res, bodyErrorStatus(body.reason), { error: "A valid request is required." });
  const email = normalizeEmail(body.value.email);
  if (!email || !validateConsent(body.value)) return jsonReply(res, 400, { error: "A valid email and explicit consent are required." });
  const name = cleanAtlasName(body.value.name);
  const ip = getAtlasClientIp(req, env);
  if (!ip) return jsonReply(res, 503, { error: "Unable to verify the request right now." });

  try {
    const result = await withAtlasClient(ctx, env, client => withTransaction(client, async () => {
      const ipLimit = await consumeAtlasRateLimit(client, {
        bucket: "atlas_sign_in_ip", subject: ip, secret: env.rateLimitSecret, limit: 10, windowMinutes: 60,
      });
      const emailLimit = await consumeAtlasRateLimit(client, {
        bucket: "atlas_sign_in_email", subject: email, secret: env.rateLimitSecret, limit: 5, windowMinutes: 60,
      });
      if (!ipLimit.ok || !emailLimit.ok) return { limited: true };
      let user = await store.findAtlasUserByEmail(client, email);
      if (user?.status === "unsubscribed" || user?.deleted_at) return { suppressed: true };
      if (!user) user = await store.createAtlasUser(client, { email, name });
      if (!user) return { failed: true };
      await store.invalidateAtlasSignInTokens(client, user.id);
      const token = newOpaqueAtlasToken();
      const inserted = await store.insertAtlasEmailToken(client, {
        userId: user.id,
        token,
        purpose: user.email_verified_at ? "sign_in" : "verify_email",
        ttlSeconds: ATLAS_MAGIC_LINK_TTL_SECONDS,
        metadata: { consent_version: ATLAS_CONSENT_VERSION, source: "request_link" },
      });
      if (!inserted) return { failed: true };
      return { token, email };
    }));
    if (result.limited) return jsonReply(res, 429, { error: "Too many sign-in requests. Please try again later." });
    if (result.suppressed) return jsonReply(res, 202, { ok: true, message: "If this address can receive a verification email, a link is on its way." });
    if (result.failed) return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
    const link = publicAtlasUrl(env.publicBaseUrl, "/api/atlas/auth/verify", { token: result.token });
    const message = buildVerificationEmail(link);
    if (!message) return configError(res, ["https_base_url"]);
    const sent = await ctx.sendEmail({
      to: result.email,
      subject: message.subject,
      text: message.text,
      idempotencyKey: `atlas-sign-in-${hashAtlasToken(result.token).slice(0, 48)}`,
    });
    if (!sent?.ok) {
      return jsonReply(res, sent?.reason === "not_configured" ? 503 : 502, { error: "We could not send the verification email. Please try again later." });
    }
    return jsonReply(res, 202, { ok: true, message: "If this address can receive a verification email, a link is on its way." });
  } catch (error) {
    safeStorageLog("request_link", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function handleVerify(ctx, req, res, url, env) {
  const codes = configurationCodes(env, { database: true, baseUrl: true });
  if (codes.length) return configError(res, codes);
  const token = url.searchParams.get("token");
  if (!isOpaqueAtlasToken(token)) return jsonReply(res, 400, { error: "This sign-in link is invalid or has expired." });
  const tokenHash = hashAtlasToken(token);
  try {
    const result = await withAtlasClient(ctx, env, client => withTransaction(client, async () => {
      const tokenRow = await store.findAtlasSignInTokenForUpdate(client, tokenHash);
      if (!tokenRow || parseMetadata(tokenRow.metadata).consent_version !== ATLAS_CONSENT_VERSION) return null;
      const user = await store.findAtlasUserForUpdate(client, tokenRow.user_id);
      if (!user || user.deleted_at || user.status === "unsubscribed") return null;
      const verified = await store.markAtlasUserVerifiedAndConsented(client, tokenRow.user_id);
      if (!verified) return null;
      await store.markAtlasEmailTokenConsumed(client, tokenRow.id);
      await store.invalidateAtlasSignInTokens(client, tokenRow.user_id);
      const sessionToken = newOpaqueAtlasToken();
      await store.createAtlasSession(client, {
        userId: tokenRow.user_id,
        token: sessionToken,
        ttlSeconds: ATLAS_SESSION_TTL_SECONDS,
      });
      return { sessionToken };
    }));
    if (!result) return jsonReply(res, 400, { error: "This sign-in link is invalid or has expired." });
    const location = publicAtlasUrl(env.publicBaseUrl, "/atlas/app/agent", { verified: 1 });
    if (!location) return configError(res, ["base_url"]);
    return redirectReply(res, location, {
      "Set-Cookie": atlasSessionCookie(result.sessionToken, ATLAS_SESSION_TTL_SECONDS, env.secureCookies),
    });
  } catch (error) {
    safeStorageLog("verify_link", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function handleSession(ctx, req, res, url, env) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true });
  if (codes.length) return configError(res, codes);
  try {
    return await withAtlasClient(ctx, env, async client => {
      const user = await requireUser(ctx, env, req, res, client);
      if (!user) return { status: 401 };
      const profile = await store.getAtlasProfile(client, user.id);
      return jsonReply(res, 200, {
        ok: true,
        user: publicUser(user),
        profile,
        digest_eligible: canReceiveAtlasDigest(user),
        consent_version: ATLAS_CONSENT_VERSION,
      });
    });
  } catch (error) {
    safeStorageLog("session", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function handleLogout(ctx, req, res, url, env) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true });
  if (codes.length) return configError(res, codes);
  try {
    await withAtlasClient(ctx, env, async client => {
      const token = readAtlasSessionToken(req);
      if (token) await store.revokeAtlasSession(client, hashAtlasToken(token));
    });
    return jsonReply(res, 200, { ok: true }, {
      "Set-Cookie": clearAtlasSessionCookie(env.secureCookies),
    });
  } catch (error) {
    safeStorageLog("logout", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function handleConsent(ctx, req, res, url, env) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true });
  if (codes.length) return configError(res, codes);
  const body = await parseAtlasJsonBody(req, 8192);
  if (!body.ok) return jsonReply(res, bodyErrorStatus(body.reason), { error: "A valid request is required." });
  if (!validateConsent(body.value)) return jsonReply(res, 400, { error: "Explicit consent with the current version is required." });
  try {
    return await withAtlasClient(ctx, env, async client => {
      const user = await requireUser(ctx, env, req, res, client);
      if (!user) return { status: 401 };
      const updated = await store.optInAtlasUser(client, user.id);
      if (!updated) return jsonReply(res, 403, { error: "This account cannot opt in." });
      return jsonReply(res, 200, { ok: true, user: publicUser(updated), digest_eligible: canReceiveAtlasDigest(updated) });
    });
  } catch (error) {
    safeStorageLog("consent", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function handleProfileGet(ctx, req, res, url, env) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true });
  if (codes.length) return configError(res, codes);
  try {
    return await withAtlasClient(ctx, env, async client => {
      const user = await requireUser(ctx, env, req, res, client);
      if (!user) return { status: 401 };
      const profile = await store.getAtlasProfile(client, user.id);
      return jsonReply(res, 200, { ok: true, profile });
    });
  } catch (error) {
    safeStorageLog("profile_get", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function saveReviewedProfile(ctx, req, res, url, env, requireConfirmation) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true });
  if (codes.length) return configError(res, codes);
  const body = await parseAtlasJsonBody(req, JSON_BODY_LIMIT);
  if (!body.ok) return jsonReply(res, bodyErrorStatus(body.reason), { error: "A valid profile is required." });
  if (requireConfirmation && (body.value.confirmed !== true || !validateConsent(body.value))) {
    return jsonReply(res, 400, { error: "Review, confirmation and current consent are required." });
  }
  const validated = validateStructuredProfile(body.value);
  if (!validated.ok) return jsonReply(res, 400, { error: "A valid profile is required." });
  try {
    return await withAtlasClient(ctx, env, async client => {
      const user = await requireUser(ctx, env, req, res, client);
      if (!user) return { status: 401 };
      if (requireConfirmation) {
        const opted = await store.optInAtlasUser(client, user.id);
        if (!opted) return jsonReply(res, 403, { error: "A verified account is required." });
      }
      const profile = await store.upsertAtlasProfile(client, user.id, validated.value);
      return jsonReply(res, 200, { ok: true, profile });
    });
  } catch (error) {
    safeStorageLog("profile_save", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function handleProfilePatch(ctx, req, res, url, env) {
  return saveReviewedProfile(ctx, req, res, url, env, false);
}

async function handleProfileConfirm(ctx, req, res, url, env) {
  return saveReviewedProfile(ctx, req, res, url, env, true);
}

async function handleResume(ctx, req, res, url, env) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true, rateLimit: true });
  if (codes.length) return configError(res, codes);
  const ip = getAtlasClientIp(req, env);
  if (!ip) return jsonReply(res, 503, { error: "Unable to verify the request right now." });
  try {
    const user = await withAtlasClient(ctx, env, client => requireUser(ctx, env, req, res, client));
    if (!user) return { status: 401 };
    const limited = await withAtlasClient(ctx, env, client => withTransaction(client, async () => {
      const ipLimit = await consumeAtlasRateLimit(client, {
        bucket: "atlas_resume_ip", subject: ip, secret: env.rateLimitSecret, limit: 10, windowMinutes: 60,
      });
      const userLimit = await consumeAtlasRateLimit(client, {
        bucket: "atlas_resume_user", subject: user.id, secret: env.rateLimitSecret, limit: 20, windowMinutes: 60,
      });
      return !ipLimit.ok || !userLimit.ok;
    }));
    if (limited) return jsonReply(res, 429, { error: "Too many resume uploads. Please try again later." });
    const file = await parseAtlasResumeRequest(req);
    if (!file.ok) return jsonReply(res, bodyErrorStatus(file.reason), { error: "A valid PDF resume up to 5 MB is required." });
    const parsed = await ctx.parseResume({ bytes: file.bytes, filename: file.filename });
    if (!parsed?.ok) return jsonReply(res, 422, { error: "The PDF does not contain enough selectable text. Paste or review the profile manually." });
    return jsonReply(res, 200, {
      ok: true,
      draft: parsed.draft,
      source: parsed.source,
      warnings: parsed.warnings || [],
      total_pages: parsed.totalPages || 0,
    });
  } catch (error) {
    safeStorageLog("resume", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function handleUnsubscribeLink(ctx, req, res, url, env) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true, token: true, baseUrl: true });
  if (codes.length) return configError(res, codes);
  try {
    return await withAtlasClient(ctx, env, async client => {
      const user = await requireUser(ctx, env, req, res, client);
      if (!user) return { status: 401 };
      const token = signAtlasToken({ purpose: "unsubscribe", userId: user.id }, env.tokenSecret);
      const inserted = await store.insertAtlasUnsubscribeToken(client, { userId: user.id, token });
      if (!inserted) return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
      const link = publicAtlasUrl(env.publicBaseUrl, "/api/atlas/unsubscribe", { token });
      if (!link) return configError(res, ["base_url"]);
      return jsonReply(res, 200, { ok: true, url: link });
    });
  } catch (error) {
    safeStorageLog("unsubscribe_link", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

function unsubscribePage(token) {
  const safe = escapeAtlasHtml(token);
  return [
    "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">",
    "<title>Unsubscribe from Atlas</title></head><body>",
    "<h1>Unsubscribe from Atlas</h1>",
    "<p>Confirm to stop Atlas job digest emails. You can opt in again from your account.</p>",
    `<form method="post" action="/api/atlas/unsubscribe"><input type="hidden" name="token" value="${safe}">`,
    "<button type=\"submit\">Unsubscribe</button></form>",
    "</body></html>",
  ].join("");
}

async function handleUnsubscribePage(ctx, req, res, url, env) {
  const codes = configurationCodes(env, { database: true, token: true });
  if (codes.length) return configError(res, codes);
  const token = await parseUnsubscribeToken(req, url);
  const payload = verifyAtlasToken(token, env.tokenSecret, "unsubscribe");
  if (!payload) return htmlReply(res, 400, "<!doctype html><title>Atlas unsubscribe</title><p>This unsubscribe link is invalid.</p>");
  try {
    return await withAtlasClient(ctx, env, async client => {
      const row = await store.findAtlasUnsubscribeToken(client, hashAtlasToken(token), false);
      if (!row || row.user_id !== payload.uid) {
        return htmlReply(res, 400, "<!doctype html><title>Atlas unsubscribe</title><p>This unsubscribe link is invalid.</p>");
      }
      return htmlReply(res, 200, unsubscribePage(token));
    });
  } catch (error) {
    safeStorageLog("unsubscribe_page", error);
    return htmlReply(res, 503, "<!doctype html><title>Atlas unsubscribe</title><p>Atlas is temporarily unavailable.</p>");
  }
}

async function handleUnsubscribePost(ctx, req, res, url, env) {
  const codes = configurationCodes(env, { database: true, token: true });
  if (codes.length) return configError(res, codes);
  const token = await parseUnsubscribeToken(req, url);
  const payload = verifyAtlasToken(token, env.tokenSecret, "unsubscribe");
  if (!payload) return htmlReply(res, 400, "<!doctype html><title>Atlas unsubscribe</title><p>This unsubscribe link is invalid.</p>");
  const tokenHash = hashAtlasToken(token);
  try {
    const result = await withAtlasClient(ctx, env, client => withTransaction(client, async () => {
      const row = await store.findAtlasUnsubscribeToken(client, tokenHash, true);
      if (!row || row.user_id !== payload.uid) return { ok: false };
      const updated = await store.markAtlasUnsubscribed(client, { userId: payload.uid, tokenHash });
      return { ok: updated.tokenUpdated === 1 && updated.userUpdated === 1 };
    }));
    if (!result.ok) return htmlReply(res, 400, "<!doctype html><title>Atlas unsubscribe</title><p>This unsubscribe link is invalid or already used.</p>");
    return htmlReply(res, 200, "<!doctype html><title>Atlas unsubscribe</title><p>You are unsubscribed from Atlas job digest emails.</p>");
  } catch (error) {
    safeStorageLog("unsubscribe_post", error);
    return htmlReply(res, 503, "<!doctype html><title>Atlas unsubscribe</title><p>Atlas is temporarily unavailable.</p>");
  }
}

async function handleExport(ctx, req, res, url, env) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true });
  if (codes.length) return configError(res, codes);
  try {
    return await withAtlasClient(ctx, env, async client => {
      const user = await requireUser(ctx, env, req, res, client);
      if (!user) return { status: 401 };
      const data = await store.exportAtlasUserData(client, user.id);
      return jsonReply(res, 200, data, { "Content-Disposition": "attachment; filename=\"atlas-export.json\"" });
    });
  } catch (error) {
    safeStorageLog("export", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function handleDelete(ctx, req, res, url, env) {
  if (!isAtlasSameOrigin(req)) return jsonReply(res, 403, { error: "Invalid request origin." });
  const codes = configurationCodes(env, { database: true });
  if (codes.length) return configError(res, codes);
  const body = await parseAtlasJsonBody(req, 8192);
  if (!body.ok) return jsonReply(res, bodyErrorStatus(body.reason), { error: "A valid confirmation is required." });
  if (body.value.confirm !== "DELETE MY ATLAS DATA") {
    return jsonReply(res, 400, { error: "Type the exact confirmation phrase to delete your data." });
  }
  try {
    return await withAtlasClient(ctx, env, client => withTransaction(client, async () => {
      const user = await requireUser(ctx, env, req, res, client);
      if (!user) return null;
      await store.deleteAtlasUserData(client, user.id);
      return true;
    })) ? jsonReply(res, 200, { ok: true, message: "Your Atlas data was deleted." }, {
      "Set-Cookie": clearAtlasSessionCookie(env.secureCookies),
    }) : { status: 401 };
  } catch (error) {
    safeStorageLog("delete", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

async function handleTestMessage(ctx, req, res, url, env) {
  if (!safeAtlasSecretEqual(req.headers?.["x-atlas-scheduler-secret"], env.schedulerSecret)) {
    return jsonReply(res, 401, { error: "Unauthorized." });
  }
  const codes = configurationCodes(env, {
    database: true, rateLimit: true, token: true, scheduler: true,
    testRecipient: true, email: true, baseUrl: true,
  });
  if (codes.length) return configError(res, codes);
  try {
    const result = await withAtlasClient(ctx, env, client => withTransaction(client, async () => {
      const limit = await consumeAtlasRateLimit(client, {
        bucket: "atlas_test_message",
        subject: "single_recipient",
        secret: env.rateLimitSecret,
        limit: 3,
        windowMinutes: 60,
      });
      if (!limit.ok) return { limited: true };
      const user = await store.findAtlasUserByEmail(client, env.testRecipient);
      if (!user || !canReceiveAtlasDigest(user)) return { ineligible: true };
      const token = signAtlasToken({ purpose: "unsubscribe", userId: user.id }, env.tokenSecret);
      const inserted = await store.insertAtlasUnsubscribeToken(client, { userId: user.id, token });
      if (!inserted) return { failed: true };
      return { user, token };
    }));
    if (result.limited) return jsonReply(res, 429, { error: "Too many test messages. Please try again later." });
    if (result.ineligible) return jsonReply(res, 409, { error: "The configured test recipient is not eligible to receive mail." });
    if (result.failed) return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
    const unsubscribeUrl = publicAtlasUrl(env.publicBaseUrl, "/api/atlas/unsubscribe", { token: result.token });
    const headers = atlasUnsubscribeHeaders(unsubscribeUrl);
    const message = buildAtlasTestMessage(unsubscribeUrl);
    if (!unsubscribeUrl || !headers["List-Unsubscribe"] || !message) return configError(res, ["https_base_url"]);
    const idempotencyKey = `atlas-test-message-${result.user.id}-${new Date().toISOString().slice(0, 13)}`;
    const sent = await ctx.sendEmail({
      to: env.testRecipient,
      subject: message.subject,
      text: message.text,
      headers,
      idempotencyKey,
    });
    if (!sent?.ok) {
      return jsonReply(res, sent?.reason === "not_configured" ? 503 : 502, { error: "We could not send the test message. Please try again later." });
    }
    return jsonReply(res, 202, { ok: true, message: "A test message was sent to the configured recipient." });
  } catch (error) {
    safeStorageLog("test_message", error);
    return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
  }
}

export function createAtlasHandler(options = {}) {
  const fetchFn = options.fetchFn || ((...args) => fetch(...args));
  const ctx = {
    getEnv: options.getEnv || (() => atlasEnvironmentConfig()),
    getPool: options.getPool || defaultGetPool,
    parseResume: options.parseResume,
    sendEmail: options.sendEmail,
  };
  if (!ctx.sendEmail) {
    ctx.sendEmail = createAtlasEmailSender({
      fetchFn,
      getConfig: () => {
        const env = ctx.getEnv();
        return { apiKey: env.resendApiKey, from: env.fromEmail };
      },
    });
  }
  if (!ctx.parseResume) {
    ctx.parseResume = createResumeDraftParser({
      fetchFn,
      getConfig: () => {
        const env = ctx.getEnv();
        return { apiKey: env.groqApiKey, model: env.groqModel };
      },
    });
  }
  const routes = {
    "/": { GET: (c, q, s) => handleHealth(c, s) },
    "/health": { GET: (c, q, s) => handleHealth(c, s) },
    "/auth/request-link": { POST: handleRequestLink },
    "/auth/verify": { GET: handleVerify },
    "/session": { GET: handleSession },
    "/logout": { POST: handleLogout },
    "/auth/consent": { POST: handleConsent },
    "/opt-in": { POST: handleConsent },
    "/profile": { GET: handleProfileGet, PATCH: (c, q, s, u, e) => handleProfilePatch(c, q, s, u, e) },
    "/profile/resume": { POST: handleResume },
    "/profile/confirm": { POST: handleProfileConfirm },
    "/account/unsubscribe-link": { GET: handleUnsubscribeLink },
    "/unsubscribe": { GET: handleUnsubscribePage, POST: handleUnsubscribePost },
    "/export": { GET: handleExport },
    "/account/delete": { POST: handleDelete },
    "/internal/test-message": { POST: handleTestMessage },
  };
  return async function atlasHandler(req, res) {
    setSecurityHeaders(res);
    const env = ctx.getEnv();
    const { path, url } = routeFromRequest(req);
    const route = routes[path];
    if (!route) return jsonReply(res, 404, { error: "Not found." });
    const handler = route[req.method];
    if (!handler) return methodNotAllowed(res, Object.keys(route).join(", "));
    try {
      return await handler(ctx, req, res, url, env);
    } catch (error) {
      safeStorageLog(path, error);
      return jsonReply(res, 503, { error: "Atlas is temporarily unavailable." });
    }
  };
}

export const handler = createAtlasHandler();
