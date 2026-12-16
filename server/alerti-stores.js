import { createHash, randomUUID } from "node:crypto";
import pg from "pg";
import { getAlertiWorkspaceId, isAlertiSameOrigin } from "./alerti-auth.js";
import { verifyShopifyStorefront } from "./alerti-store-verification.js";
import { discoverAndSaveProducts } from "./alerti-catalogue.js";
import { cleanPublicStorefrontUrl } from "./alerti-url-guard.js";
import { alertiSenderWarning, createAlertiEmailSender, isValidReportEmail } from "./alerti-email.js";

// Kept as a named export here because existing callers/tests import it from
// this module. The validation itself lives with the shared email delivery code.
export { isValidReportEmail };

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

export function isValidDailyReportTime(value) {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

// One verification email per workspace/store/recipient/day (or per verify-all
// run/day). Resend returns the original response for a repeated key instead of
// sending a second message, which also makes browser retries safe. Hash the
// address so no recipient data is sent in the provider's idempotency header.
function setupEmailKey(workspaceId, scope, recipient, date = new Date().toISOString().slice(0, 10)) {
  const recipientHash = createHash("sha256")
    .update(String(recipient).trim().toLowerCase())
    .digest("hex").slice(0, 16);
  return `alerti-setup-${workspaceId}-${scope}-${recipientHash}-${date}`;
}

async function sendSetupEmail({ to, stores, verifiedCount, idempotencyKey, sendEmail }) {
  const allVerified = verifiedCount === stores.length;
  const subject = allVerified
    ? "Alerti: competitor store setup successful"
    : "Alerti: competitor store verification summary";
  const storeLines = stores.map(store =>
    `- ${store.store_domain}: ${store.status === "active" && store.platform === "shopify" ? "Shopify verified" : "Needs attention"}`
  );
  const text = [
    allVerified ? "Your Alerti competitor store setup was successful." : "Alerti finished checking your competitor stores. Some stores need attention.",
    "",
    `Verified: ${verifiedCount} of ${stores.length}`,
    "",
    "Store results:",
    ...storeLines,
    "",
    "You can return to your Alerti workspace to manage your competitor list.",
    "This email was sent because you added this address as your Alerti report recipient.",
  ].join("\n");

  const result = await sendEmail({ to, subject, text, idempotencyKey });
  return {
    sent: result.ok,
    message: result.ok
      ? "Verification email accepted by the email provider."
      : `No verification email was confirmed. ${result.message} Store verification results were saved.`,
  };
}

function normalizeStoreUrl(value) {
  return cleanPublicStorefrontUrl(value);
}

async function verifyAndSaveStore(client, workspaceId, store, verifyFn) {
  let verification;
  try {
    verification = await verifyFn(store.store_url);
  } catch {
    // An unexpected verifier failure must not be reported as a successful save.
    console.error("Alerti store verification failed: stage=verify reason=unexpected_error");
    throw new Error("store_verification_failed");
  }
  if (!verification || typeof verification.verified !== "boolean") {
    console.error("Alerti store verification failed: stage=verify reason=invalid_result");
    throw new Error("store_verification_failed");
  }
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
    [verification.platform, verification.verified ? "active" : "error", verification.verified, verification.error, store.id, workspaceId],
  );
  if (!updated.rowCount || !updated.rows[0]) {
    console.error("Alerti store verification failed: stage=persist reason=store_not_updated");
    throw new Error("store_verification_not_persisted");
  }
  if (!verification.verified) {
    // Diagnostic codes only; never log the storefront URL, address or body.
    const diagnostic = String(verification.error || "unknown")
      .replace(/[^a-z0-9_]/gi, "_").slice(0, 200);
    console.error(`Alerti store verification unsuccessful: diagnostic=${diagnostic}`);
  }
  return updated.rows[0];
}

export function createStoresHandler({
  getPoolFn = getPool,
  fetchFn = (...args) => fetch(...args),
  verifyFn = verifyShopifyStorefront,
  discoverFn = discoverAndSaveProducts,
  sendEmailFn,
  getSenderWarning = alertiSenderWarning,
} = {}) {
  const deps = {
    getPoolFn,
    verifyFn,
    discoverFn,
    sendEmail: sendEmailFn || createAlertiEmailSender({ fetchFn }),
    getSenderWarning,
  };
  return (req, res) => handleRequest(req, res, deps);
}

async function handleRequest(req, res, deps) {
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
    client = await deps.getPoolFn().connect();
    const workspaceId = await getAlertiWorkspaceId(req, client);
    if (!workspaceId) return send(res, 401, { error: "Your workspace session has expired. Refresh the page to reopen it." });

    if (req.method === "GET") {
      const [result, workspace] = await Promise.all([
        client.query(
          `SELECT id, store_url, store_domain, platform, status, created_at,
                  verified_at, last_verification_at, verification_error,
                  catalogue_status, catalogue_error, catalogue_checked_at,
                  monitoring_enabled, last_catalogue_scan_at, next_catalogue_scan_at
             FROM public.alerti_competitors
            WHERE workspace_id = $1
            ORDER BY created_at DESC`,
          [workspaceId],
        ),
        client.query(
          `SELECT report_email, to_char(daily_report_time, 'HH24:MI') AS daily_report_time,
                 report_timezone
            FROM public.alerti_anonymous_workspaces WHERE id = $1 LIMIT 1`,
          [workspaceId],
        ),
      ]);
      return send(res, 200, {
        ok: true,
        stores: result.rows,
        report_email: workspace.rows[0]?.report_email || "",
        daily_report_time: workspace.rows[0]?.daily_report_time || "08:00",
        report_timezone: workspace.rows[0]?.report_timezone || "Asia/Kolkata",
        email_sender_warning: deps.getSenderWarning(),
      });
    }

    if (req.method === "POST" && req.body?.action === "update-monitoring") {
      const dailyReportTime = req.body?.daily_report_time;
      const storeId = req.body?.store_id;
      const enabled = req.body?.enabled;

      if (dailyReportTime !== undefined && !isValidDailyReportTime(dailyReportTime)) {
        return send(res, 400, { error: "Choose a valid daily report time." });
      }
      if (storeId !== undefined &&
          (typeof storeId !== "string" || !/^[0-9a-f-]{36}$/i.test(storeId) ||
           typeof enabled !== "boolean")) {
        return send(res, 400, { error: "A valid store and monitoring state are required." });
      }
      if (dailyReportTime === undefined && storeId === undefined) {
        return send(res, 400, { error: "Choose a schedule setting to update." });
      }

      let savedTime = null;
      if (dailyReportTime !== undefined) {
        const saved = await client.query(
          `UPDATE public.alerti_anonymous_workspaces
              SET daily_report_time = $1::time, updated_at = now()
            WHERE id = $2
            RETURNING to_char(daily_report_time, 'HH24:MI') AS daily_report_time`,
          [dailyReportTime, workspaceId],
        );
        if (!saved.rowCount) return send(res, 409, { error: "Your Alerti workspace could not be found." });
        savedTime = saved.rows[0].daily_report_time;
      }

      let store = null;
      if (storeId !== undefined) {
        const updated = await client.query(
          `UPDATE public.alerti_competitors
              SET monitoring_enabled = $1,
                  next_catalogue_scan_at = CASE
                    WHEN $1 THEN LEAST(next_catalogue_scan_at, now())
                    ELSE next_catalogue_scan_at
                  END,
                  updated_at = now()
            WHERE id = $2 AND workspace_id = $3
              AND platform = 'shopify' AND status = 'active'
            RETURNING id, store_domain, monitoring_enabled,
                      last_catalogue_scan_at, next_catalogue_scan_at`,
          [enabled, storeId, workspaceId],
        );
        if (!updated.rowCount) {
          return send(res, 404, { error: "Verified competitor store not found in this workspace." });
        }
        store = updated.rows[0];
      }

      return send(res, 200, {
        ok: true,
        daily_report_time: savedTime,
        store,
        message: "Monitoring schedule updated.",
      });
    }

    if (req.method === "POST" && req.body?.action === "setup-and-verify") {
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      if (!isValidReportEmail(email)) {
        return send(res, 400, { error: "Enter a valid email address for monitoring reports." });
      }
      const normalized = normalizeStoreUrl(req.body?.store_url);
      if (!normalized) return send(res, 400, { error: "Enter a valid public HTTPS competitor storefront URL." });
      const dailyReportTime = req.body?.daily_report_time;
      if (!isValidDailyReportTime(dailyReportTime)) {
        return send(res, 400, { error: "Choose a valid daily report time." });
      }

      const savedWorkspace = await client.query(
        `UPDATE public.alerti_anonymous_workspaces
            SET report_email = $1,
                daily_report_time = $2::time,
                report_timezone = 'Asia/Kolkata',
                report_email_updated_at = now(),
                updated_at = now()
          WHERE id = $3
          RETURNING id, report_email, to_char(daily_report_time, 'HH24:MI') AS daily_report_time,
                    report_timezone`,
        [email, dailyReportTime, workspaceId],
      );
      if (!savedWorkspace.rowCount) {
        return send(res, 409, { error: "Your Alerti workspace could not be found. Refresh the page to create a new workspace." });
      }

      const inserted = await client.query(
        `INSERT INTO public.alerti_competitors (id, workspace_id, store_url, store_domain, platform)
         VALUES ($1, $2, $3, $4, 'unknown')
         ON CONFLICT (workspace_id, store_domain) DO NOTHING
         RETURNING id, store_url, store_domain, platform, status, created_at,
                   verified_at, last_verification_at, verification_error`,
        [randomUUID(), workspaceId, normalized.storeUrl, normalized.domain],
      );
      let store = inserted.rows[0];
      if (!store) {
        const existing = await client.query(
          `SELECT id, store_url, store_domain, platform, status, created_at
             FROM public.alerti_competitors
            WHERE workspace_id = $1 AND store_domain = $2 LIMIT 1`,
          [workspaceId, normalized.domain],
        );
        store = existing.rows[0];
      }
      if (!store) return send(res, 500, { error: "The competitor could not be saved. Please retry." });

      const verifiedStore = await verifyAndSaveStore(client, workspaceId, store, deps.verifyFn);
      const verifiedCount = verifiedStore.status === "active" && verifiedStore.platform === "shopify" ? 1 : 0;
      const emailResult = await sendSetupEmail({
        to: email,
        stores: [verifiedStore],
        verifiedCount,
        idempotencyKey: setupEmailKey(workspaceId, verifiedStore.id, email),
        sendEmail: deps.sendEmail,
      });
      return send(res, 200, {
        ok: true,
        report_email: savedWorkspace.rows[0]?.report_email || email,
        daily_report_time: savedWorkspace.rows[0]?.daily_report_time || dailyReportTime,
        report_timezone: savedWorkspace.rows[0]?.report_timezone || "Asia/Kolkata",
        store: verifiedStore,
        verified_count: verifiedCount,
        total_count: 1,
        email_sent: emailResult.sent,
        email_message: emailResult.message,
        email_sender_warning: deps.getSenderWarning(),
        message: verifiedCount === 1
          ? "Competitor verified as an accessible Shopify store."
          : "Competitor could not be verified. Review the verification result below.",
      });
    }

    if (req.method === "POST" && req.body?.action === "discover-products") {
      const storeId = req.body?.store_id;
      if (typeof storeId !== "string" || !/^[0-9a-f-]{36}$/i.test(storeId)) {
        return send(res, 400, { error: "A valid competitor store ID is required." });
      }
      const result = await client.query(
        `SELECT id, store_url, store_domain, platform, status
           FROM public.alerti_competitors
          WHERE id = $1 AND workspace_id = $2 LIMIT 1`,
        [storeId, workspaceId],
      );
      const competitor = result.rows[0];
      if (!competitor) return send(res, 404, { error: "Competitor not found in this workspace." });
      if (competitor.platform !== "shopify" || competitor.status !== "active") {
        return send(res, 409, { error: "Verify this competitor as an accessible Shopify store before discovering products." });
      }

      const discovery = await deps.discoverFn(client, { workspaceId, competitor });
      if (!discovery.ok) {
        const catalogueStatus = discovery.error === "catalogue_access_denied" ||
          discovery.error === "catalogue_unsafe_destination" ? "blocked"
          : discovery.error === "catalogue_not_available" ? "unavailable" : "error";
        const retryMinutes = catalogueStatus === "blocked" || catalogueStatus === "unavailable" ? 1440 : 360;
        await client.query(
          `UPDATE public.alerti_competitors
              SET catalogue_status = $1, catalogue_error = $2,
                  catalogue_checked_at = now(), last_catalogue_scan_at = now(),
                  next_catalogue_scan_at = now() + ($3::text || ' minutes')::interval,
                  updated_at = now()
            WHERE id = $4 AND workspace_id = $5`,
          [catalogueStatus, discovery.error, retryMinutes, competitor.id, workspaceId],
        );
        return send(res, 422, {
          error: "Alerti could not access this public product catalogue.",
          code: discovery.error,
          catalogue_status: catalogueStatus,
        });
      }
      await client.query(
        `UPDATE public.alerti_competitors
            SET catalogue_status = 'accessible', catalogue_error = NULL,
                catalogue_checked_at = now(), last_catalogue_scan_at = now(),
                next_catalogue_scan_at = now() + interval '60 minutes',
                updated_at = now()
          WHERE id = $1 AND workspace_id = $2`,
        [competitor.id, workspaceId],
      );
      return send(res, 200, { ok: true, store_id: competitor.id, catalogue_status: "accessible", ...discovery });
    }

    if (req.method === "POST" && req.body?.action === "save-recipient") {
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      if (!isValidReportEmail(email)) {
        return send(res, 400, { error: "Enter a valid email address for monitoring reports." });
      }
      const saved = await client.query(
        `UPDATE public.alerti_anonymous_workspaces
            SET report_email = $1, report_email_updated_at = now(), updated_at = now()
          WHERE id = $2
          RETURNING id, report_email`,
        [email, workspaceId],
      );
      if (!saved.rowCount) {
        return send(res, 409, { error: "Your Alerti workspace could not be found. Refresh the page to reopen it." });
      }
      // Use the validated, normalized address rather than trusting a RETURNING
      // row that a driver/database may omit.
      return send(res, 200, { ok: true, report_email: email, message: "Report recipient saved to this private workspace." });
    }

    if (req.method === "POST" && req.body?.action === "verify-all") {
      const [workspace, result] = await Promise.all([
        client.query(
          "SELECT report_email FROM public.alerti_anonymous_workspaces WHERE id = $1 LIMIT 1",
          [workspaceId],
        ),
        client.query(
          `SELECT id, store_url, store_domain, platform, status, created_at
             FROM public.alerti_competitors
            WHERE workspace_id = $1
            ORDER BY created_at DESC`,
          [workspaceId],
        ),
      ]);
      const recipient = workspace.rows[0]?.report_email || "";
      if (!isValidReportEmail(recipient)) {
        return send(res, 400, { error: "Save a valid report email before verifying your stores." });
      }
      if (!result.rowCount) return send(res, 400, { error: "Add at least one competitor store before verification." });

      const verifiedStores = [];
      for (const store of result.rows) {
        verifiedStores.push(await verifyAndSaveStore(client, workspaceId, store, deps.verifyFn));
      }
      const verifiedCount = verifiedStores.filter(store =>
        store.status === "active" && store.platform === "shopify"
      ).length;
      const email = await sendSetupEmail({
        to: recipient,
        stores: verifiedStores,
        verifiedCount,
        idempotencyKey: setupEmailKey(workspaceId, "all", recipient),
        sendEmail: deps.sendEmail,
      });
      return send(res, 200, {
        ok: true,
        stores: verifiedStores,
        total_count: verifiedStores.length,
        verified_count: verifiedCount,
        email_sent: email.sent,
        email_message: email.message,
        email_sender_warning: deps.getSenderWarning(),
        message: `${verifiedCount} of ${verifiedStores.length} competitor stores verified.`,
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
    // Log only stable diagnostic codes; no storefront URLs, emails or DB text.
    const reason = error?.message === "store_verification_failed" ? "verification_failed"
      : error?.message === "store_verification_not_persisted" ? "verification_not_persisted"
      : "unexpected_error";
    console.error(`Alerti stores request failed: stage=handler reason=${reason} code=${error?.code || "unknown"}`);
    return send(res, 503, { error: "Unable to access competitor stores right now." });
  } finally {
    client?.release();
  }
}

export const handler = createStoresHandler();
