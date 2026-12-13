import { randomUUID } from "node:crypto";
import pg from "pg";
import { getAlertiWorkspaceId, isAlertiSameOrigin } from "./alerti-auth.js";
import { verifyShopifyStore } from "./shopify-verification.js";

function getPool() {
  globalThis.__alertiStoresPool ||= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  return globalThis.__alertiStoresPool;
}

function send(res, status, body) {
  return res.status(status).json(body);
}

function normalizeStoreUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  let parsed;
  try {
    parsed = new URL(value.includes("://") ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return null;
  const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (!hostname || hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") || hostname.split(".").length < 2 ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(":")) return null;
  if (!hostname.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  return { storeUrl: `https://${hostname}`, domain: hostname };
}

export async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Vary", "Cookie, Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (!["GET", "POST", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST, DELETE");
    return send(res, 405, { error: "Method not allowed." });
  }
  if (!isAlertiSameOrigin(req)) return send(res, 403, { error: "Invalid request origin." });
  if (!process.env.DATABASE_URL) return send(res, 503, { error: "Alerti storage is not configured." });

  let client;
  try {
    client = await getPool().connect();
    const workspaceId = await getAlertiWorkspaceId(req, client);
    if (!workspaceId) return send(res, 401, { error: "Your workspace session has expired. Refresh the page to reopen it." });

    if (req.method === "GET") {
      const result = await client.query(
        `SELECT id, store_url, store_domain, platform, status, verified_at, created_at
           FROM public.alerti_competitors
          WHERE workspace_id = $1
          ORDER BY created_at DESC`,
        [workspaceId],
      );
      return send(res, 200, { ok: true, stores: result.rows });
    }

    if (req.method === "POST") {
      const normalized = normalizeStoreUrl(req.body?.store_url);
      if (!normalized) return send(res, 400, { error: "Enter a valid public HTTPS Shopify storefront domain." });
      const existing = await client.query(
        `SELECT id FROM public.alerti_competitors
          WHERE workspace_id = $1 AND store_domain = $2
          LIMIT 1`,
        [workspaceId, normalized.domain],
      );

      if (!existing.rowCount) {
        const count = await client.query(
          "SELECT count(*)::int AS total FROM public.alerti_competitors WHERE workspace_id = $1",
          [workspaceId],
        );
        if (count.rows[0].total >= 10) return send(res, 409, { error: "The beta workspace can monitor up to 10 competitor stores." });
      }

      const verification = globalThis.__alertiShopifyVerifier
        ? await globalThis.__alertiShopifyVerifier(normalized.domain)
        : await verifyShopifyStore(normalized.domain);
      if (!verification?.ok) {
        return send(res, 422, {
          error: "We couldn't verify this as a public Shopify storefront. Check the domain and try again.",
          code: "SHOPIFY_VERIFICATION_FAILED",
        });
      }

      if (existing.rowCount) {
        const updated = await client.query(
          `UPDATE public.alerti_competitors
              SET platform = 'shopify', verified_at = now(), status = 'pending', updated_at = now()
            WHERE workspace_id = $1 AND store_domain = $2
            RETURNING id, store_url, store_domain, platform, status, verified_at, created_at`,
          [workspaceId, normalized.domain],
        );
        return send(res, 200, { ok: true, store: updated.rows[0], verified: true });
      }

      const result = await client.query(
        `INSERT INTO public.alerti_competitors
           (id, workspace_id, store_url, store_domain, platform, status, verified_at, updated_at)
         VALUES ($1, $2, $3, $4, 'shopify', 'pending', now(), now())
         ON CONFLICT (workspace_id, store_domain) DO NOTHING
         RETURNING id, store_url, store_domain, platform, status, verified_at, created_at`,
        [randomUUID(), workspaceId, normalized.storeUrl, normalized.domain],
      );
      if (!result.rowCount) return send(res, 409, { error: "This competitor store was added in another request. Refresh your list." });
      return send(res, 201, { ok: true, store: result.rows[0], verified: true });
    }

    const id = req.body?.id;
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
      return send(res, 400, { error: "A valid store ID is required." });
    }
    const deleted = await client.query(
      "DELETE FROM public.alerti_competitors WHERE id = $1 AND workspace_id = $2 RETURNING id",
      [id, workspaceId],
    );
    if (!deleted.rowCount) return send(res, 404, { error: "Store not found in this workspace." });
    return send(res, 200, { ok: true, deleted: id });
  } catch (error) {
    console.error(`Alerti stores request failed: code=${error?.code || "unknown"}`);
    return send(res, 503, { error: "Unable to access competitor stores right now." });
  } finally {
    client?.release();
  }
}
