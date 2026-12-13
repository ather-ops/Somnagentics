import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { handler } from "../server/alerti-stores.js";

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
const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token).digest("hex");

function request(method, body = {}, overrides = {}) {
  return {
    method,
    body,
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
  const previous = globalThis.__alertiStoresPool;
  globalThis.__alertiStoresPool = { connect: async () => client };
  return {
    calls,
    restore() {
      if (previous === undefined) delete globalThis.__alertiStoresPool;
      else globalThis.__alertiStoresPool = previous;
    },
  };
}

test("lists stores on a same-origin GET without an Origin header", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) {
      assert.equal(params[0], tokenHash);
      return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    }
    if (sql.includes("FROM public.alerti_competitors")) {
      assert.equal(params[0], workspaceId);
      return { rows: [{ id: "store-1", store_domain: "example.com" }], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request("GET", {}, {
      origin: undefined,
      "sec-fetch-site": "same-origin",
    }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.stores[0].store_domain, "example.com");
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("rejects origin-less GET requests without same-origin Fetch Metadata", async () => {
  const res = response();
  await handler(request("GET", {}, { origin: undefined }), res);
  assert.equal(res.statusCode, 403);
});

test("rejects origin-less state-changing requests", async () => {
  const res = response();
  await handler(request("POST", { store_url: "https://example.com" }, {
    origin: undefined,
    "sec-fetch-site": "same-origin",
  }), res);
  assert.equal(res.statusCode, 403);
});

test("verifies a Shopify storefront before adding it to the authenticated workspace", async () => {
  const oldDb = process.env.DATABASE_URL;
  const oldVerifier = globalThis.__alertiShopifyVerifier;
  process.env.DATABASE_URL = "postgresql://test";
  globalThis.__alertiShopifyVerifier = async domain => {
    assert.equal(domain, "example.com");
    return { ok: true };
  };
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("SELECT id FROM public.alerti_competitors")) return { rows: [], rowCount: 0 };
    if (sql.includes("count(*)")) return { rows: [{ total: 0 }], rowCount: 1 };
    if (sql.includes("INSERT INTO public.alerti_competitors")) {
      assert.equal(params[1], workspaceId);
      assert.equal(params[2], "https://example.com");
      assert.equal(params[3], "example.com");
      return { rows: [{ id: "store-1", store_domain: "example.com", verified_at: "2026-12-13T00:00:00.000Z" }], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request("POST", { store_url: "https://www.example.com/products?ref=home" }), res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.store.store_domain, "example.com");
    assert.equal(res.body.verified, true);
  } finally {
    pool.restore();
    if (oldVerifier === undefined) delete globalThis.__alertiShopifyVerifier; else globalThis.__alertiShopifyVerifier = oldVerifier;
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("re-verifies an existing competitor in the same workspace", async () => {
  const oldDb = process.env.DATABASE_URL;
  const oldVerifier = globalThis.__alertiShopifyVerifier;
  process.env.DATABASE_URL = "postgresql://test";
  globalThis.__alertiShopifyVerifier = async () => ({ ok: true });
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("SELECT id FROM public.alerti_competitors")) return { rows: [{ id: "store-1" }], rowCount: 1 };
    if (sql.includes("UPDATE public.alerti_competitors")) {
      assert.equal(params[0], workspaceId);
      assert.equal(params[1], "example.com");
      return { rows: [{ id: "store-1", store_domain: "example.com", verified_at: "2026-12-13T00:00:00.000Z" }], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request("POST", { store_url: "https://example.com" }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.store.id, "store-1");
    assert.equal(res.body.verified, true);
  } finally {
    pool.restore();
    if (oldVerifier === undefined) delete globalThis.__alertiShopifyVerifier; else globalThis.__alertiShopifyVerifier = oldVerifier;
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("does not save a domain that fails Shopify storefront verification", async () => {
  const oldDb = process.env.DATABASE_URL;
  const oldVerifier = globalThis.__alertiShopifyVerifier;
  process.env.DATABASE_URL = "postgresql://test";
  globalThis.__alertiShopifyVerifier = async () => ({ ok: false });
  const pool = installPool((sql) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("SELECT id FROM public.alerti_competitors")) return { rows: [], rowCount: 0 };
    if (sql.includes("count(*)")) return { rows: [{ total: 0 }], rowCount: 1 };
    throw new Error("Unverified storefront must not be inserted");
  });
  try {
    const res = response();
    await handler(request("POST", { store_url: "https://example.com" }), res);
    assert.equal(res.statusCode, 422);
    assert.equal(res.body.code, "SHOPIFY_VERIFICATION_FAILED");
  } finally {
    pool.restore();
    if (oldVerifier === undefined) delete globalThis.__alertiShopifyVerifier; else globalThis.__alertiShopifyVerifier = oldVerifier;
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("rejects local, insecure and malformed storefront URLs", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    throw new Error("URL validation should stop before storage queries");
  });
  try {
    for (const store_url of ["http://example.com", "https://localhost", "https://127.0.0.1", "javascript:alert(1)"]) {
      const res = response();
      await handler(request("POST", { store_url }), res);
      assert.equal(res.statusCode, 400);
    }
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("rejects cross-origin requests before opening the database", async () => {
  const res = response();
  await handler(request("GET", {}, { origin: "https://attacker.example" }), res);
  assert.equal(res.statusCode, 403);
});
