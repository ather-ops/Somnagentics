import { timingSafeEqual } from "node:crypto";
import pg from "pg";
import { discoverAndSaveProducts } from "./alerti-catalogue.js";

const MAX_BATCH_SIZE = 1;
const CLAIM_LEASE_MINUTES = 20;

function getPool() {
  globalThis.__alertiMonitorPool ||= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  return globalThis.__alertiMonitorPool;
}

function send(res, status, body) {
  return res.status(status).json(body);
}

function authorized(req, secret) {
  const supplied = req.headers?.authorization;
  if (typeof secret !== "string" || secret.length < 32 ||
      typeof supplied !== "string" || !supplied.startsWith("Bearer ")) return false;
  const candidate = Buffer.from(supplied.slice(7));
  const expected = Buffer.from(secret);
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function requestedBatchSize(body) {
  const value = Number(body?.limit ?? 1);
  if (!Number.isInteger(value)) return 1;
  return Math.min(MAX_BATCH_SIZE, Math.max(1, value));
}

function retryDelayMinutes(error) {
  if (error === "catalogue_access_denied" || error === "catalogue_unsafe_destination") return 1440;
  if (error === "catalogue_not_available") return 1440;
  return 360;
}

export function createMonitorHandler({
  getPoolFn = getPool,
  discover = discoverAndSaveProducts,
  getSecret = () => process.env.ALERTI_SCHEDULER_SECRET || process.env.ALERTI_N8N_SECRET,
  getDatabaseUrl = () => process.env.DATABASE_URL,
} = {}) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return send(res, 405, { error: "Method not allowed." });
    }
    if (!authorized(req, getSecret())) return send(res, 401, { error: "Unauthorized scheduler request." });
    if (!getDatabaseUrl()) return send(res, 503, { error: "Alerti storage is not configured." });

    let client;
    try {
      client = await getPoolFn().connect();
      const limit = requestedBatchSize(req.body);
      const claimed = await client.query(
        `WITH due AS (
           SELECT id
             FROM public.alerti_competitors
            WHERE monitoring_enabled = true
              AND status = 'active'
              AND platform = 'shopify'
              AND next_catalogue_scan_at <= now()
            ORDER BY next_catalogue_scan_at ASC, created_at ASC
            FOR UPDATE SKIP LOCKED
            LIMIT $1
         )
         UPDATE public.alerti_competitors AS competitor
            SET next_catalogue_scan_at = now() + ($2::text || ' minutes')::interval,
                updated_at = now()
           FROM due
          WHERE competitor.id = due.id
         RETURNING competitor.id, competitor.workspace_id, competitor.store_url,
                   competitor.store_domain`,
        [limit, CLAIM_LEASE_MINUTES],
      );

      const results = [];
      for (const competitor of claimed.rows) {
        try {
          const discovery = await discover(client, {
            workspaceId: competitor.workspace_id,
            competitor,
          });
          const status = discovery.ok ? "accessible"
            : discovery.error === "catalogue_access_denied" ||
              discovery.error === "catalogue_unsafe_destination" ? "blocked"
            : discovery.error === "catalogue_not_available" ? "unavailable" : "error";
          const delay = discovery.ok ? 60 : retryDelayMinutes(discovery.error);
          await client.query(
            `UPDATE public.alerti_competitors
                SET catalogue_status = $1,
                    catalogue_error = $2,
                    catalogue_checked_at = now(),
                    last_catalogue_scan_at = now(),
                    next_catalogue_scan_at = now() + ($3::text || ' minutes')::interval,
                    updated_at = now()
              WHERE id = $4 AND workspace_id = $5`,
            [status, discovery.ok ? null : discovery.error, delay, competitor.id, competitor.workspace_id],
          );
          results.push({
            competitor_id: competitor.id,
            store_domain: competitor.store_domain,
            status,
            ...(discovery.ok ? {
              discovered_count: discovery.discovered_count,
              new_count: discovery.new_count,
              price_changes: discovery.price_changes,
              stock_changes: discovery.stock_changes,
              truncated: discovery.truncated,
            } : { error: discovery.error }),
          });
        } catch (error) {
          console.error(`Alerti scheduled catalogue scan failed: code=${error?.code || "unknown"}`);
          await client.query(
            `UPDATE public.alerti_competitors
                SET catalogue_status = 'error',
                    catalogue_error = 'catalogue_monitor_failed',
                    catalogue_checked_at = now(),
                    last_catalogue_scan_at = now(),
                    next_catalogue_scan_at = now() + interval '6 hours',
                    updated_at = now()
              WHERE id = $1 AND workspace_id = $2`,
            [competitor.id, competitor.workspace_id],
          );
          results.push({
            competitor_id: competitor.id,
            store_domain: competitor.store_domain,
            status: "error",
            error: "catalogue_monitor_failed",
          });
        }
      }

      return send(res, 200, {
        ok: true,
        claimed: claimed.rowCount,
        accessible: results.filter(item => item.status === "accessible").length,
        blocked: results.filter(item => item.status === "blocked").length,
        unavailable: results.filter(item => item.status === "unavailable").length,
        failed: results.filter(item => item.status === "error").length,
        results,
      });
    } catch (error) {
      console.error(`Alerti monitoring dispatch failed: code=${error?.code || "unknown"}`);
      return send(res, 503, { error: "Unable to run scheduled catalogue monitoring." });
    } finally {
      client?.release();
    }
  };
}

export const handler = createMonitorHandler();
