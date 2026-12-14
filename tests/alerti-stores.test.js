import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { handler, isValidReportEmail, isValidDailyReportTime } from "../server/alerti-stores.js";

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

test("accepts valid 24-hour report times and rejects malformed values", () => {
  for (const time of ["00:00", "08:30", "12:00", "23:59"]) assert.equal(isValidDailyReportTime(time), true);
  for (const time of ["24:00", "12:60", "8:30", "noon", "", null]) assert.equal(isValidDailyReportTime(time), false);
});

test("accepts ordinary valid email addresses and rejects malformed values", () => {
  for (const email of ["customer@example.com", "first.last+alerti@sub.example.co.uk"]) {
    assert.equal(isValidReportEmail(email), true);
  }
  for (const email of ["not-an-email", "x@", "x y@example.com", ""]) {
    assert.equal(isValidReportEmail(email), false);
  }
});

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
    if (sql.includes("SELECT report_email")) {
      assert.equal(params[0], workspaceId);
      return { rows: [{ report_email: "customer@example.com", daily_report_time: "09:15", report_timezone: "Asia/Kolkata" }], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request("GET", {}, { origin: undefined, "sec-fetch-site": "same-origin" }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.stores[0].store_domain, "example.com");
    assert.equal(res.body.report_email, "customer@example.com");
    assert.equal(res.body.daily_report_time, "09:15");
    assert.equal(res.body.report_timezone, "Asia/Kolkata");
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
    origin: undefined, "sec-fetch-site": "same-origin",
  }), res);
  assert.equal(res.statusCode, 403);
});

test("adds a normalized HTTPS competitor to the authenticated workspace", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("count(*)")) return { rows: [{ total: 0 }], rowCount: 1 };
    if (sql.includes("INSERT INTO public.alerti_competitors")) {
      assert.equal(params[1], workspaceId);
      assert.equal(params[2], "https://example.com");
      assert.equal(params[3], "example.com");
      return { rows: [{ id: "store-1", store_domain: "example.com" }], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request("POST", { store_url: "https://www.example.com/products?ref=home" }), res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.store.store_domain, "example.com");
  } finally {
    pool.restore();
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

test("saves a normalized report recipient to the current workspace", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("UPDATE public.alerti_anonymous_workspaces")) {
      assert.equal(params[0], "customer@example.com");
      assert.equal(params[1], workspaceId);
      return { rows: [], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request("POST", { action: "save-recipient", email: " Customer@Example.com " }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.report_email, "customer@example.com");
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("rejects malformed report recipient email addresses", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    throw new Error("Invalid email should stop before update");
  });
  try {
    for (const email of ["not-an-email", "x@", "x y@example.com", ""]) {
      const res = response();
      await handler(request("POST", { action: "save-recipient", email }), res);
      assert.equal(res.statusCode, 400);
    }
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("single-step setup refuses to continue when the workspace email cannot be persisted", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("UPDATE public.alerti_anonymous_workspaces")) {
      assert.equal(params[0], "customer@example.com");
      assert.equal(params[1], "08:00");
      assert.equal(params[2], workspaceId);
      return { rows: [], rowCount: 0 };
    }
    throw new Error("Competitor must not be saved or verified without a persisted email");
  });
  try {
    const res = response();
    await handler(request("POST", {
      action: "setup-and-verify",
      email: " Customer@Example.com ",
      store_url: "https://example.com",
      daily_report_time: "08:00",
    }), res);
    assert.equal(res.statusCode, 409);
    assert.match(res.body.error, /workspace could not be found/i);
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("recipient save reports failure when the workspace row was not updated", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("UPDATE public.alerti_anonymous_workspaces")) return { rows: [], rowCount: 0 };
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request("POST", { action: "save-recipient", email: "customer@example.com" }), res);
    assert.equal(res.statusCode, 409);
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});


test("updates the daily report time without changing scheduler infrastructure", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("UPDATE public.alerti_anonymous_workspaces")) {
      assert.equal(params[0], "10:30");
      assert.equal(params[1], workspaceId);
      return { rows: [{ daily_report_time: "10:30" }], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request("POST", { action: "update-monitoring", daily_report_time: "10:30" }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.daily_report_time, "10:30");
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("enables or pauses only a verified store owned by the workspace", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const storeId = "8d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
  const pool = installPool((sql, params) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    if (sql.includes("UPDATE public.alerti_competitors")) {
      assert.equal(params[0], false);
      assert.equal(params[1], storeId);
      assert.equal(params[2], workspaceId);
      return { rows: [{ id: storeId, store_domain: "example.com", monitoring_enabled: false }], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  try {
    const res = response();
    await handler(request("POST", { action: "update-monitoring", store_id: storeId, enabled: false }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.store.monitoring_enabled, false);
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});

test("rejects invalid monitoring schedule settings", async () => {
  const oldDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const pool = installPool((sql) => {
    if (sql.includes("SELECT s.workspace_id")) return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
    throw new Error("Invalid settings must stop before update");
  });
  try {
    const invalidTime = response();
    await handler(request("POST", { action: "update-monitoring", daily_report_time: "25:00" }), invalidTime);
    assert.equal(invalidTime.statusCode, 400);

    const invalidStore = response();
    await handler(request("POST", { action: "update-monitoring", store_id: "not-a-uuid", enabled: true }), invalidStore);
    assert.equal(invalidStore.statusCode, 400);
  } finally {
    pool.restore();
    if (oldDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldDb;
  }
});
