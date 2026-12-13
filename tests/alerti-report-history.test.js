import test from "node:test";
import assert from "node:assert/strict";
import { handler } from "../server/alerti-report-history.js";

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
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
  const previous = globalThis.__alertiReportHistoryPool;
  globalThis.__alertiReportHistoryPool = { connect: async () => client };
  return {
    calls,
    restore() {
      if (previous === undefined) delete globalThis.__alertiReportHistoryPool;
      else globalThis.__alertiReportHistoryPool = previous;
    },
  };
}

test("requires a same-origin GET request", async () => {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const res = response();
  await handler({ method: "POST", headers: { origin: "https://example.com", host: "example.com" } }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, "GET");
  if (previous === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previous;
});

test("returns only reports scoped to the active workspace", async () => {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const rows = [{ id: "report-1", report_date: "2026-12-13", status: "sent", subject: "Daily report", report_text: "No changes.", sent_at: "2026-12-13T08:00:00Z" }];
  const pool = installPool(async (sql, params) => {
    if (sql.includes("FROM public.alerti_anonymous_sessions")) return { rows: [{ workspace_id: "workspace-123" }], rowCount: 1 };
    if (sql.includes("FROM public.alerti_daily_report_runs")) {
      assert.deepEqual(params, ["workspace-123"]);
      assert.ok(sql.includes("WHERE workspace_id = $1"));
      return { rows, rowCount: rows.length };
    }
    throw new Error("Unexpected query");
  });
  const res = response();
  try {
    await handler({
      method: "GET",
      url: "/api/alerti/reports",
      headers: { cookie: `alerti_session=${"a".repeat(48)}`, origin: "https://alerti.example", host: "alerti.example" },
    }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.reports, rows);
  } finally {
    pool.restore();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
});

test("rejects cross-origin reads", async () => {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test";
  const res = response();
  await handler({ method: "GET", headers: { origin: "https://evil.example", host: "alerti.example" } }, res);
  assert.equal(res.statusCode, 403);
  if (previous === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previous;
});
