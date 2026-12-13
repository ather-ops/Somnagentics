import pg from "pg";
import { getAlertiWorkspaceId, isAlertiSameOrigin } from "./alerti-auth.js";

function getPool() {
  globalThis.__alertiReportHistoryPool ||= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  return globalThis.__alertiReportHistoryPool;
}

function send(res, status, body) {
  return res.status(status).json(body);
}

export async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Vary", "Cookie, Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed." });
  }
  if (!isAlertiSameOrigin(req)) return send(res, 403, { error: "Invalid request origin." });
  if (!process.env.DATABASE_URL) return send(res, 503, { error: "Alerti storage is not configured." });

  let client;
  try {
    client = await getPool().connect();
    const workspaceId = await getAlertiWorkspaceId(req, client);
    if (!workspaceId) {
      return send(res, 401, { error: "Your workspace session has expired. Refresh the page to reopen it." });
    }

    const result = await client.query(
      `SELECT id, report_date, status, subject, report_text,
              sent_at, created_at, error_code
         FROM public.alerti_daily_report_runs
        WHERE workspace_id = $1
        ORDER BY report_date DESC, created_at DESC
        LIMIT 60`,
      [workspaceId],
    );

    return send(res, 200, { ok: true, reports: result.rows });
  } catch (error) {
    console.error(`Alerti report history request failed: code=${error?.code || "unknown"}`);
    return send(res, 503, { error: "Unable to load report history right now." });
  } finally {
    client?.release();
  }
}
