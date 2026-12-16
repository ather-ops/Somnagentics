import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createStoresHandler } from "../server/alerti-stores.js";

const workspaceId = "9d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
const storeId = "3d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token).digest("hex");
const createdAt = "2026-12-15T02:00:00.000Z";
const storeRow = {
  id: storeId,
  store_url: "https://shop.example.com",
  store_domain: "shop.example.com",
  platform: "unknown",
  status: "pending",
  created_at: createdAt,
  verified_at: null,
  last_verification_at: null,
  verification_error: null,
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

function request(body) {
  return {
    method: "POST",
    body,
    headers: {
      host: "localhost:5173",
      origin: "http://localhost:5173",
      cookie: `alerti_session=${token}`,
      "content-type": "application/json",
    },
  };
}

function setupBody(overrides = {}) {
  return {
    action: "setup-and-verify",
    email: " Customer@Example.com ",
    store_url: "https://www.shop.example.com/products?ref=home",
    daily_report_time: "08:00",
    ...overrides,
  };
}

function installPool({ verification, persistRow = true } = {}) {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.includes("SELECT s.workspace_id")) {
        assert.equal(params[0], tokenHash);
        return { rows: [{ workspace_id: workspaceId }], rowCount: 1 };
      }
      if (sql.includes("SELECT report_email FROM public.alerti_anonymous_workspaces")) {
        return { rows: [{ report_email: "saved@example.com" }], rowCount: 1 };
      }
      if (sql.includes("UPDATE public.alerti_anonymous_workspaces")) {
        return {
          rows: [{ report_email: "customer@example.com", daily_report_time: "08:00", report_timezone: "Asia/Kolkata" }],
          rowCount: 1,
        };
      }
      if (sql.includes("INSERT INTO public.alerti_competitors")) {
        assert.equal(params[1], workspaceId);
        assert.equal(params[2], "https://shop.example.com");
        assert.equal(params[3], "shop.example.com");
        return { rows: [storeRow], rowCount: 1 };
      }
      if (sql.includes("FROM public.alerti_competitors\n            WHERE workspace_id = $1")) {
        return { rows: [storeRow], rowCount: 1 };
      }
      if (sql.includes("SET platform = $1")) {
        if (!persistRow) return { rows: [], rowCount: 0 };
        return {
          rows: [{
            ...storeRow,
            platform: params[0],
            status: params[1],
            verified_at: params[2] ? createdAt : null,
            verification_error: params[3],
          }],
          rowCount: 1,
        };
      }
      if (sql.includes("count(*)")) return { rows: [{ total: 0 }], rowCount: 1 };
      throw new Error(`Unexpected query: ${sql.slice(0, 80)}`);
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

function withEnvironment(fn) {
  const previous = {
    DATABASE_URL: process.env.DATABASE_URL,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    ALERTI_FROM_EMAIL: process.env.ALERTI_FROM_EMAIL,
  };
  process.env.DATABASE_URL = "postgresql://test";
  process.env.RESEND_API_KEY = "test-resend-key";
  process.env.ALERTI_FROM_EMAIL = "Alerti <reports@example.com>";
  const restore = () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  return Promise.resolve().then(fn).finally(restore);
}

function emailFetch(providerResponse = () => ({ ok: true, status: 200, json: async () => ({ id: "resend-1" }) })) {
  const calls = [];
  const fetchFn = async (url, options) => {
    calls.push({ url, options, payload: JSON.parse(options.body) });
    return providerResponse();
  };
  return { calls, fetchFn };
}

const verifiedShopify = { verified: true, platform: "shopify", error: null, detection_method: "products_json" };

test("valid store: verifies, persists the active row and reports a confirmed email", async () => {
  await withEnvironment(async () => {
    const pool = installPool({ verification: verifiedShopify });
    const email = emailFetch();
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async url => {
        assert.equal(url, "https://shop.example.com");
        return verifiedShopify;
      },
      fetchFn: email.fetchFn,
    });
    try {
      const res = response();
      await handler(request(setupBody()), res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.verified_count, 1);
      assert.equal(res.body.store.status, "active");
      assert.equal(res.body.store.platform, "shopify");
      assert.equal(res.body.report_email, "customer@example.com");
      assert.equal(res.body.email_sent, true);
      assert.match(res.body.message, /verified/i);
      assert.doesNotMatch(res.body.message, /email sent/i);
      assert.equal(email.calls.length, 1);
      assert.deepEqual(email.calls[0].payload.to, ["customer@example.com"]);
      assert.match(email.calls[0].options.headers["Idempotency-Key"], /^alerti-setup-/);
      assert.match(email.calls[0].payload.subject, /setup successful/i);
      assert.match(email.calls[0].payload.text, /Shopify verified/);
    } finally { pool.restore(); }
  });
});

test("invalid store URL is rejected before storage, verification or email", async () => {
  await withEnvironment(async () => {
    const pool = installPool();
    const email = emailFetch();
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async () => { throw new Error("should not verify"); },
      fetchFn: email.fetchFn,
    });
    try {
      const res = response();
      await handler(request(setupBody({ store_url: "http://shop.example.com" })), res);
      assert.equal(res.statusCode, 400);
      assert.match(res.body.error, /valid public HTTPS/i);
      assert.equal(email.calls.length, 0);
      assert.ok(!pool.calls.some(call => call.sql.includes("INSERT INTO public.alerti_competitors")));
    } finally { pool.restore(); }
  });
});

test("verification failure is saved and reported as a failure, with an accurate email", async () => {
  await withEnvironment(async () => {
    const pool = installPool();
    const email = emailFetch();
    const failure = { verified: false, platform: "unknown", error: "catalogue_dns_lookup_failed_homepage_timeout" };
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async () => failure,
      fetchFn: email.fetchFn,
    });
    try {
      const res = response();
      await handler(request(setupBody()), res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.verified_count, 0);
      assert.equal(res.body.store.status, "error");
      assert.equal(res.body.store.verification_error, failure.error);
      assert.match(res.body.message, /could not be verified/i);
      assert.equal(res.body.email_sent, true);
      assert.match(email.calls[0].payload.subject, /verification summary/i);
      assert.match(email.calls[0].payload.text, /Needs attention/);
    } finally { pool.restore(); }
  });
});

test("provider rejection is visible: email_sent is false and no success is claimed", async () => {
  await withEnvironment(async () => {
    const pool = installPool();
    const email = emailFetch(() => ({ ok: false, status: 422, json: async () => ({}) }));
    const previousError = console.error;
    const logs = [];
    console.error = (...args) => logs.push(args.join(" "));
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async () => verifiedShopify,
      fetchFn: email.fetchFn,
    });
    try {
      const res = response();
      await handler(request(setupBody()), res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.verified_count, 1);
      assert.equal(res.body.email_sent, false);
      assert.match(res.body.email_message, /No verification email was confirmed/i);
      assert.doesNotMatch(res.body.message, /email sent/i);
      assert.ok(logs.some(line => line.includes("stage=provider_response")));
      assert.ok(logs.every(line => !line.includes("test-resend-key") && !line.includes("customer@example.com")));
    } finally {
      console.error = previousError;
      pool.restore();
    }
  });
});

test("a 2xx provider response without a message id never counts as sent", async () => {
  await withEnvironment(async () => {
    const pool = installPool();
    const email = emailFetch(() => ({ ok: true, status: 200, json: async () => ({}) }));
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async () => verifiedShopify,
      fetchFn: email.fetchFn,
    });
    const previousError = console.error;
    console.error = () => {};
    try {
      const res = response();
      await handler(request(setupBody()), res);
      assert.equal(res.body.email_sent, false);
      assert.match(res.body.email_message, /unconfirmed/i);
    } finally {
      console.error = previousError;
      pool.restore();
    }
  });
});

test("repeated setup submissions reuse one idempotency key (no duplicate emails)", async () => {
  await withEnvironment(async () => {
    const pool = installPool();
    const email = emailFetch();
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async () => verifiedShopify,
      fetchFn: email.fetchFn,
    });
    try {
      await handler(request(setupBody()), response());
      await handler(request(setupBody()), response());
      assert.equal(email.calls.length, 2, "the API still responds to both retries");
      assert.equal(email.calls[0].options.headers["Idempotency-Key"], email.calls[1].options.headers["Idempotency-Key"]);
    } finally { pool.restore(); }
  });
});

test("verify-all resolves the recipient from the workspace, not the request body", async () => {
  await withEnvironment(async () => {
    const pool = installPool();
    const email = emailFetch();
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async () => verifiedShopify,
      fetchFn: email.fetchFn,
    });
    try {
      const res = response();
      await handler(request({ action: "verify-all", email: "attacker@example.com" }), res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.verified_count, 1);
      assert.deepEqual(email.calls[0].payload.to, ["saved@example.com"]);
      assert.match(email.calls[0].options.headers["Idempotency-Key"], /^alerti-setup-.*-all-/);
    } finally { pool.restore(); }
  });
});

test("a verification result that cannot be persisted is a visible failure, not a success", async () => {
  await withEnvironment(async () => {
    const pool = installPool({ persistRow: false });
    const email = emailFetch();
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async () => verifiedShopify,
      fetchFn: email.fetchFn,
    });
    const previousError = console.error;
    const logs = [];
    console.error = (...args) => logs.push(args.join(" "));
    try {
      const res = response();
      await handler(request(setupBody()), res);
      assert.equal(res.statusCode, 503);
      assert.equal(res.body.email_sent, undefined);
      assert.equal(email.calls.length, 0);
      assert.ok(logs.some(line => line.includes("stage=persist")));
    } finally {
      console.error = previousError;
      pool.restore();
    }
  });
});

test("idempotency keys do not expose the recipient and change when the recipient changes", async () => {
  await withEnvironment(async () => {
    const pool = installPool();
    const email = emailFetch();
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async () => verifiedShopify,
      fetchFn: email.fetchFn,
    });
    try {
      await handler(request(setupBody()), response());
      await handler(request(setupBody({ email: "different@example.com" })), response());
      const first = email.calls[0].options.headers["Idempotency-Key"];
      const second = email.calls[1].options.headers["Idempotency-Key"];
      assert.notEqual(first, second);
      assert.ok(!first.includes("customer@example.com"));
      assert.ok(!second.includes("different@example.com"));
      assert.match(first, /^alerti-setup-[0-9a-f-]{36}-[0-9a-f-]{36}-[0-9a-f]{16}-\d{4}-\d{2}-\d{2}$/);
    } finally { pool.restore(); }
  });
});


test("the setup response exposes a non-secret sender warning to the workspace", async () => {
  await withEnvironment(async () => {
    const pool = installPool();
    const email = emailFetch();
    const handler = createStoresHandler({
      getPoolFn: () => globalThis.__alertiStoresPool,
      verifyFn: async () => verifiedShopify,
      fetchFn: email.fetchFn,
      getSenderWarning: () => "Resend's test sender can only email your Resend account address.",
    });
    try {
      const res = response();
      await handler(request(setupBody()), res);
      assert.equal(res.statusCode, 200);
      assert.match(res.body.email_sender_warning, /test sender/i);
      assert.ok(!JSON.stringify(res.body).includes("test-resend-key"));
    } finally { pool.restore(); }
  });
});
