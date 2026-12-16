import test from "node:test";
import assert from "node:assert/strict";
import { createReportsHandler } from "../server/alerti-reports.js";

const secret = "test-alerti-scheduler-secret-value-with-32-chars";
const workspaceId = "9d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
const runId = "3d5b99e7-cbd0-4d4e-8a2b-9a0c77f54e90";
const recipient = "customer@example.com";
const reportDate = new Date("2026-12-15T00:00:00.000Z");

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function request(body = { action: "run" }, authorization = `Bearer ${secret}`) {
  return { method: "POST", body, headers: { authorization } };
}

function installPool({
  due = true,
  runStatus = "processing",
  savedRecipient = recipient,
  competitors = [],
  events = [],
} = {}) {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM public.alerti_anonymous_workspaces w")) {
        return due
          ? {
            rows: [{
              workspace_id: workspaceId,
              report_email: savedRecipient,
              daily_report_time: "08:00",
              report_timezone: "Asia/Kolkata",
              report_date: reportDate,
            }],
            rowCount: 1,
          }
          : { rows: [], rowCount: 0 };
      }
      if (sql.includes("INSERT INTO public.alerti_daily_report_runs")) {
        return { rows: [{ id: runId }], rowCount: 1 };
      }
      if (sql.includes("FROM public.alerti_competitors c")) {
        return { rows: competitors, rowCount: competitors.length };
      }
      if (sql.includes("WITH new_arrivals AS")) {
        return { rows: events, rowCount: events.length };
      }
      if (sql.includes("SELECT r.id, r.status, w.report_email")) {
        return { rows: [{ id: runId, status: runStatus, report_email: savedRecipient }], rowCount: 1 };
      }
      if (sql.includes("UPDATE public.alerti_daily_report_runs")) return { rows: [], rowCount: 1 };
      throw new Error(`Unexpected query: ${sql.slice(0, 90)}`);
    },
    release() {},
  };
  const previous = globalThis.__alertiReportsPool;
  globalThis.__alertiReportsPool = { connect: async () => client };
  return {
    calls,
    restore() {
      if (previous === undefined) delete globalThis.__alertiReportsPool;
      else globalThis.__alertiReportsPool = previous;
    },
  };
}

function withEmailEnvironment(config, fn) {
  const previous = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    ALERTI_FROM_EMAIL: process.env.ALERTI_FROM_EMAIL,
  };
  process.env.RESEND_API_KEY = config?.apiKey ?? "test-resend-key";
  process.env.ALERTI_FROM_EMAIL = config?.from ?? "Alerti <reports@example.com>";
  if (config?.apiKey === null) delete process.env.RESEND_API_KEY;
  if (config?.from === null) delete process.env.ALERTI_FROM_EMAIL;
  const restore = () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  return Promise.resolve().then(fn).finally(restore);
}

function emailFetch(providerResponse = () => ({ ok: true, status: 200, json: async () => ({ id: "resend-123" }) })) {
  const calls = [];
  const fetchFn = async (url, options) => {
    calls.push({ url, options, payload: JSON.parse(options.body) });
    return providerResponse();
  };
  return { calls, fetchFn };
}

function makeHandler({ email, pool, generated = async () => ({ subject: "Alerti daily intelligence", text: "No tracked changes detected." }), ...overrides } = {}) {
  return createReportsHandler({
    getPoolFn: () => globalThis.__alertiReportsPool,
    getSecret: () => secret,
    getDatabaseUrl: () => "postgresql://test",
    fetchFn: email?.fetchFn || (async () => { throw new Error("unexpected fetch"); }),
    generateReportFn: generated,
    ...overrides,
  });
}

test("run: due detection, report generation, workspace recipient and one delivery", async () => {
  await withEmailEnvironment({}, async () => {
    const pool = installPool({
      competitors: [{ id: "c1", store_domain: "shop.example.com", catalogue_status: "accessible", product_count: 3 }],
    });
    const email = emailFetch();
    let generatedContext;
    const handler = makeHandler({
      pool,
      email,
      generated: async context => {
        generatedContext = context;
        return { subject: "Alerti daily intelligence", text: "No tracked changes were detected in the 24-hour window." };
      },
    });
    const previousError = console.error;
    console.error = () => {};
    try {
      const res = response();
      await handler(request(), res);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.body, { ok: true, sent: true, report_run_id: runId });

      const claim = pool.calls.find(call => call.sql.includes("FOR UPDATE OF w SKIP LOCKED"));
      assert.match(claim.sql, /\(now\(\) AT TIME ZONE w\.report_timezone\)::time/);
      assert.match(claim.sql, /status = 'failed'/);
      assert.match(claim.sql, /w\.expires_at > now\(\)/);
      assert.ok(claim.sql.includes("w.report_email IS NOT NULL"));

      const insert = pool.calls.find(call => call.sql.includes("INSERT INTO public.alerti_daily_report_runs"));
      assert.equal(insert.params[2], "2026-12-15", "workspace-local report date is a stable string");
      assert.equal(typeof insert.params[2], "string");

      assert.equal(generatedContext.has_changes, false);
      assert.equal(generatedContext.event_count, 0);
      assert.equal(generatedContext.competitors.length, 1);

      assert.equal(email.calls.length, 1);
      assert.equal(email.calls[0].url, "https://api.resend.com/emails");
      assert.deepEqual(email.calls[0].payload.to, [recipient]);
      assert.equal(email.calls[0].payload.subject, "Alerti daily intelligence");
      assert.equal(email.calls[0].options.headers["Idempotency-Key"], `alerti-daily-report-${runId}`);
      assert.ok(pool.calls.some(call => call.sql.includes("SET status = 'sent'")));
      assert.ok(!pool.calls.some(call => call.sql.includes("SET status = 'failed', error_code = $2")));
    } finally {
      console.error = previousError;
      pool.restore();
    }
  });
});

test("run: nothing due means no generation and no email", async () => {
  await withEmailEnvironment({}, async () => {
    const pool = installPool({ due: false });
    const email = emailFetch();
    const handler = makeHandler({ pool, email, generated: async () => { throw new Error("should not generate"); } });
    try {
      const res = response();
      await handler(request(), res);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.body, { ok: true, claimed: false });
      assert.equal(email.calls.length, 0);
    } finally { pool.restore(); }
  });
});

test("delivery is only marked sent after the provider confirms a message id", async () => {
  for (const providerResponse of [
    () => ({ ok: true, status: 200, json: async () => ({}) }),
    () => ({ ok: true, status: 200, json: async () => { throw new Error("bad body"); } }),
  ]) {
    await withEmailEnvironment({}, async () => {
      const pool = installPool();
      const email = emailFetch(providerResponse);
      const handler = makeHandler({ pool, email });
      const previousError = console.error;
      console.error = () => {};
      try {
        const res = response();
        await handler(request(), res);
        assert.equal(res.statusCode, 502);
        assert.equal(res.body.sent, undefined);
        assert.match(res.body.error, /unconfirmed|retry/i);
        assert.ok(!pool.calls.some(call => call.sql.includes("SET status = 'sent'")));
        assert.ok(pool.calls.some(call => call.sql.includes("SET status = 'failed', error_code = $2")));
      } finally {
        console.error = previousError;
        pool.restore();
      }
    });
  }
});

test("an invalid saved recipient stops delivery before the provider is called", async () => {
  await withEmailEnvironment({}, async () => {
    const pool = installPool({ savedRecipient: "" });
    const email = emailFetch();
    const handler = makeHandler({ pool, email });
    const previousError = console.error;
    const logs = [];
    console.error = (...args) => logs.push(args.join(" "));
    try {
      const res = response();
      await handler(request(), res);
      assert.equal(res.statusCode, 502);
      assert.equal(email.calls.length, 0);
      const failed = pool.calls.find(call => call.sql.includes("SET status = 'failed', error_code = $2"));
      assert.equal(failed.params[1], "invalid_recipient");
      assert.ok(logs.some(line => line.includes("reason=invalid_recipient")));
      assert.ok(logs.every(line => !line.includes("test-resend-key")));
    } finally {
      console.error = previousError;
      pool.restore();
    }
  });
});

test("missing sender configuration fails the run instead of leaving it processing", async () => {
  await withEmailEnvironment({ apiKey: null }, async () => {
    const pool = installPool();
    const email = emailFetch();
    const handler = makeHandler({ pool, email });
    const previousError = console.error;
    console.error = () => {};
    try {
      const res = response();
      await handler(request(), res);
      assert.equal(res.statusCode, 503);
      assert.match(res.body.error, /not configured/i);
      assert.equal(email.calls.length, 0);
      const failed = pool.calls.find(call => call.sql.includes("SET status = 'failed', error_code = $2"));
      assert.equal(failed.params[1], "not_configured");
      assert.ok(!pool.calls.some(call => call.sql.includes("SET status = 'sent'")));
    } finally {
      console.error = previousError;
      pool.restore();
    }
  });
});

test("an already-sent run is never delivered a second time", async () => {
  await withEmailEnvironment({}, async () => {
    const pool = installPool({ runStatus: "sent" });
    const email = emailFetch();
    const handler = makeHandler({ pool, email });
    try {
      const res = response();
      await handler(request({ action: "deliver", report_run_id: runId, subject: "Subject", text: "Body" }), res);
      assert.equal(res.statusCode, 409);
      assert.equal(email.calls.length, 0);
      assert.ok(!pool.calls.some(call => call.sql.includes("SET status = 'sent'")));
    } finally { pool.restore(); }
  });
});

test("report generation failure is visible, recorded and never emailed", async () => {
  await withEmailEnvironment({}, async () => {
    const pool = installPool();
    const email = emailFetch();
    const handler = makeHandler({ pool, email, generated: async () => { throw new Error("groq_request_failed"); } });
    const previousError = console.error;
    const logs = [];
    console.error = (...args) => logs.push(args.join(" "));
    try {
      const res = response();
      await handler(request(), res);
      assert.equal(res.statusCode, 502);
      assert.equal(email.calls.length, 0);
      assert.ok(pool.calls.some(call => call.sql.includes("error_code = 'report_generation_failed'")));
      assert.ok(logs.some(line => line.includes("stage=generate reason=groq_request_failed")));
    } finally {
      console.error = previousError;
      pool.restore();
    }
  });
});

test("the scheduler secret is required for the run action", async () => {
  await withEmailEnvironment({}, async () => {
    const pool = installPool();
    const email = emailFetch();
    const handler = makeHandler({ pool, email });
    const previousError = console.error;
    const logs = [];
    console.error = (...args) => logs.push(args.join(" "));
    try {
      const res = response();
      await handler(request({ action: "run" }, "Bearer wrong-secret"), res);
      assert.equal(res.statusCode, 401);
      assert.equal(pool.calls.length, 0);
      assert.equal(email.calls.length, 0);
      assert.ok(logs.some(line => line.includes("reason=scheduler_secret_mismatch")));
      assert.ok(logs.every(line => !line.includes("wrong-secret") && !line.includes(secret)));
    } finally { console.error = previousError; pool.restore(); }
  });
});

test("claim returns a stable workspace-local date and a grounded report context", async () => {
  await withEmailEnvironment({}, async () => {
    const pool = installPool({
      events: [{
        product_id: "p1", competitor_id: "c1", store_domain: "shop.example.com", title: "Bag",
        product_url: "https://shop.example.com/products/bag", currency: null,
        previous_price: "20.00", current_price: "15.00", previous_stock: true, current_stock: true,
        event_type: "PRICE_DROP", observed_at: "2026-12-15T02:00:00Z",
      }],
    });
    const email = emailFetch();
    const handler = makeHandler({ pool, email });
    try {
      const res = response();
      await handler(request({ action: "claim" }), res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.claimed, true);
      assert.equal(res.body.report_date, "2026-12-15");
      assert.equal(res.body.report_timezone, "Asia/Kolkata");
      assert.equal(res.body.daily_report_time, "08:00");
      assert.equal(res.body.report_context.has_changes, true);
      assert.equal(res.body.report_context.events[0].event_type, "PRICE_DROP");
      assert.equal(res.body.report_context.event_count, 1);
      assert.equal(res.body.report_email, undefined, "recipient is resolved server-side at delivery");
      assert.equal(email.calls.length, 0);
    } finally { pool.restore(); }
  });
});

test("a provider rejection records the HTTP status in the report ledger", async () => {
  await withEmailEnvironment({}, async () => {
    const pool = installPool();
    const email = emailFetch(() => ({
      ok: false, status: 403,
      text: async () => JSON.stringify({ name: "validation_error", message: "You can only send testing emails to your own email address (customer@example.com)." }),
    }));
    const handler = makeHandler({ pool, email });
    const previousError = console.error;
    console.error = () => {};
    try {
      const res = response();
      await handler(request(), res);
      assert.equal(res.statusCode, 502);
      assert.match(res.body.error, /HTTP 403/);
      assert.ok(!res.body.error.includes("customer@example.com"));
      const failed = pool.calls.find(call => call.sql.includes("SET status = 'failed', error_code = $2"));
      assert.equal(failed.params[1], "provider_rejected_403");
      assert.ok(!pool.calls.some(call => call.sql.includes("SET status = 'sent'")));
    } finally {
      console.error = previousError;
      pool.restore();
    }
  });
});
