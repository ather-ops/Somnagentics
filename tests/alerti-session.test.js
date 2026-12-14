import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { handler } from "../server/alerti-session.js";

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function request(overrides = {}) {
  return {
    method: "POST",
    headers: {
      host: "localhost:5173",
      origin: "http://localhost:5173",
      "content-type": "application/json",
      ...overrides,
    },
    socket: { remoteAddress: "127.0.0.1" },
    body: {},
  };
}

function installPool(query) {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (query) return query(sql, params, calls);
      if (sql.includes("alerti_session_rate_limits AS")) return { rows: [{ count: 1 }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
    release() { calls.push({ sql: "RELEASE" }); },
  };
  const previous = globalThis.__alertiSessionPool;
  globalThis.__alertiSessionPool = { connect: async () => client };
  return {
    calls,
    restore() {
      if (previous === undefined) delete globalThis.__alertiSessionPool;
      else globalThis.__alertiSessionPool = previous;
    },
  };
}

test("creates a new isolated anonymous workspace and stores only a token hash", async () => {
  const oldDb = process.env.DATABASE_URL;
  const oldNodeEnv = process.env.NODE_ENV;
  const oldSecret = process.env.RATE_LIMIT_SECRET;
  const oldVercel = process.env.VERCEL;
  process.env.DATABASE_URL = "postgresql://test";
  process.env.NODE_ENV = "production";
  process.env.RATE_LIMIT_SECRET = "test-secret-that-is-at-least-32-characters";
  delete process.env.VERCEL;
  const pool = installPool();
  try {
    const res = response();
    await handler(request(), res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.resumed, false);
    assert.match(res.body.workspace_id, /^[0-9a-f-]{36}$/i);
    assert.match(res.headers["Set-Cookie"], /^alerti_session=[A-Za-z0-9_-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=1209600; Secure$/);
    const insert = pool.calls.find(call => call.sql.includes("INSERT INTO public.alerti_anonymous_sessions"));
    assert.ok(insert);
    const rawToken = res.headers["Set-Cookie"].split(";")[0].split("=")[1];
    assert.equal(insert.params[2], createHash("sha256").update(rawToken).digest("hex"));
    assert.notEqual(insert.params[2], rawToken);
    assert.ok(pool.calls.some(call => call.sql === "COMMIT"));
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oldNodeEnv;
    if (oldSecret === undefined) delete process.env.RATE_LIMIT_SECRET; else process.env.RATE_LIMIT_SECRET = oldSecret;
    if (oldVercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = oldVercel;
  }
});

test("resumes an existing workspace from its HttpOnly cookie", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const token = randomBytes(32).toString("base64url");
  const workspaceId = "9d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
  const expiry = new Date(Date.now() + 60_000);
  const pool = installPool((sql) => sql.includes("SELECT s.workspace_id")
    ? { rows: [{ workspace_id: workspaceId, expires_at: expiry }], rowCount: 1 }
    : { rows: [], rowCount: 0 });
  try {
    const res = response();
    await handler(request({ cookie: "other=value; alerti_session=" + token }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.workspace_id, workspaceId);
    assert.equal(res.body.resumed, true);
    assert.ok(res.headers["Set-Cookie"].includes("alerti_session=" + token));
    assert.ok(pool.calls.some(call => call.sql.includes("SET last_seen_at")));
    assert.ok(!pool.calls.some(call => call.sql === "BEGIN"));
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("limits anonymous workspace creation after 30 per network per hour", async () => {
  const oldDb = process.env.DATABASE_URL;
  const oldSecret = process.env.RATE_LIMIT_SECRET;
  process.env.DATABASE_URL = "postgresql://test";
  process.env.RATE_LIMIT_SECRET = "test-secret-that-is-at-least-32-characters";
  const pool = installPool((sql) => sql.includes("alerti_session_rate_limits AS")
    ? { rows: [{ count: 31 }], rowCount: 1 }
    : { rows: [], rowCount: 0 });
  try {
    const res = response();
    await handler(request(), res);
    assert.equal(res.statusCode, 429);
    assert.ok(!pool.calls.some(call => call.sql.includes("INSERT INTO public.alerti_anonymous_workspaces")));
    assert.ok(pool.calls.some(call => call.sql === "COMMIT"));
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
    if (oldSecret === undefined) delete process.env.RATE_LIMIT_SECRET; else process.env.RATE_LIMIT_SECRET = oldSecret;
  }
});

test("rejects cross-origin requests before touching the database", async () => {
  const res = response();
  await handler(request({ origin: "https://attacker.example" }), res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.ok, undefined);
});

test("rejects non-POST and non-JSON requests", async () => {
  const get = response();
  await handler({ method: "GET", headers: {} }, get);
  assert.equal(get.statusCode, 405);
  const form = response();
  await handler(request({ "content-type": "text/plain" }), form);
  assert.equal(form.statusCode, 415);
});

test("returns a safe unavailable response when database configuration is missing", async () => {
  const oldDb = process.env.DATABASE_URL;
  const oldPool = globalThis.__alertiSessionPool;
  delete process.env.DATABASE_URL;
  delete globalThis.__alertiSessionPool;
  try {
    const res = response();
    await handler(request(), res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.workspace_id, undefined);
  } finally {
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
    if (oldPool === undefined) delete globalThis.__alertiSessionPool; else globalThis.__alertiSessionPool = oldPool;
  }
});


test("uses Vercel's forwarded client IP header fallbacks", async () => {
  const oldDb = process.env.DATABASE_URL;
  const oldSecret = process.env.RATE_LIMIT_SECRET;
  const oldVercel = process.env.VERCEL;
  process.env.DATABASE_URL = "postgresql://test";
  process.env.RATE_LIMIT_SECRET = "test-secret-that-is-at-least-32-characters";
  process.env.VERCEL = "1";
  const pool = installPool();
  try {
    const res = response();
    await handler(request({ "x-forwarded-for": "203.0.113.10, 10.0.0.1" }), res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.ok, true);
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
    if (oldSecret === undefined) delete process.env.RATE_LIMIT_SECRET; else process.env.RATE_LIMIT_SECRET = oldSecret;
    if (oldVercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = oldVercel;
  }
});

test("reports missing rate limit configuration before opening a database connection", async () => {
  const oldDb = process.env.DATABASE_URL;
  const oldSecret = process.env.RATE_LIMIT_SECRET;
  const oldPool = globalThis.__alertiSessionPool;
  process.env.DATABASE_URL = "postgresql://test";
  delete process.env.RATE_LIMIT_SECRET;
  delete globalThis.__alertiSessionPool;
  try {
    const res = response();
    await handler(request(), res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.error, "Alerti workspace is not configured yet.");
    assert.equal(globalThis.__alertiSessionPool, undefined);
  } finally {
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
    if (oldSecret === undefined) delete process.env.RATE_LIMIT_SECRET; else process.env.RATE_LIMIT_SECRET = oldSecret;
    if (oldPool === undefined) delete globalThis.__alertiSessionPool; else globalThis.__alertiSessionPool = oldPool;
  }
});
