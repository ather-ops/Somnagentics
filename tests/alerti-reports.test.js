import test from "node:test";
import assert from "node:assert/strict";
import { createReportsHandler } from "../server/alerti-reports.js";

const secret = "test-alerti-n8n-secret-value-with-32-plus-characters";

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function request(method = "POST", body = {}, authorization = `Bearer ${secret}`) {
  return { method, body, headers: { authorization } };
}

function installPool(queryImpl) {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      return queryImpl(sql, params);
    },
    release() { this.released = true; },
  };
  const previous = globalThis.__alertiReportsPool;
  globalThis.__alertiReportsPool = { connect: async () => client };
  return {
    calls,
    client,
    restore() {
      if (previous === undefined) delete globalThis.__alertiReportsPool;
      else globalThis.__alertiReportsPool = previous;
    },
  };
}

test("rejects an invalid scheduler secret before database access", async () => {
  const handler = createReportsHandler({
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
  });
  const res = response();
  await handler(request("POST", {}, "Bearer invalid"), res);
  assert.equal(res.statusCode, 401);
});

test("allows POST only", async () => {
  const handler = createReportsHandler({
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
  });
  const res = response();
  await handler(request("GET"), res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, "POST");
});

test("claims no report safely when no workspace is due", async () => {
  const pool = installPool(async (sql) => {
    if (sql === "BEGIN" || sql === "COMMIT") return { rows: [], rowCount: 0 };
    if (sql.includes("FROM public.alerti_anonymous_workspaces")) return { rows: [], rowCount: 0 };
    throw new Error("Unexpected query");
  });
  const handler = createReportsHandler({
    getPoolFn: () => globalThis.__alertiReportsPool,
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
  });
  try {
    const res = response();
    await handler(request(), res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { ok: true, claimed: false });
    assert.ok(pool.calls.some(call => call.sql.includes("FOR UPDATE OF w SKIP LOCKED")));
  } finally {
    pool.restore();
  }
});

test("returns a clear validation error for an incomplete delivery request", async () => {
  const pool = installPool(async (sql) => {
    if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [], rowCount: 0 };
    throw new Error("Unexpected query");
  });
  const handler = createReportsHandler({
    getPoolFn: () => globalThis.__alertiReportsPool,
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
  });
  try {
    const res = response();
    await handler(request("POST", { action: "deliver", report_run_id: "bad", subject: "", text: "" }), res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /report run, subject and report text/);
  } finally {
    pool.restore();
  }
});

test("rejects unsupported internal report actions", async () => {
  const pool = installPool(async (sql) => {
    if (sql === "BEGIN" || sql === "COMMIT") return { rows: [], rowCount: 0 };
    throw new Error("Unexpected query");
  });
  const handler = createReportsHandler({
    getPoolFn: () => globalThis.__alertiReportsPool,
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
  });
  try {
    const res = response();
    await handler(request("POST", { action: "nope" }), res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /Unsupported report action/);
  } finally {
    pool.restore();
  }
});
