import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createAtlasHandler } from "../server/atlas-http.js";
import { ATLAS_CONSENT_VERSION, ATLAS_SESSION_COOKIE, hashAtlasToken } from "../server/atlas-auth.js";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const SECRET = "s".repeat(40);

function makeEnv(overrides = {}) {
  return {
    databaseUrl: "db-url",
    rateLimitSecret: "r".repeat(40),
    tokenSecret: SECRET,
    schedulerSecret: "i".repeat(40),
    testRecipient: "a@example.com",
    resendApiKey: "test-resend-key",
    fromEmail: "atlas@example.com",
    publicBaseUrl: "https://atlas.example",
    groqApiKey: "",
    groqModel: "strict-model",
    secureCookies: false,
    vercel: false,
    ...overrides,
  };
}

function makeUser(overrides = {}) {
  return {
    id: USER_A,
    email: "a@example.com",
    name: "",
    timezone: "Asia/Kolkata",
    status: "active",
    email_verified_at: new Date("2026-12-15T10:00:00.000Z"),
    consent_at: new Date("2026-12-15T10:01:00.000Z"),
    consent_text_version: ATLAS_CONSENT_VERSION,
    unsubscribed_at: null,
    deleted_at: null,
    created_at: new Date("2026-12-15T09:00:00.000Z"),
    ...overrides,
  };
}

function makeProfile(userId, overrides = {}) {
  return {
    user_id: userId,
    skills: ["python"],
    education: [],
    projects: [],
    certifications: [],
    experience_years: 0,
    target_roles: ["Data Analyst"],
    locations: ["Bengaluru"],
    employment_type: "any",
    remote_ok: false,
    experience_level: "entry",
    min_stipend: 0,
    threshold: 80,
    profile_version: 1,
    resume_filename: null,
    confirmed_at: new Date("2026-12-15T10:00:00.000Z"),
    updated_at: new Date("2026-12-15T10:00:00.000Z"),
    ...overrides,
  };
}

function emptyResult() {
  return { rows: [], rowCount: 0 };
}

function createMemoryClient(state) {
  return {
    release() {},
    async query(sql, params = []) {
      const compact = sql.replace(/\s+/g, " ").trim();
      state.queries.push({ sql: compact, params });
      if (/^BEGIN$/i.test(compact) || /^COMMIT$/i.test(compact) || /^ROLLBACK$/i.test(compact)) return emptyResult();

      if (/INSERT INTO public\.atlas_rate_limits AS limits/i.test(compact)) {
        const key = `${params[0]}:${params[1]}`;
        const count = state.rateLimitCount !== undefined
          ? state.rateLimitCount
          : (state.rateLimitCounts.get(key) || 0) + 1;
        state.rateLimitCounts.set(key, count);
        return { rows: [{ count }], rowCount: 1 };
      }

      if (/INSERT INTO public\.atlas_users/i.test(compact)) {
        const existing = [...state.users.values()].find(user => user.email === params[1]);
        if (existing) return emptyResult();
        const user = makeUser({
          id: randomUUID(),
          email: params[1],
          name: params[2] || "",
          timezone: params[3] || "Asia/Kolkata",
          consent_text_version: params[4] || ATLAS_CONSENT_VERSION,
          email_verified_at: null,
          consent_at: null,
        });
        state.users.set(user.id, user);
        return { rows: [user], rowCount: 1 };
      }

      if (/FROM public\.atlas_users WHERE email = \$1 LIMIT 1/i.test(compact)) {
        const user = [...state.users.values()].find(item => item.email === params[0]);
        return user ? { rows: [user], rowCount: 1 } : emptyResult();
      }

      if (/FROM public\.atlas_users WHERE id = \$1/i.test(compact)) {
        const user = state.users.get(params[0]);
        return user ? { rows: [user], rowCount: 1 } : emptyResult();
      }

      if (/SET email_verified_at = COALESCE/i.test(compact)) {
        const user = state.users.get(params[0]);
        if (!user || user.deleted_at || user.status === "unsubscribed") return emptyResult();
        if (!user.email_verified_at) user.email_verified_at = new Date();
        user.consent_at = new Date();
        user.consent_text_version = params[1];
        if (user.status !== "paused") user.status = "active";
        user.unsubscribed_at = null;
        return { rows: [user], rowCount: 1 };
      }

      if (/UPDATE public\.atlas_users SET status = 'active'/i.test(compact)) {
        const user = state.users.get(params[0]);
        if (!user || !user.email_verified_at || user.deleted_at) return emptyResult();
        user.status = "active";
        user.unsubscribed_at = null;
        user.consent_at = new Date();
        user.consent_text_version = params[1];
        return { rows: [user], rowCount: 1 };
      }

      if (/UPDATE public\.atlas_users SET status = 'unsubscribed'/i.test(compact)) {
        const user = state.users.get(params[0]);
        if (!user || user.deleted_at) return emptyResult();
        user.status = "unsubscribed";
        user.unsubscribed_at = new Date();
        user.consent_at = null;
        return { rows: [{ id: user.id }], rowCount: 1 };
      }

      if (/UPDATE public\.atlas_users SET email = \$2/i.test(compact)) {
        const user = state.users.get(params[0]);
        if (!user) return emptyResult();
        user.email = params[1];
        user.name = "";
        user.email_verified_at = null;
        user.status = "deleted";
        user.consent_at = null;
        user.unsubscribed_at = new Date();
        user.deleted_at = new Date();
        return { rows: [{ id: user.id }], rowCount: 1 };
      }

      if (/INSERT INTO public\.atlas_email_tokens/i.test(compact)) {
        const unsubscribe = /'unsubscribe'/.test(compact);
        const tokenHash = params[2];
        const row = {
          id: randomUUID(),
          user_id: params[1],
          token_hash: tokenHash,
          purpose: unsubscribe ? "unsubscribe" : params[3],
          expires_at: unsubscribe ? null : new Date(Date.now() + Number(params[4] || 0) * 1000),
          consumed_at: null,
          metadata: JSON.parse(params[unsubscribe ? 3 : 5] || "{}"),
          created_at: new Date(),
        };
        state.emailTokens.set(tokenHash, row);
        return { rows: [{ id: row.id, expires_at: row.expires_at }], rowCount: 1 };
      }

      if (/SET consumed_at = now\(\).*WHERE token_hash = \$1.*user_id = \$2.*purpose = 'unsubscribe'/i.test(compact)) {
        const row = state.emailTokens.get(params[0]);
        if (!row || row.user_id !== params[1] || row.consumed_at) return emptyResult();
        row.consumed_at = new Date();
        return { rows: [{ id: row.id }], rowCount: 1 };
      }

      if (/SET consumed_at = now\(\).*WHERE user_id = \$1.*purpose IN \('sign_in', 'verify_email'\)/i.test(compact)) {
        for (const row of state.emailTokens.values()) {
          if (row.user_id === params[0] && ["sign_in", "verify_email"].includes(row.purpose) && !row.consumed_at) {
            row.consumed_at = new Date();
          }
        }
        return emptyResult();
      }

      if (/SET consumed_at = now\(\).*WHERE id = \$1/i.test(compact)) {
        for (const row of state.emailTokens.values()) {
          if (row.id === params[0]) row.consumed_at = new Date();
        }
        return emptyResult();
      }

      if (/FROM public\.atlas_email_tokens WHERE token_hash = \$1 AND purpose IN \('sign_in', 'verify_email'\)/i.test(compact)) {
        const row = state.emailTokens.get(params[0]);
        const valid = row && !row.consumed_at && row.expires_at && row.expires_at > new Date();
        return valid ? { rows: [row], rowCount: 1 } : emptyResult();
      }

      if (/FROM public\.atlas_email_tokens WHERE token_hash = \$1 AND purpose = 'unsubscribe'/i.test(compact)) {
        const row = state.emailTokens.get(params[0]);
        const valid = row && !row.consumed_at && row.expires_at === null;
        return valid ? { rows: [row], rowCount: 1 } : emptyResult();
      }

      if (/FROM public\.atlas_email_tokens WHERE user_id = \$1/i.test(compact)) {
        const rows = [...state.emailTokens.values()]
          .filter(row => row.user_id === params[0])
          .map(({ token_hash, ...safe }) => safe);
        return { rows, rowCount: rows.length };
      }

      if (/INSERT INTO public\.atlas_sessions/i.test(compact)) {
        const row = {
          id: randomUUID(),
          user_id: params[1],
          token_hash: params[2],
          created_at: new Date(),
          last_seen_at: new Date(),
          expires_at: new Date(Date.now() + Number(params[3] || 0) * 1000),
          revoked_at: null,
        };
        state.sessions.set(row.token_hash, row);
        return { rows: [{ expires_at: row.expires_at }], rowCount: 1 };
      }

      if (/FROM public\.atlas_sessions s JOIN public\.atlas_users u/i.test(compact)) {
        const session = state.sessions.get(params[0]);
        const user = session && state.users.get(session.user_id);
        if (!session || session.revoked_at || session.expires_at <= new Date() || !user || user.deleted_at) return emptyResult();
        return { rows: [{ ...user, session_expires_at: session.expires_at }], rowCount: 1 };
      }

      if (/UPDATE public\.atlas_sessions SET last_seen_at = now\(\)/i.test(compact)) return emptyResult();
      if (/UPDATE public\.atlas_sessions SET revoked_at = now\(\)/i.test(compact)) {
        const session = state.sessions.get(params[0]);
        if (session) session.revoked_at = new Date();
        return emptyResult();
      }

      if (/FROM public\.atlas_sessions WHERE user_id = \$1/i.test(compact)) {
        const rows = [...state.sessions.values()]
          .filter(row => row.user_id === params[0])
          .map(({ token_hash, ...safe }) => safe);
        return { rows, rowCount: rows.length };
      }

      if (/INSERT INTO public\.atlas_profiles/i.test(compact)) {
        const existing = state.profiles.get(params[0]);
        const row = {
          user_id: params[0],
          skills: params[1],
          education: JSON.parse(params[2] || "[]"),
          projects: JSON.parse(params[3] || "[]"),
          certifications: params[4],
          experience_years: params[5],
          target_roles: params[6],
          locations: params[7],
          employment_type: params[8],
          remote_ok: params[9],
          experience_level: params[10],
          min_stipend: params[11],
          threshold: params[12],
          profile_version: existing ? existing.profile_version + 1 : 1,
          resume_filename: params[13] ?? existing?.resume_filename ?? null,
          confirmed_at: new Date(),
          updated_at: new Date(),
        };
        state.profiles.set(row.user_id, row);
        return { rows: [row], rowCount: 1 };
      }

      if (/FROM public\.atlas_profiles WHERE user_id = \$1/i.test(compact)) {
        const profile = state.profiles.get(params[0]);
        return profile ? { rows: [profile], rowCount: 1 } : emptyResult();
      }

      if (/DELETE FROM/i.test(compact)) {
        const userId = params[0];
        state.profiles.delete(userId);
        for (const [key, session] of state.sessions) if (session.user_id === userId) state.sessions.delete(key);
        for (const [key, token] of state.emailTokens) if (token.user_id === userId) state.emailTokens.delete(key);
        return emptyResult();
      }

      return emptyResult();
    },
  };
}

function createHarness(options = {}) {
  const env = makeEnv(options.env);
  const state = {
    users: new Map(),
    sessions: new Map(),
    emailTokens: new Map(),
    profiles: new Map(),
    rateLimitCounts: new Map(),
    rateLimitCount: options.rateLimitCount,
    queries: [],
    emails: [],
    parseResumeCalls: [],
  };
  for (const user of options.users || [makeUser()]) state.users.set(user.id, user);
  for (const profile of options.profiles || []) state.profiles.set(profile.user_id, profile);
  for (const session of options.sessions || []) {
    const tokenHash = hashAtlasToken(session.token);
    state.sessions.set(tokenHash, {
      id: randomUUID(),
      user_id: session.userId,
      token_hash: tokenHash,
      created_at: new Date(),
      last_seen_at: new Date(),
      expires_at: new Date(Date.now() + 3600000),
      revoked_at: null,
    });
  }
  for (const token of options.emailTokens || []) state.emailTokens.set(token.token_hash, token);
  const client = createMemoryClient(state);
  const pool = { async connect() { return client; } };
  const sendEmail = options.sendEmail || (async payload => {
    state.emails.push(payload);
    return { ok: true, providerMessageId: "provider-message" };
  });
  const parseResume = options.parseResume || (async payload => {
    state.parseResumeCalls.push(payload);
    return { ok: true, draft: { skills: ["python"], threshold: 80 }, source: "fallback", warnings: [], totalPages: 1 };
  });
  const handler = createAtlasHandler({
    getPool: () => pool,
    getEnv: () => env,
    sendEmail,
    parseResume,
  });
  return { handler, state, env, client, pool };
}

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(value) { this.body = value; },
  };
}

function makeReq(options = {}) {
  const {
    method = "GET",
    url = "/api/atlas/health",
    headers = {},
    body,
    cookie,
    sameOrigin = true,
  } = options;
  const finalHeaders = { host: "atlas.example", ...headers };
  if (sameOrigin && !finalHeaders.origin) finalHeaders.origin = "https://atlas.example";
  if (cookie) finalHeaders.cookie = `${ATLAS_SESSION_COOKIE}=${cookie}`;
  return {
    method,
    url,
    headers: finalHeaders,
    body,
    socket: { remoteAddress: "127.0.0.1" },
    async *[Symbol.asyncIterator]() {
      if (body === undefined) return;
      if (Buffer.isBuffer(body)) yield body;
      else yield Buffer.from(typeof body === "string" ? body : JSON.stringify(body), "utf8");
    },
  };
}

async function call(handler, options) {
  const res = makeRes();
  await handler(makeReq(options), res);
  return res;
}

function json(res) {
  return typeof res.body === "string" ? JSON.parse(res.body) : res.body;
}

function tokenFromEmail(email) {
  const line = email.text.split("\n").find(value => value.startsWith("https://"));
  return new URL(line).searchParams.get("token");
}

function multipartPdf(bytes, boundary = "----atlas-http") {
  return Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="resume"; filename="resume.pdf"\r\nContent-Type: application/pdf\r\n\r\n`, "latin1"),
    bytes,
    Buffer.from(`\r\n--${boundary}--\r\n`, "latin1"),
  ]);
}

test("health responds without database access and rejects other methods without CORS", async () => {
  const { handler, state } = createHarness();
  const ok = await call(handler, { url: "/api/atlas/health" });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(json(ok), { ok: true, service: "atlas", phase: 2 });
  assert.equal(state.queries.length, 0);
  const wrong = await call(handler, { method: "POST", url: "/api/atlas/health" });
  assert.equal(wrong.statusCode, 405);
  assert.equal(wrong.headers.allow, "GET");
  assert.equal(ok.headers["access-control-allow-origin"], undefined);
  const missing = await call(handler, { url: "/api/atlas/does-not-exist" });
  assert.equal(missing.statusCode, 404);
});

test("configuration gaps fail safely before any query", async () => {
  const { handler, state } = createHarness({ env: { databaseUrl: "" } });
  const res = await call(handler, {
    method: "POST",
    url: "/api/atlas/auth/request-link",
    headers: { "content-type": "application/json" },
    body: { email: "a@example.com", accepted: true, version: ATLAS_CONSENT_VERSION },
  });
  assert.equal(res.statusCode, 503);
  assert.equal(json(res).error, "Atlas is not configured yet.");
  assert.equal(state.queries.length, 0);
  assert.equal(state.emails.length, 0);
});

test("request-link validates origin, consent and JSON", async () => {
  const { handler, state } = createHarness();
  const badOrigin = await call(handler, {
    method: "POST",
    url: "/api/atlas/auth/request-link",
    headers: { "content-type": "application/json", origin: "https://evil.example" },
    body: { email: "a@example.com", accepted: true, version: ATLAS_CONSENT_VERSION },
  });
  assert.equal(badOrigin.statusCode, 403);
  const badConsent = await call(handler, {
    method: "POST",
    url: "/api/atlas/auth/request-link",
    headers: { "content-type": "application/json" },
    body: { email: "a@example.com", accepted: false, version: ATLAS_CONSENT_VERSION },
  });
  assert.equal(badConsent.statusCode, 400);
  const badJson = await call(handler, {
    method: "POST",
    url: "/api/atlas/auth/request-link",
    headers: { "content-type": "application/json" },
    body: "not json",
  });
  assert.equal(badJson.statusCode, 400);
  assert.equal(state.emails.length, 0);
});

test("request-link creates one hashed token, sends a generic link and hides PII in rate limits", async () => {
  const { handler, state } = createHarness({ users: [] });
  const res = await call(handler, {
    method: "POST",
    url: "/api/atlas/auth/request-link",
    headers: { "content-type": "application/json" },
    body: { email: "  Person@Example.COM ", name: "Person", accepted: true, version: ATLAS_CONSENT_VERSION },
  });
  assert.equal(res.statusCode, 202);
  assert.equal(json(res).ok, true);
  assert.equal(JSON.stringify(json(res)).includes("person@example.com"), false);
  assert.equal(JSON.stringify(json(res)).includes("token"), false);
  assert.equal(state.emails.length, 1);
  const email = state.emails[0];
  assert.equal(email.to, "person@example.com");
  assert.match(email.subject, /Verify/);
  const token = tokenFromEmail(email);
  assert.match(token, /^[A-Za-z0-9_-]{40,100}$/);
  assert.match(email.idempotencyKey, /^atlas-sign-in-[0-9a-f]{48}$/);
  assert.equal(email.text.includes("https://atlas.example/api/atlas/auth/verify?token="), true);
  const tokenRows = [...state.emailTokens.values()];
  assert.equal(tokenRows.length, 1);
  assert.equal(tokenRows[0].token_hash, hashAtlasToken(token));
  assert.equal(tokenRows[0].purpose, "verify_email");
  assert.equal(tokenRows[0].metadata.consent_version, ATLAS_CONSENT_VERSION);
  const rateQueries = state.queries.filter(query => query.sql.includes("INSERT INTO public.atlas_rate_limits"));
  assert.equal(rateQueries.length, 2);
  for (const query of rateQueries) {
    assert.match(query.params[1], /^[0-9a-f]{64}$/);
    assert.equal(query.params[1].includes("person@example.com"), false);
  }
});

test("unsubscribed users and blocked rate limits receive no email or token", async () => {
  const suppressed = createHarness({ users: [makeUser({ status: "unsubscribed", unsubscribed_at: new Date() })] });
  const suppressedRes = await call(suppressed.handler, {
    method: "POST",
    url: "/api/atlas/auth/request-link",
    headers: { "content-type": "application/json" },
    body: { email: "a@example.com", accepted: true, version: ATLAS_CONSENT_VERSION },
  });
  assert.equal(suppressedRes.statusCode, 202);
  assert.equal(suppressed.state.emails.length, 0);
  assert.equal(suppressed.state.emailTokens.size, 0);
  const limited = createHarness({ users: [], rateLimitCount: 11 });
  const limitedRes = await call(limited.handler, {
    method: "POST",
    url: "/api/atlas/auth/request-link",
    headers: { "content-type": "application/json" },
    body: { email: "a@example.com", accepted: true, version: ATLAS_CONSENT_VERSION },
  });
  assert.equal(limitedRes.statusCode, 429);
  assert.equal(limited.state.emails.length, 0);
  assert.equal(limited.state.emailTokens.size, 0);
});

test("email provider failure is never reported as a successful sign-in", async () => {
  const { handler } = createHarness({
    users: [],
    sendEmail: async () => ({ ok: false, reason: "provider_rejected" }),
  });
  const res = await call(handler, {
    method: "POST",
    url: "/api/atlas/auth/request-link",
    headers: { "content-type": "application/json" },
    body: { email: "a@example.com", accepted: true, version: ATLAS_CONSENT_VERSION },
  });
  assert.equal(res.statusCode, 502);
  assert.match(json(res).error, /could not send/);
});

test("verification consumes a token once, sets consent and creates a session cookie", async () => {
  const { handler, state } = createHarness({ users: [] });
  await call(handler, {
    method: "POST",
    url: "/api/atlas/auth/request-link",
    headers: { "content-type": "application/json" },
    body: { email: "a@example.com", accepted: true, version: ATLAS_CONSENT_VERSION },
  });
  const token = tokenFromEmail(state.emails[0]);
  const first = await call(handler, { url: `/api/atlas/auth/verify?token=${token}`, sameOrigin: false });
  assert.equal(first.statusCode, 303);
  assert.equal(first.headers.location, "https://atlas.example/atlas/app/agent?verified=1");
  assert.equal(first.headers.location.includes(token), false);
  assert.match(first.headers["set-cookie"], /atlas_session=/);
  assert.match(first.headers["set-cookie"], /HttpOnly/);
  assert.equal(state.sessions.size, 1);
  const user = [...state.users.values()][0];
  assert.ok(user.email_verified_at);
  assert.ok(user.consent_at);
  assert.equal(user.consent_text_version, ATLAS_CONSENT_VERSION);
  const tokenRow = [...state.emailTokens.values()][0];
  assert.ok(tokenRow.consumed_at);
  const second = await call(handler, { url: `/api/atlas/auth/verify?token=${token}`, sameOrigin: false });
  assert.equal(second.statusCode, 400);
  assert.equal(state.sessions.size, 1);
  const invalid = await call(handler, { url: "/api/atlas/auth/verify?token=invalid", sameOrigin: false });
  assert.equal(invalid.statusCode, 400);
});

test("sessions and profiles are isolated between two users", async () => {
  const tokenA = "A".repeat(43);
  const tokenB = "B".repeat(43);
  const userA = makeUser({ id: USER_A, email: "a@example.com" });
  const userB = makeUser({ id: USER_B, email: "b@example.com" });
  const { handler, state } = createHarness({
    users: [userA, userB],
    sessions: [{ token: tokenA, userId: USER_A }, { token: tokenB, userId: USER_B }],
    profiles: [makeProfile(USER_A, { skills: ["python"] }), makeProfile(USER_B, { skills: ["typescript"] })],
  });
  const first = await call(handler, { url: "/api/atlas/session", cookie: tokenA });
  assert.equal(first.statusCode, 200);
  assert.equal(json(first).user.id, USER_A);
  assert.deepEqual(json(first).profile.skills, ["python"]);
  assert.equal(json(first).digest_eligible, true);
  const firstQueries = state.queries.filter(query => /FROM public\.atlas_profiles WHERE user_id = \$1/.test(query.sql));
  assert.deepEqual(firstQueries.map(query => query.params[0]), [USER_A]);
  state.queries.length = 0;
  const second = await call(handler, { url: "/api/atlas/session", cookie: tokenB });
  assert.equal(json(second).user.id, USER_B);
  assert.deepEqual(json(second).profile.skills, ["typescript"]);
  const secondQueries = state.queries.filter(query => /FROM public\.atlas_profiles WHERE user_id = \$1/.test(query.sql));
  assert.deepEqual(secondQueries.map(query => query.params[0]), [USER_B]);
  const unauthenticated = await call(handler, { url: "/api/atlas/session" });
  assert.equal(unauthenticated.statusCode, 401);
});

test("rewrite query routes to the same consolidated handler", async () => {
  const token = "A".repeat(43);
  const { handler } = createHarness({
    users: [makeUser({ id: USER_A })],
    sessions: [{ token, userId: USER_A }],
  });
  const res = await call(handler, { url: "/api/atlas.js?route=session&extra=1", cookie: token });
  assert.equal(res.statusCode, 200);
  assert.equal(json(res).user.id, USER_A);
});

test("profile patch ignores client user ids, clamps fields and never stores raw resume text", async () => {
  const token = "A".repeat(43);
  const { handler, state } = createHarness({
    users: [makeUser({ id: USER_A })],
    sessions: [{ token, userId: USER_A }],
  });
  const res = await call(handler, {
    method: "PATCH",
    url: "/api/atlas/profile",
    cookie: token,
    headers: { "content-type": "application/json" },
    body: { user_id: USER_B, skills: ["Python"], threshold: 150, resume_text: "sensitive raw resume" },
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(json(res).profile.skills, ["python"]);
  assert.equal(json(res).profile.threshold, 100);
  assert.equal(JSON.stringify(json(res)).includes("sensitive raw resume"), false);
  assert.equal(state.profiles.has(USER_A), true);
  assert.equal(state.profiles.has(USER_B), false);
  const upsert = state.queries.find(query => /INSERT INTO public\.atlas_profiles/.test(query.sql));
  assert.equal(upsert.params[0], USER_A);
  assert.equal(upsert.params.includes(USER_B), false);
});

test("profile confirm requires explicit review and current consent, then opts in", async () => {
  const token = "A".repeat(43);
  const user = makeUser({ id: USER_A, status: "unsubscribed", unsubscribed_at: new Date(), consent_at: null });
  const { handler, state } = createHarness({
    users: [user],
    sessions: [{ token, userId: USER_A }],
  });
  const invalid = await call(handler, {
    method: "POST",
    url: "/api/atlas/profile/confirm",
    cookie: token,
    headers: { "content-type": "application/json" },
    body: { confirmed: true, skills: ["python"] },
  });
  assert.equal(invalid.statusCode, 400);
  assert.equal(state.profiles.size, 0);
  const ok = await call(handler, {
    method: "POST",
    url: "/api/atlas/profile/confirm",
    cookie: token,
    headers: { "content-type": "application/json" },
    body: { confirmed: true, accepted: true, version: ATLAS_CONSENT_VERSION, skills: ["python"] },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(state.profiles.size, 1);
  assert.equal(user.status, "active");
  assert.equal(user.unsubscribed_at, null);
  assert.ok(user.consent_at);
  assert.equal(state.emails.length, 0);
});

test("resume upload requires auth, validates PDF and returns a draft without saving raw text", async () => {
  const token = "A".repeat(43);
  const pdfBytes = Buffer.from("%PDF-1.4\nPython SQL resume text");
  const { handler, state } = createHarness({
    users: [makeUser({ id: USER_A })],
    sessions: [{ token, userId: USER_A }],
  });
  const unauthorized = await call(handler, {
    method: "POST",
    url: "/api/atlas/profile/resume",
    headers: { "content-type": "multipart/form-data; boundary=----atlas-http" },
    body: multipartPdf(pdfBytes),
  });
  assert.equal(unauthorized.statusCode, 401);
  const invalid = await call(handler, {
    method: "POST",
    url: "/api/atlas/profile/resume",
    cookie: token,
    headers: { "content-type": "application/pdf" },
    body: Buffer.from("plain text"),
  });
  assert.equal(invalid.statusCode, 400);
  assert.equal(state.parseResumeCalls.length, 0);
  state.queries.length = 0;
  const ok = await call(handler, {
    method: "POST",
    url: "/api/atlas/profile/resume",
    cookie: token,
    headers: { "content-type": "multipart/form-data; boundary=----atlas-http" },
    body: multipartPdf(pdfBytes),
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(json(ok).source, "fallback");
  assert.deepEqual(json(ok).draft.skills, ["python"]);
  assert.equal(JSON.stringify(json(ok)).includes("%PDF-"), false);
  assert.equal(state.parseResumeCalls.length, 1);
  assert.equal(state.profiles.size, 0);
  const rateQueries = state.queries.filter(query => /INSERT INTO public\.atlas_rate_limits/.test(query.sql));
  assert.equal(rateQueries.length, 2);
});

test("resume upload rate limit blocks before parsing", async () => {
  const token = "A".repeat(43);
  const { handler, state } = createHarness({
    users: [makeUser({ id: USER_A })],
    sessions: [{ token, userId: USER_A }],
    rateLimitCount: 11,
  });
  const res = await call(handler, {
    method: "POST",
    url: "/api/atlas/profile/resume",
    cookie: token,
    headers: { "content-type": "application/pdf" },
    body: Buffer.from("%PDF-1.4\nvalid"),
  });
  assert.equal(res.statusCode, 429);
  assert.equal(state.parseResumeCalls.length, 0);
});

test("export and delete are scoped to the authenticated user and omit token hashes", async () => {
  const token = "A".repeat(43);
  const userA = makeUser({ id: USER_A, email: "a@example.com" });
  const userB = makeUser({ id: USER_B, email: "b@example.com" });
  const { handler, state } = createHarness({
    users: [userA, userB],
    sessions: [{ token, userId: USER_A }],
    profiles: [makeProfile(USER_A), makeProfile(USER_B)],
  });
  state.queries.length = 0;
  const exported = await call(handler, { url: "/api/atlas/export", cookie: token });
  assert.equal(exported.statusCode, 200);
  assert.equal(exported.headers["content-disposition"], "attachment; filename=\"atlas-export.json\"");
  assert.equal(json(exported).user.id, USER_A);
  assert.equal(JSON.stringify(json(exported)).includes("token_hash"), false);
  for (const query of state.queries) {
    if (/WHERE (user_id|id) = \$1/.test(query.sql)) assert.equal(query.params[0], USER_A);
  }
  state.queries.length = 0;
  const wrongConfirmation = await call(handler, {
    method: "POST",
    url: "/api/atlas/account/delete",
    cookie: token,
    headers: { "content-type": "application/json" },
    body: { confirm: "delete" },
  });
  assert.equal(wrongConfirmation.statusCode, 400);
  const deleted = await call(handler, {
    method: "POST",
    url: "/api/atlas/account/delete",
    cookie: token,
    headers: { "content-type": "application/json" },
    body: { confirm: "DELETE MY ATLAS DATA" },
  });
  assert.equal(deleted.statusCode, 200);
  assert.match(deleted.headers["set-cookie"], /Max-Age=0/);
  assert.equal(state.profiles.has(USER_A), false);
  assert.equal(state.profiles.has(USER_B), true);
  assert.equal(userA.status, "deleted");
  assert.match(userA.email, /^deleted-.*@example\.invalid$/);
  assert.equal(state.emails.length, 0);
  for (const query of state.queries) {
    if (/DELETE FROM|WHERE user_id = \$1|WHERE id = \$1/.test(query.sql)) assert.equal(query.params[0], USER_A);
  }
});

test("unsubscribe link uses a signed token, GET only shows a form, POST opts out once", async () => {
  const token = "A".repeat(43);
  const user = makeUser({ id: USER_A });
  const { handler, state } = createHarness({
    users: [user],
    sessions: [{ token, userId: USER_A }],
  });
  const linkRes = await call(handler, { url: "/api/atlas/account/unsubscribe-link", cookie: token });
  assert.equal(linkRes.statusCode, 200);
  const unsubscribeUrl = new URL(json(linkRes).url);
  const unsubscribeToken = unsubscribeUrl.searchParams.get("token");
  assert.match(unsubscribeToken, /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.equal(state.emailTokens.size, 1);
  const page = await call(handler, { url: `/api/atlas/unsubscribe?token=${unsubscribeToken}`, sameOrigin: false });
  assert.equal(page.statusCode, 200);
  assert.match(page.body, /<form method="post"/);
  assert.match(page.body, /name="token"/);
  assert.equal(user.status, "active");
  assert.equal(page.headers["access-control-allow-origin"], undefined);
  const posted = await call(handler, {
    method: "POST",
    url: "/api/atlas/unsubscribe",
    sameOrigin: false,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `token=${encodeURIComponent(unsubscribeToken)}`,
  });
  assert.equal(posted.statusCode, 200);
  assert.match(posted.body, /You are unsubscribed/);
  assert.equal(user.status, "unsubscribed");
  assert.equal(user.consent_at, null);
  const tokenRow = [...state.emailTokens.values()][0];
  assert.ok(tokenRow.consumed_at);
  const replay = await call(handler, {
    method: "POST",
    url: "/api/atlas/unsubscribe",
    sameOrigin: false,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `token=${encodeURIComponent(unsubscribeToken)}`,
  });
  assert.equal(replay.statusCode, 400);
  const tampered = await call(handler, {
    method: "POST",
    url: "/api/atlas/unsubscribe",
    sameOrigin: false,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `token=${encodeURIComponent(`${unsubscribeToken}tamper`)}`,
  });
  assert.equal(tampered.statusCode, 400);
  assert.equal(state.emails.length, 0);
});

test("explicit opt-in restores an unsubscribed user and makes digest eligibility true", async () => {
  const token = "A".repeat(43);
  const user = makeUser({ id: USER_A, status: "unsubscribed", unsubscribed_at: new Date(), consent_at: null });
  const { handler, state } = createHarness({
    users: [user],
    sessions: [{ token, userId: USER_A }],
  });
  const before = await call(handler, { url: "/api/atlas/session", cookie: token });
  assert.equal(json(before).digest_eligible, false);
  const optIn = await call(handler, {
    method: "POST",
    url: "/api/atlas/auth/consent",
    cookie: token,
    headers: { "content-type": "application/json" },
    body: { accepted: true, version: ATLAS_CONSENT_VERSION },
  });
  assert.equal(optIn.statusCode, 200);
  assert.equal(json(optIn).user.status, "active");
  assert.equal(json(optIn).digest_eligible, true);
  assert.equal(state.emails.length, 0);
});

test("logout revokes the session and clears the cookie", async () => {
  const token = "A".repeat(43);
  const { handler, state } = createHarness({
    users: [makeUser({ id: USER_A })],
    sessions: [{ token, userId: USER_A }],
  });
  const res = await call(handler, {
    method: "POST",
    url: "/api/atlas/logout",
    cookie: token,
  });
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["set-cookie"], /Max-Age=0/);
  const session = state.sessions.get(hashAtlasToken(token));
  assert.ok(session.revoked_at);
  const after = await call(handler, { url: "/api/atlas/session", cookie: token });
  assert.equal(after.statusCode, 401);
});

test("single-recipient test message sends only to the configured verified recipient", async () => {
  const schedulerSecret = "i".repeat(40);
  const { handler, state } = createHarness({ users: [makeUser({ id: USER_A })] });
  const res = await call(handler, {
    method: "POST",
    url: "/api/atlas/internal/test-message",
    sameOrigin: false,
    headers: { "x-atlas-scheduler-secret": schedulerSecret },
    body: { to: "attacker@example.com", user_id: USER_B },
  });
  assert.equal(res.statusCode, 202);
  assert.equal(json(res).ok, true);
  assert.equal(JSON.stringify(json(res)).includes("a@example.com"), false);
  assert.equal(JSON.stringify(json(res)).includes("token"), false);
  assert.equal(state.emails.length, 1);
  const email = state.emails[0];
  assert.equal(email.to, "a@example.com");
  assert.equal(email.subject, "Atlas single-recipient test message");
  assert.match(email.text, /No job search, matching, or six-hour digest schedule is running/);
  assert.match(email.headers["List-Unsubscribe"], /^<https:\/\/atlas\.example\/api\/atlas\/unsubscribe\?token=/);
  assert.equal(email.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.match(email.idempotencyKey, /^atlas-test-message-[0-9a-f-]+-\d{4}-\d{2}-\d{2}T\d{2}$/);
  assert.equal(state.emailTokens.size, 1);
  assert.equal(res.headers["access-control-allow-origin"], undefined);
  const rateQuery = state.queries.find(query => query.sql.includes("INSERT INTO public.atlas_rate_limits"));
  assert.match(rateQuery.params[1], /^[0-9a-f]{64}$/);
  assert.equal(rateQuery.params[1].includes("a@example.com"), false);
});

test("test message endpoint rejects wrong secret, wrong method and missing recipient config", async () => {
  const schedulerSecret = "i".repeat(40);
  const wrong = createHarness({ users: [makeUser({ id: USER_A })] });
  const unauthorized = await call(wrong.handler, {
    method: "POST",
    url: "/api/atlas/internal/test-message",
    sameOrigin: false,
    headers: { "x-atlas-scheduler-secret": "wrong" },
  });
  assert.equal(unauthorized.statusCode, 401);
  assert.equal(wrong.state.emails.length, 0);
  assert.equal(wrong.state.queries.length, 0);
  const wrongMethod = await call(wrong.handler, {
    method: "GET",
    url: "/api/atlas/internal/test-message",
    sameOrigin: false,
    headers: { "x-atlas-scheduler-secret": schedulerSecret },
  });
  assert.equal(wrongMethod.statusCode, 405);
  assert.equal(wrongMethod.headers.allow, "POST");
  const missing = createHarness({ users: [makeUser({ id: USER_A })], env: { testRecipient: null } });
  const notConfigured = await call(missing.handler, {
    method: "POST",
    url: "/api/atlas/internal/test-message",
    sameOrigin: false,
    headers: { "x-atlas-scheduler-secret": schedulerSecret },
  });
  assert.equal(notConfigured.statusCode, 503);
  assert.equal(missing.state.emails.length, 0);
  assert.equal(missing.state.queries.length, 0);
});

test("test message endpoint refuses unverified, unsubscribed and deleted recipients", async () => {
  const schedulerSecret = "i".repeat(40);
  const cases = [
    makeUser({ id: USER_A, email_verified_at: null }),
    makeUser({ id: USER_A, status: "unsubscribed", unsubscribed_at: new Date(), consent_at: null }),
    makeUser({ id: USER_A, status: "deleted", deleted_at: new Date() }),
  ];
  for (const user of cases) {
    const { handler, state } = createHarness({ users: [user] });
    const res = await call(handler, {
      method: "POST",
      url: "/api/atlas/internal/test-message",
      sameOrigin: false,
      headers: { "x-atlas-scheduler-secret": schedulerSecret },
    });
    assert.equal(res.statusCode, 409);
    assert.equal(state.emails.length, 0);
    assert.equal(state.emailTokens.size, 0);
  }
});

test("test message rate limit and provider failure never report success", async () => {
  const schedulerSecret = "i".repeat(40);
  const limited = createHarness({ users: [makeUser({ id: USER_A })], rateLimitCount: 4 });
  const limitedRes = await call(limited.handler, {
    method: "POST",
    url: "/api/atlas/internal/test-message",
    sameOrigin: false,
    headers: { "x-atlas-scheduler-secret": schedulerSecret },
  });
  assert.equal(limitedRes.statusCode, 429);
  assert.equal(limited.state.emails.length, 0);
  assert.equal(limited.state.emailTokens.size, 0);
  const failed = createHarness({
    users: [makeUser({ id: USER_A })],
    sendEmail: async () => ({ ok: false, reason: "provider_rejected" }),
  });
  const failedRes = await call(failed.handler, {
    method: "POST",
    url: "/api/atlas/internal/test-message",
    sameOrigin: false,
    headers: { "x-atlas-scheduler-secret": schedulerSecret },
  });
  assert.equal(failedRes.statusCode, 502);
  assert.match(json(failedRes).error, /could not send/);
});
