import test from "node:test";
import assert from "node:assert/strict";
import { createMonitorHandler } from "../server/alerti-monitor.js";

const secret = "test-alerti-n8n-secret-value-with-32-plus-characters";
const competitor = {
  id: "3d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90",
  workspace_id: "9d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90",
  store_url: "https://shop.example.com",
  store_domain: "shop.example.com",
};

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

function installPool({ claimed = [competitor], onUpdate = () => {} } = {}) {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.includes("WITH due AS")) {
        assert.match(sql, /FOR UPDATE SKIP LOCKED/);
        return { rows: claimed, rowCount: claimed.length };
      }
      if (sql.includes("UPDATE public.alerti_competitors")) {
        onUpdate(sql, params);
        return { rows: [], rowCount: 1 };
      }
      throw new Error("Unexpected database query");
    },
    release() { this.released = true; },
  };
  const previous = globalThis.__alertiMonitorPool;
  globalThis.__alertiMonitorPool = { connect: async () => client };
  return {
    calls,
    client,
    restore() {
      if (previous === undefined) delete globalThis.__alertiMonitorPool;
      else globalThis.__alertiMonitorPool = previous;
    },
  };
}

test("rejects requests without the scheduler bearer secret before database access", async () => {
  const handler = createMonitorHandler({ getSecret: () => secret, getDatabaseUrl: () => "postgresql://test" });
  const res = response();
  await handler(request("POST", {}, "Bearer wrong-secret"), res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.error, "Unauthorized scheduler request.");
});

test("allows POST only", async () => {
  const handler = createMonitorHandler({ getSecret: () => secret, getDatabaseUrl: () => "postgresql://test" });
  const res = response();
  await handler(request("GET"), res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, "POST");
});

test("claims only due verified Shopify competitors and returns an empty batch safely", async () => {
  const pool = installPool({ claimed: [] });
  const handler = createMonitorHandler({
    getPoolFn: () => globalThis.__alertiMonitorPool,
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
  });
  try {
    const res = response();
    await handler(request(), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.claimed, 0);
    assert.equal(res.body.accessible, 0);
    assert.match(pool.calls[0].sql, /status = 'active'/);
    assert.match(pool.calls[0].sql, /platform = 'shopify'/);
    assert.match(pool.calls[0].sql, /monitoring_enabled = true/);
  } finally {
    pool.restore();
  }
});

test("records successful catalogue scans and returns product change counts", async () => {
  const updates = [];
  const pool = installPool({ onUpdate: (sql, params) => updates.push({ sql, params }) });
  let discovered = 0;
  const handler = createMonitorHandler({
    getPoolFn: () => globalThis.__alertiMonitorPool,
    discover: async (_client, input) => {
      discovered += 1;
      assert.equal(input.workspaceId, competitor.workspace_id);
      assert.equal(input.competitor.id, competitor.id);
      return { ok: true, discovered_count: 18, new_count: 2, price_changes: 1, stock_changes: 0, truncated: false };
    },
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
  });
  try {
    const res = response();
    await handler(request("POST", { limit: 3 }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(discovered, 1);
    assert.equal(res.body.accessible, 1);
    assert.equal(res.body.results[0].discovered_count, 18);
    assert.equal(updates.length, 1);
    assert.equal(updates[0].params[0], "accessible");
    assert.equal(updates[0].params[2], 60);
  } finally {
    pool.restore();
  }
});

test("backs off blocked catalogues for 24 hours without bypassing access restrictions", async () => {
  const updates = [];
  const pool = installPool({ onUpdate: (sql, params) => updates.push({ sql, params }) });
  const handler = createMonitorHandler({
    getPoolFn: () => globalThis.__alertiMonitorPool,
    discover: async () => ({ ok: false, error: "catalogue_access_denied" }),
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
  });
  try {
    const res = response();
    await handler(request(), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.blocked, 1);
    assert.equal(res.body.results[0].error, "catalogue_access_denied");
    assert.equal(updates[0].params[0], "blocked");
    assert.equal(updates[0].params[2], 1440);
  } finally {
    pool.restore();
  }
});

test("caps each scheduler invocation at one competitor for serverless safety", async () => {
  const pool = installPool({ claimed: [] });
  const handler = createMonitorHandler({
    getPoolFn: () => globalThis.__alertiMonitorPool,
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
  });
  try {
    const res = response();
    await handler(request("POST", { limit: 999 }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(pool.calls[0].params[0], 1);
  } finally {
    pool.restore();
  }
});


test("accepts the scheduler-independent secret environment variable", async () => {
  const previous = process.env.ALERTI_SCHEDULER_SECRET;
  process.env.ALERTI_SCHEDULER_SECRET = secret;
  const pool = installPool({ claimed: [] });
  const handler = createMonitorHandler({
    getPoolFn: () => globalThis.__alertiMonitorPool,
    getDatabaseUrl: () => "postgresql://test",
  });
  try {
    const res = response();
    await handler(request("POST", {}, `Bearer ${secret}`), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.claimed, 0);
  } finally {
    pool.restore();
    if (previous === undefined) delete process.env.ALERTI_SCHEDULER_SECRET;
    else process.env.ALERTI_SCHEDULER_SECRET = previous;
  }
});
