import { randomUUID } from "node:crypto";
import pg from "pg";
import { getAlertiWorkspaceId, isAlertiSameOrigin } from "./alerti-auth.js";
import { verifyShopifyStorefront } from "./alerti-store-verification.js";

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
  try { parsed = new URL(value.includes("://") ? value : `https://${value}`); }
  catch { return null; }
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
      const [result, workspace] = await Promise.all([
        client.query(
          `SELECT id, store_url, store_domain, platform, status, created_at,
                  verified_at, last_verification_at, verification_error
             FROM public.alerti_competitors
            WHERE workspace_id = $1
            ORDER BY created_at DESC`,
          [workspaceId],
        ),
        client.query(
          `SELECT report_email FROM public.alerti_anonymous_workspaces WHERE id = $1 LIMIT 1`,
          [workspaceId],
        ),
      ]);
      return send(res, 200, {
        ok: true,
        stores: result.rows,
        report_email: workspace.rows[0]?.report_email || "",
      });
    }

    if (req.method === "POST" && req.body?.action === "save-recipient") {
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      if (email.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
        return send(res, 400, { error: "Enter a valid email address for monitoring reports." });
      }
      await client.query(
        `UPDATE public.alerti_anonymous_workspaces
            SET report_email = $1, report_email_updated_at = now(), updated_at = now()
          WHERE id = $2`,
        [email, workspaceId],
      );
      return send(res, 200, { ok: true, report_email: email, message: "Report recipient saved to this private workspace." });
    }

    if (req.method === "POST" && req.body?.action === "verify") {
      const id = req.body?.id;
      if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
        return send(res, 400, { error: "A valid store ID is required." });
      }
      const selected = await client.query(
        `SELECT id, store_url FROM public.alerti_competitors
          WHERE id = $1 AND workspace_id = $2 LIMIT 1`,
        [id, workspaceId],
      );
      if (!selected.rowCount) return send(res, 404, { error: "Store not found in this workspace." });

      const verification = await verifyShopifyStorefront(selected.rows[0].store_url);
      const updated = await client.query(
        `UPDATE public.alerti_competitors
            SET platform = $1,
                status = $2,
                verified_at = CASE WHEN $3 THEN now() ELSE NULL END,
                last_verification_at = now(),
                verification_error = $4,
                updated_at = now()
          WHERE id = $5 AND workspace_id = $6
          RETURNING id, store_url, store_domain, platform, status, created_at,
                    verified_at, last_verification_at, verification_error`,
        [verification.platform, verification.verified ? "active" : "error", verification.verified, verification.error, id, workspaceId],
      );
      return send(res, 200, {
        ok: true,
        verified: verification.verified,
        store: updated.rows[0],
        message: verification.verified
          ? "Shopify storefront verified. Product discovery can now be enabled."
          : "This storefront could not be verified as a public Shopify catalogue.",
      });
    }

    if (req.method === "POST") {
      const normalized = normalizeStoreUrl(req.body?.store_url);
      if (!normalized) return send(res, 400, { error: "Enter a valid public HTTPS storefront domain." });
      const count = await client.query(
        "SELECT count(*)::int AS total FROM public.alerti_competitors WHERE workspace_id = $1",
        [workspaceId],
      );
      if (count.rows[0].total >= 10) return send(res, 409, { error: "The beta workspace can monitor up to 10 competitor stores." });
      const result = await client.query(
        `INSERT INTO public.alerti_competitors (id, workspace_id, store_url, store_domain, platform)
         VALUES ($1, $2, $3, $4, 'unknown')
         ON CONFLICT (workspace_id, store_domain) DO NOTHING
         RETURNING id, store_url, store_domain, platform, status, created_at,
                   verified_at, last_verification_at, verification_error`,
        [randomUUID(), workspaceId, normalized.storeUrl, normalized.domain],
      );
      if (!result.rowCount) return send(res, 409, { error: "This competitor store is already in your workspace." });
      return send(res, 201, { ok: true, store: result.rows[0] });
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
