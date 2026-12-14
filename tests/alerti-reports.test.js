import test from "node:test";
import assert from "node:assert/strict";
import { createReportsHandler, generateReportWithGroq } from "../server/alerti-reports.js";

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


test("sends only to the recipient stored on the workspace and marks the run sent", async () => {
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.ALERTI_FROM_EMAIL;
  process.env.RESEND_API_KEY = "test-resend-key";
  process.env.ALERTI_FROM_EMAIL = "Alerti <reports@example.com>";
  const runId = "3d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
  const pool = installPool(async (sql) => {
    if (sql === "BEGIN" || sql === "COMMIT") return { rows: [], rowCount: 0 };
    if (sql.includes("SELECT r.id, r.status")) {
      return { rows: [{ id: runId, status: "processing", report_email: "customer@example.com" }], rowCount: 1 };
    }
    if (sql.includes("UPDATE public.alerti_daily_report_runs")) return { rows: [], rowCount: 1 };
    throw new Error("Unexpected query");
  });
  let sentPayload;
  let sentHeaders;
  const handler = createReportsHandler({
    getPoolFn: () => globalThis.__alertiReportsPool,
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
    fetchFn: async (_url, options) => {
      sentPayload = JSON.parse(options.body);
      sentHeaders = options.headers;
      return { ok: true, json: async () => ({ id: "resend-message-123" }) };
    },
  });
  try {
    const res = response();
    await handler(request("POST", {
      action: "deliver",
      report_run_id: runId,
      subject: "Alerti daily intelligence",
      text: "No material competitor changes were observed.",
      email: "attacker@example.com",
    }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.sent, true);
    assert.deepEqual(sentPayload.to, ["customer@example.com"]);
    assert.equal(sentPayload.from, "Alerti <reports@example.com>");
    assert.equal(sentHeaders["Idempotency-Key"], `alerti-daily-report-${runId}`);
    assert.ok(pool.calls.some(call => call.sql.includes("SET status = 'sent'")));
  } finally {
    pool.restore();
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.ALERTI_FROM_EMAIL;
    else process.env.ALERTI_FROM_EMAIL = previousFrom;
  }
});

test("does not send a report run that is already marked sent", async () => {
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.ALERTI_FROM_EMAIL;
  process.env.RESEND_API_KEY = "test-resend-key";
  process.env.ALERTI_FROM_EMAIL = "Alerti <reports@example.com>";
  const runId = "3d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
  const pool = installPool(async (sql) => {
    if (sql === "BEGIN" || sql === "COMMIT") return { rows: [], rowCount: 0 };
    if (sql.includes("SELECT r.id, r.status")) {
      return { rows: [{ id: runId, status: "sent", report_email: "customer@example.com" }], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  let fetchCalls = 0;
  const handler = createReportsHandler({
    getPoolFn: () => globalThis.__alertiReportsPool,
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
    fetchFn: async () => { fetchCalls += 1; return { ok: true, json: async () => ({ id: "duplicate" }) }; },
  });
  try {
    const res = response();
    await handler(request("POST", {
      action: "deliver",
      report_run_id: runId,
      subject: "Alerti daily intelligence",
      text: "Report",
    }), res);
    assert.equal(res.statusCode, 409);
    assert.equal(fetchCalls, 0);
  } finally {
    pool.restore();
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.ALERTI_FROM_EMAIL;
    else process.env.ALERTI_FROM_EMAIL = previousFrom;
  }
});


test("accepts the scheduler-independent secret environment variable", async () => {
  const previous = process.env.ALERTI_SCHEDULER_SECRET;
  process.env.ALERTI_SCHEDULER_SECRET = secret;
  const pool = installPool(async (sql) => {
    if (sql === "BEGIN" || sql === "COMMIT") return { rows: [], rowCount: 0 };
    if (sql.includes("FROM public.alerti_anonymous_workspaces")) return { rows: [], rowCount: 0 };
    throw new Error("Unexpected query");
  });
  const handler = createReportsHandler({
    getPoolFn: () => globalThis.__alertiReportsPool,
    getDatabaseUrl: () => "postgresql://test",
  });
  try {
    const res = response();
    await handler(request("POST", {}, `Bearer ${secret}`), res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { ok: true, claimed: false });
  } finally {
    pool.restore();
    if (previous === undefined) delete process.env.ALERTI_SCHEDULER_SECRET;
    else process.env.ALERTI_SCHEDULER_SECRET = previous;
  }
});


test("generates a factual JSON report through Groq", async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const previousModel = process.env.GROQ_MODEL;
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "test-model";
  let requestBody;
  let requestHeaders;
  try {
    const generated = await generateReportWithGroq({
      window_hours: 24,
      competitors: [{ store_domain: "allbirds.com", catalogue_status: "accessible", product_count: 10 }],
      events: [],
      event_count: 0,
      has_changes: false,
    }, async (url, options) => {
      assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
      requestHeaders = options.headers;
      requestBody = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({
            subject: "Alerti daily intelligence",
            text: "**Gymshark**\\n\\\\- [Storm Shorts](https://gymshark.com/products/shorts) - $46.00\\\\n\\nAll listed items are new arrivals.",
          }) } }],
        }),
      };
    });
    assert.deepEqual(generated, {
      subject: "Alerti daily intelligence",
      text: "Gymshark\\n• Storm Shorts (https://gymshark.com/products/shorts) - $46.00\\n\\nAll listed items are new arrivals.",
    });
    assert.equal(requestHeaders.Authorization, "Bearer test-groq-key");
    assert.equal(requestBody.model, "test-model");
    assert.equal(requestBody.response_format.type, "json_object");
    assert.match(requestBody.messages[0].content, /FIRST_DETECTED means Alerti observed the product/);
    assert.match(requestBody.messages[0].content, /Do not use Markdown/);
  } finally {
    if (previousKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GROQ_MODEL;
    else process.env.GROQ_MODEL = previousModel;
  }
});
