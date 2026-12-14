import pg from "pg";
import { getAlertiWorkspaceId, isAlertiSameOrigin } from "./alerti-auth.js";

const RANGES = {
  "24h": "24 hours",
  "7d": "7 days",
  "30d": "30 days",
};

function getPool() {
  globalThis.__alertiProductsPool ||= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  return globalThis.__alertiProductsPool;
}

function send(res, status, body) {
  return res.status(status).json(body);
}

function readQuery(req) {
  try {
    return new URL(req.url || "/", "https://alerti.local").searchParams;
  } catch {
    return new URLSearchParams();
  }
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
    const productId = params.get("product_id");
    const range = params.get("range") || "24h";
    if (!Object.hasOwn(RANGES, range)) {
      return send(res, 400, { error: "Choose a supported history range." });
    }
    if (productId && !/^[0-9a-f-]{36}$/i.test(productId)) {
      return send(res, 400, { error: "A valid product ID is required." });
    }

    const products = await client.query(
      `SELECT p.id, p.competitor_id, c.store_domain, p.source_product_id,
              p.title, p.product_url, p.price, p.currency, p.in_stock,
              p.image_url, p.first_seen_at, p.last_seen_at
         FROM public.alerti_catalog_products p
         JOIN public.alerti_competitors c
           ON c.id = p.competitor_id AND c.workspace_id = p.workspace_id
        WHERE p.workspace_id = $1
        ORDER BY p.last_seen_at DESC, p.title ASC
        LIMIT 1000`,
      [workspaceId],
    );

    const competitors = await client.query(
      `SELECT c.id, c.store_domain, c.platform, c.status, c.verification_error,
              c.catalogue_status, c.catalogue_error, c.catalogue_checked_at,
              count(p.id)::int AS product_count
         FROM public.alerti_competitors c
         LEFT JOIN public.alerti_catalog_products p
           ON p.competitor_id = c.id AND p.workspace_id = c.workspace_id
        WHERE c.workspace_id = $1
        GROUP BY c.id
        ORDER BY c.created_at DESC`,
      [workspaceId],
    );

    let history = [];
    if (productId) {
      const owned = await client.query(
        `SELECT id FROM public.alerti_catalog_products
          WHERE id = $1 AND workspace_id = $2 LIMIT 1`,
        [productId, workspaceId],
      );
      if (!owned.rowCount) return send(res, 404, { error: "Product not found in this workspace." });

      history = (await client.query(
        `SELECT price, currency, in_stock, observed_at
           FROM public.alerti_catalog_product_history
          WHERE product_id = $1 AND workspace_id = $2
            AND observed_at >= now() - $3::interval
          ORDER BY observed_at ASC
          LIMIT 2000`,
        [productId, workspaceId, RANGES[range]],
      )).rows;
    }

    return send(res, 200, {
      ok: true,
      products: products.rows,
      competitors: competitors.rows,
      selected_product_id: productId,
      range,
      history,
    });
  } catch (error) {
    console.error(`Alerti products request failed: code=${error?.code || "unknown"}`);
    return send(res, 503, { error: "Unable to load product intelligence right now." });
  } finally {
    client?.release();
  }
}
