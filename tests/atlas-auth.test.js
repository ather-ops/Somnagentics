import test from "node:test";
import assert from "node:assert/strict";
import {
  ATLAS_CONSENT_TEXT,
  ATLAS_CONSENT_VERSION,
  ATLAS_SESSION_COOKIE,
  atlasEnvironmentConfig,
  atlasSessionCookie,
  canReceiveAtlasDigest,
  clearAtlasSessionCookie,
  cleanAtlasName,
  consumeAtlasRateLimit,
  getAtlasClientIp,
  getAuthenticatedAtlasUser,
  hashAtlasToken,
  hashRateLimitSubject,
  isAtlasSameOrigin,
  isOpaqueAtlasToken,
  isValidAtlasBaseUrl,
  newOpaqueAtlasToken,
  normalizeEmail,
  publicAtlasUrl,
  readAtlasCookie,
  safeAtlasSecretEqual,
  signAtlasToken,
  validateConsent,
  verifyAtlasToken,
} from "../server/atlas-auth.js";

const SECRET = "a".repeat(40);
const USER_ID = "11111111-1111-4111-8111-111111111111";

function eligibleUser(overrides = {}) {
  return {
    status: "active",
    email_verified_at: "2026-12-15T10:00:00.000Z",
    consent_at: "2026-12-15T10:01:00.000Z",
    consent_text_version: ATLAS_CONSENT_VERSION,
    unsubscribed_at: null,
    deleted_at: null,
    ...overrides,
  };
}

test("email and name normalization are bounded and reject hostile shapes", () => {
  assert.equal(normalizeEmail("  Person@Example.COM "), "person@example.com");
  assert.equal(normalizeEmail("bad"), null);
  assert.equal(normalizeEmail(`a${"x".repeat(300)}@example.com`), null);
  assert.equal(cleanAtlasName("  A <script> B  "), "A script B");
  assert.equal(cleanAtlasName(42), "");
  assert.equal(cleanAtlasName("x".repeat(300)).length, 120);
});

test("consent text and version are explicit and stable", () => {
  assert.equal(ATLAS_CONSENT_VERSION, "atlas-consent-v1");
  assert.match(ATLAS_CONSENT_TEXT, /unsubscribe or delete my data/);
  assert.match(ATLAS_CONSENT_TEXT, /Atlas does not apply to jobs/);
  assert.doesNotMatch(ATLAS_CONSENT_TEXT, /\p{Extended_Pictographic}/u);
});

test("validateConsent accepts only explicit current-version consent", () => {
  assert.equal(validateConsent({ accepted: true, version: ATLAS_CONSENT_VERSION }), true);
  assert.equal(validateConsent({ consentAccepted: true, consentTextVersion: ATLAS_CONSENT_VERSION }), true);
  assert.equal(validateConsent({ consent: true, version: ATLAS_CONSENT_VERSION }), true);
  assert.equal(validateConsent({ accepted: "yes", version: ATLAS_CONSENT_VERSION }), false);
  assert.equal(validateConsent({ accepted: true, version: "old" }), false);
  assert.equal(validateConsent(null), false);
});

test("opaque tokens and hashes have the expected shape", () => {
  const token = newOpaqueAtlasToken();
  assert.equal(isOpaqueAtlasToken(token), true);
  assert.equal(token.length, 43);
  assert.match(hashAtlasToken(token), /^[0-9a-f]{64}$/);
  assert.equal(hashAtlasToken(token), hashAtlasToken(token));
  assert.equal(isOpaqueAtlasToken("short"), false);
  assert.equal(isOpaqueAtlasToken(`${token}!<>`), false);
});

test("signed unsubscribe tokens verify purpose, secret, payload and integrity", () => {
  const token = signAtlasToken({ purpose: "unsubscribe", userId: USER_ID, now: 123 }, SECRET);
  const payload = verifyAtlasToken(token, SECRET, "unsubscribe");
  assert.equal(payload.uid, USER_ID);
  assert.equal(payload.purpose, "unsubscribe");
  assert.equal(payload.iat, 123);
  const [body, signature] = token.split(".");
  assert.equal(verifyAtlasToken(`${body}x.${signature}`, SECRET, "unsubscribe"), null);
  assert.equal(verifyAtlasToken(`${body}.${signature}x`, SECRET, "unsubscribe"), null);
  assert.equal(verifyAtlasToken(token, "b".repeat(40), "unsubscribe"), null);
  assert.equal(verifyAtlasToken(token, SECRET, "sign_in"), null);
  assert.equal(verifyAtlasToken("not-a-token", SECRET, "unsubscribe"), null);
  assert.throws(() => signAtlasToken({ purpose: "sign_in", userId: USER_ID }, SECRET), /invalid_atlas_token_payload/);
  assert.throws(() => signAtlasToken({ purpose: "unsubscribe", userId: "not-a-uuid" }, SECRET), /invalid_atlas_token_payload/);
  assert.throws(() => signAtlasToken({ purpose: "unsubscribe", userId: USER_ID }, "short"), /missing_atlas_token_secret/);
});

test("internal secret comparison is constant time and rejects short or missing secrets", () => {
  const expected = "z".repeat(40);
  assert.equal(safeAtlasSecretEqual(expected, expected), true);
  assert.equal(safeAtlasSecretEqual(`${expected}x`, expected), false);
  assert.equal(safeAtlasSecretEqual("short", expected), false);
  assert.equal(safeAtlasSecretEqual(expected, "short"), false);
  assert.equal(safeAtlasSecretEqual(undefined, expected), false);
  assert.equal(safeAtlasSecretEqual(expected, undefined), false);
});

test("session cookies are HttpOnly and clear safely", () => {
  const token = newOpaqueAtlasToken();
  const cookie = atlasSessionCookie(token, 120, true);
  assert.match(cookie, new RegExp(`^${ATLAS_SESSION_COOKIE}=${token}`));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.equal(readAtlasCookie(cookie), token);
  assert.match(clearAtlasSessionCookie(false), /Max-Age=0/);
  assert.doesNotMatch(clearAtlasSessionCookie(false), /Secure/);
});

test("same-origin rules allow browser GET fallback but reject cross-site POST", () => {
  assert.equal(isAtlasSameOrigin({ method: "POST", headers: { host: "atlas.example", origin: "https://atlas.example" } }), true);
  assert.equal(isAtlasSameOrigin({ method: "GET", headers: { host: "atlas.example", "sec-fetch-site": "same-origin" } }), true);
  assert.equal(isAtlasSameOrigin({ method: "POST", headers: { host: "atlas.example" } }), false);
  assert.equal(isAtlasSameOrigin({ method: "POST", headers: { host: "atlas.example", origin: "https://evil.example" } }), false);
  assert.equal(isAtlasSameOrigin({ method: "POST", headers: { host: "localhost:3000", origin: "http://localhost:3000" } }), true);
  assert.equal(isAtlasSameOrigin({ method: "POST", headers: { host: "atlas.example", origin: "not-a-url" } }), false);
});

test("public links use a validated base and never an arbitrary host header", () => {
  assert.equal(isValidAtlasBaseUrl("https://atlas.example"), true);
  assert.equal(isValidAtlasBaseUrl("http://localhost:3000"), true);
  assert.equal(isValidAtlasBaseUrl("https://atlas.example/path"), false);
  assert.equal(isValidAtlasBaseUrl("https://user:pass@atlas.example"), false);
  assert.equal(isValidAtlasBaseUrl("https://atlas.example:8443"), false);
  assert.equal(isValidAtlasBaseUrl("http://evil.example"), false);
  assert.equal(publicAtlasUrl("https://atlas.example", "/api/atlas/auth/verify", { token: "abc" }), "https://atlas.example/api/atlas/auth/verify?token=abc");
  assert.equal(publicAtlasUrl("javascript:alert(1)", "/x"), null);
});

test("digest gate requires verification, active status, current consent and no unsubscribe", () => {
  assert.equal(canReceiveAtlasDigest(eligibleUser()), true);
  assert.equal(canReceiveAtlasDigest(eligibleUser({ status: "paused" })), false);
  assert.equal(canReceiveAtlasDigest(eligibleUser({ email_verified_at: null })), false);
  assert.equal(canReceiveAtlasDigest(eligibleUser({ consent_at: null })), false);
  assert.equal(canReceiveAtlasDigest(eligibleUser({ consent_text_version: "old" })), false);
  assert.equal(canReceiveAtlasDigest(eligibleUser({ unsubscribed_at: new Date() })), false);
  assert.equal(canReceiveAtlasDigest(eligibleUser({ deleted_at: new Date() })), false);
  assert.equal(canReceiveAtlasDigest(null), false);
});

test("environment config reads server-only values and Atlas model override", () => {
  const config = atlasEnvironmentConfig({
    DATABASE_URL: "db",
    RATE_LIMIT_SECRET: "r".repeat(40),
    ATLAS_TOKEN_SECRET: "t".repeat(40),
    ATLAS_SCHEDULER_SECRET: "s".repeat(40),
    ATLAS_TEST_RECIPIENT: " Person@Example.COM ",
    RESEND_API_KEY: "resend",
    ATLAS_FROM_EMAIL: "Atlas <atlas@example.com>",
    ATLAS_PUBLIC_BASE_URL: "https://atlas.example",
    GROQ_API_KEY: "groq",
    ATLAS_GROQ_MODEL: "atlas-model",
    GROQ_MODEL: "alerti-model",
    VERCEL: "1",
  });
  assert.equal(config.groqModel, "atlas-model");
  assert.equal(config.secureCookies, true);
  assert.equal(config.vercel, true);
  assert.equal(config.publicBaseUrl, "https://atlas.example");
  assert.equal(config.schedulerSecret, "s".repeat(40));
  assert.equal(config.testRecipient, "person@example.com");
  assert.equal(atlasEnvironmentConfig({ GROQ_MODEL: "alerti-model" }).groqModel, "alerti-model");
  assert.equal(atlasEnvironmentConfig({}).groqModel, "openai/gpt-oss-120b");
});

test("client IP and rate-limit subjects hide raw values", () => {
  assert.equal(getAtlasClientIp({ headers: { "x-vercel-forwarded-for": "203.0.113.1, 10.0.0.1" } }, { vercel: true }), "203.0.113.1");
  assert.equal(getAtlasClientIp({ socket: { remoteAddress: "127.0.0.1" } }, {}), "127.0.0.1");
  const first = hashRateLimitSubject(SECRET, "bucket", "person@example.com");
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.equal(first, hashRateLimitSubject(SECRET, "bucket", "person@example.com"));
  assert.notEqual(first, hashRateLimitSubject(SECRET, "other", "person@example.com"));
  assert.equal(hashRateLimitSubject("short", "bucket", "subject"), null);
  assert.equal(hashRateLimitSubject(SECRET, "bucket", ""), null);
});

test("rate-limit SQL stores only an HMAC subject hash and window", async () => {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      return { rows: [{ count: 4 }], rowCount: 1 };
    },
  };
  const result = await consumeAtlasRateLimit(client, {
    bucket: "atlas_sign_in_ip",
    subject: "person@example.com",
    secret: SECRET,
    limit: 10,
    windowMinutes: 30,
  });
  assert.deepEqual(result, { ok: true, count: 4 });
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /ON CONFLICT \(bucket, subject_hash\)/);
  assert.match(calls[0].sql, /make_interval\(mins => \$3::int\)/);
  assert.equal(calls[0].params[0], "atlas_sign_in_ip");
  assert.match(calls[0].params[1], /^[0-9a-f]{64}$/);
  assert.equal(calls[0].params[1].includes("person@example.com"), false);
  assert.equal(calls[0].params[2], 30);
  const blockedClient = { async query() { return { rows: [{ count: 11 }] }; } };
  assert.equal((await consumeAtlasRateLimit(blockedClient, { bucket: "b", subject: "x", secret: SECRET, limit: 10 })).ok, false);
});

test("session lookup requires a valid cookie hash and never accepts a client user id", async () => {
  const token = newOpaqueAtlasToken();
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (/FROM public\.atlas_sessions/.test(sql)) {
        return { rows: [{ id: USER_ID, email: "person@example.com" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };
  assert.equal(await getAuthenticatedAtlasUser({ headers: {} }, client), null);
  assert.equal(calls.length, 0);
  const user = await getAuthenticatedAtlasUser({ headers: { cookie: `${ATLAS_SESSION_COOKIE}=${token}` } }, client);
  assert.equal(user.id, USER_ID);
  assert.match(calls[0].sql, /s\.token_hash = \$1/);
  assert.equal(calls[0].params[0], hashAtlasToken(token));
  assert.equal(calls[0].params[0].includes(token), false);
  assert.match(calls[1].sql, /SET last_seen_at = now\(\)/);
});
