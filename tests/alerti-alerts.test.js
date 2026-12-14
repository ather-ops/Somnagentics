import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { handler } from "../server/alerti-alerts.js";

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

const workspaceId = "9d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
const storeId = "8d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token).digest("hex");

function request(url, overrides = {}) {
  return {
    method: "GET",
    url,
    headers: {
      host: "localhost:5173",
      origin: "http://localhost:5173",
      cookie: `alerti_session=${token}`,
      ...overrides,
    },
  };
}

function installPool(query) {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      return query(sql, params);
    },
    release() {},
  };
  const previous = globalThis.__alertiAlertsPool;
  globalThis.__alertiAlertsPool = { connect: async () => client };
  return {
    calls,
    restore() {
      if (previous === undefined) delete globalThis.__alertiAlertsPool;
      else globalThis.__alertiAlertsPool = previous;
    },
  };
}

test("rejects non-GET requests and cross-origin reads", async () => {
  const post = response();
  await handler({ method: "POST", headers: { host: "localhost:5173", origin: "http://localhost:5173" } }, post);
  assert.equal(post.statusCode, 405);

  const crossOrigin = response();
  await handler(request("/api/alerti/alerts", { origin: "https://attacker.example" }), crossOrigin);
  assert.equal(crossOrigin.statusCode, 403);
});

test("returns workspace-scoped alert events and validates the selected store", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) {
      assert.equal(params[0], tokenHash);
      return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    }
    if (sql.includes("FROM public.alerti_competitors")) {
      assert.equal(params[0], workspaceId);
      return { rows: [{ id: storeId, store_domain: "example.com" }], rowCount: 1 };
    }
    if (sql.includes("WITH new_arrivals AS")) {
      assert.equal(params[0], workspaceId);
      assert.equal(params[1], "7 days");
      assert.equal(params[2], storeId);
      assert.equal(params[3], "PRICE_DROP");
      return {
        rows: [{
          product_id: "product-1", competitor_id: storeId,
          store_domain: "example.com", title: "Example product",
          event_type: "PRICE_DROP", observed_at: "2026-12-14T00:00:00.000Z",
        }],
        rowCount: 1,
      };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request(`/api/alerti/alerts?range=7d&store_id=${storeId}&type=PRICE_DROP`), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.event_count, 1);
    assert.equal(res.body.events[0].store_domain, "example.com");
    assert.equal(res.body.counts.PRICE_DROP, 1);
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("rejects unsupported alert ranges before querying event history", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("FROM public.alerti_competitors")) return { rows: [], rowCount: 0 };
    throw new Error("Unsupported range must stop before event history query");
  });
  try {
    const res = response();
    await handler(request("/api/alerti/alerts?range=90d"), res);
    assert.equal(res.statusCode, 400);
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});
