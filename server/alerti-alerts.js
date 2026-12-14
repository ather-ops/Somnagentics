import pg from "pg";
import { getAlertiWorkspaceId, isAlertiSameOrigin } from "./alerti-auth.js";

const RANGES = { "24h": "24 hours", "7d": "7 days", "30d": "30 days" };
const TYPES = new Set(["ALL", "FIRST_DETECTED", "PRICE_DROP", "PRICE_INCREASE", "STOCK_CHANGE"]);

function getPool() {
  globalThis.__alertiAlertsPool ||= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  return globalThis.__alertiAlertsPool;
}

function send(res, status, body) {
  return res.status(status).json(body);
}

function readQuery(req) {
  try { return new URL(req.url || "/", "https://alerti.local").searchParams; }
  catch { return new URLSearchParams(); }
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
    if (!workspaceId) return send(res, 401, { error: "Your workspace session has expired. Refresh the page to reopen it." });

    const params = readQuery(req);
    const range = params.get("range") || "24h";
    const storeId = params.get("store_id") || "";
    const type = params.get("type") || "ALL";
    if (!Object.hasOwn(RANGES, range)) return send(res, 400, { error: "Choose a supported alert time range." });
    if (storeId && !/^[0-9a-f-]{36}$/i.test(storeId)) return send(res, 400, { error: "A valid competitor store ID is required." });
    if (!TYPES.has(type)) return send(res, 400, { error: "Choose a supported alert type." });

    const stores = await client.query(
      `SELECT id, store_domain
         FROM public.alerti_competitors
        WHERE workspace_id = $1
        ORDER BY store_domain ASC`,
      [workspaceId],
    );
    if (storeId && !stores.rows.some(store => store.id === storeId)) {
      return send(res, 404, { error: "Competitor store not found in this workspace." });
    }

    const result = await client.query(
      `WITH new_arrivals AS (
         SELECT p.id AS product_id, p.competitor_id, c.store_domain,
                p.title, p.product_url, p.currency,
                NULL::numeric AS previous_price, p.price AS current_price,
                NULL::boolean AS previous_stock, p.in_stock AS current_stock,
                'FIRST_DETECTED'::text AS event_type, p.first_seen_at AS observed_at
           FROM public.alerti_catalog_products p
           JOIN public.alerti_competitors c
             ON c.id = p.competitor_id AND c.workspace_id = p.workspace_id
          WHERE p.workspace_id = $1
            AND p.first_seen_at >= now() - $2::interval
            AND ($3::uuid IS NULL OR p.competitor_id = $3)
       ),
       observed AS (
         SELECT h.product_id, h.competitor_id, h.title, h.price, h.currency,
                h.in_stock, h.observed_at, p.product_url, c.store_domain,
                previous.price AS previous_price,
                previous.in_stock AS previous_stock
           FROM public.alerti_catalog_product_history h
           JOIN public.alerti_catalog_products p
             ON p.id = h.product_id AND p.workspace_id = h.workspace_id
           JOIN public.alerti_competitors c
             ON c.id = h.competitor_id AND c.workspace_id = h.workspace_id
           LEFT JOIN LATERAL (
             SELECT old.price, old.in_stock
               FROM public.alerti_catalog_product_history old
              WHERE old.product_id = h.product_id
                AND old.workspace_id = h.workspace_id
                AND old.observed_at < h.observed_at
              ORDER BY old.observed_at DESC
              LIMIT 1
           ) previous ON true
          WHERE h.workspace_id = $1
            AND h.observed_at >= now() - $2::interval
            AND ($3::uuid IS NULL OR h.competitor_id = $3)
       ),
       price_events AS (
         SELECT product_id, competitor_id, store_domain, title, product_url, currency,
                previous_price, price AS current_price, previous_stock,
                in_stock AS current_stock,
                CASE WHEN price < previous_price THEN 'PRICE_DROP'
                     ELSE 'PRICE_INCREASE' END AS event_type,
                observed_at
           FROM observed
          WHERE previous_price IS NOT NULL
            AND price IS NOT NULL
            AND price IS DISTINCT FROM previous_price
       ),
       stock_events AS (
         SELECT product_id, competitor_id, store_domain, title, product_url, currency,
                previous_price, price AS current_price, previous_stock,
                in_stock AS current_stock, 'STOCK_CHANGE'::text AS event_type,
                observed_at
           FROM observed
          WHERE previous_stock IS NOT NULL
            AND in_stock IS NOT NULL
            AND in_stock IS DISTINCT FROM previous_stock
       ),
       all_events AS (
         SELECT * FROM new_arrivals
         UNION ALL SELECT * FROM price_events
         UNION ALL SELECT * FROM stock_events
       )
       SELECT * FROM all_events
        WHERE ($4::text = 'ALL' OR event_type = $4)
        ORDER BY observed_at DESC
        LIMIT 300`,
      [workspaceId, RANGES[range], storeId || null, type],
    );

    const counts = result.rows.reduce((summary, event) => {
      summary[event.event_type] = (summary[event.event_type] || 0) + 1;
      return summary;
    }, {});
    return send(res, 200, {
      ok: true, range, store_id: storeId || null, type,
      stores: stores.rows, events: result.rows, counts, event_count: result.rowCount,
    });
  } catch (error) {
    console.error(`Alerti alerts request failed: code=${error?.code || "unknown"}`);
    return send(res, 503, { error: "Unable to load Alerti changes right now." });
  } finally {
    client?.release();
  }
}
