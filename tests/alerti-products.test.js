import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { handler } from "../server/alerti-products.js";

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
const productId = "3d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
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
  const previous = globalThis.__alertiProductsPool;
  globalThis.__alertiProductsPool = { connect: async () => client };
  return {
    calls,
    restore() {
      if (previous === undefined) delete globalThis.__alertiProductsPool;
      else globalThis.__alertiProductsPool = previous;
    },
  };
}

test("returns workspace products and product price observations", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) {
      assert.equal(params[0], tokenHash);
      return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    }
    if (sql.includes("FROM public.alerti_catalog_products p")) {
      assert.equal(params[0], workspaceId);
      return { rows: [{ id: productId, title: "Test shoes", price: "89.00" }], rowCount: 1 };
    }
    if (sql.includes("FROM public.alerti_competitors c")) {
      assert.equal(params[0], workspaceId);
      return { rows: [{ id: "store-1", store_domain: "example.com", product_count: 1 }], rowCount: 1 };
    }
    if (sql.includes("SELECT id FROM public.alerti_catalog_products")) {
      assert.deepEqual(params, [productId, workspaceId]);
      return { rows: [{ id: productId }], rowCount: 1 };
    }
    if (sql.includes("FROM public.alerti_catalog_product_history")) {
      assert.deepEqual(params, [productId, workspaceId, "24 hours"]);
      return { rows: [{ price: "89.00", observed_at: "2026-12-13T10:00:00.000Z" }], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request(`/api/alerti/products?product_id=${productId}&range=24h`, {
      origin: undefined,
      "sec-fetch-site": "same-origin",
    }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.products[0].title, "Test shoes");
    assert.equal(res.body.history[0].price, "89.00");
    assert.equal(res.body.range, "24h");
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("rejects unsupported ranges before querying product data", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    throw new Error("Unsupported range must stop before product queries");
  });
  try {
    const res = response();
    await handler(request("/api/alerti/products?range=all-time"), res);
    assert.equal(res.statusCode, 400);
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("rejects product IDs that do not belong to the workspace", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("FROM public.alerti_catalog_products p")) return { rows: [], rowCount: 0 };
    if (sql.includes("FROM public.alerti_competitors c")) return { rows: [], rowCount: 0 };
    if (sql.includes("SELECT id FROM public.alerti_catalog_products")) return { rows: [], rowCount: 0 };
    throw new Error("History must not be queried for a foreign product");
  });
  try {
    const res = response();
    await handler(request(`/api/alerti/products?product_id=${productId}`), res);
    assert.equal(res.statusCode, 404);
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("rejects cross-origin requests before opening the database", async () => {
  const res = response();
  await handler(request("/api/alerti/products", { origin: "https://attacker.example" }), res);
  assert.equal(res.statusCode, 403);
});
