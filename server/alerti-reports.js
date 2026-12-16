import { randomUUID, timingSafeEqual } from "node:crypto";
import pg from "pg";
import { createAlertiEmailSender, isValidReportEmail } from "./alerti-email.js";

const CLAIM_STALE_MINUTES = 30;
const MAX_EVENTS = 150;

function getPool() {
  globalThis.__alertiReportsPool ||= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  return globalThis.__alertiReportsPool;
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

function safeSubject(value) {
  if (typeof value !== "string") return null;
  const subject = value.replace(/[\r\n]+/g, " ").trim();
  return subject.length > 0 && subject.length <= 180 ? subject : null;
}

function safeReportText(value) {
  if (typeof value !== "string" || value.length > 20000) return null;
  const cleaned = value
    .replace(/\\\r?\n/g, "\n")
    .replace(/\\([\\*_\x60#>\-])/g, "$1")
    .replace(/\*\*(.*?)\*\*/gs, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 ($2)")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}
async function claimDueReport(client) {
  await client.query("BEGIN");
  try {
    const due = await client.query(
      `SELECT w.id AS workspace_id, w.report_email,
              to_char(w.daily_report_time, 'HH24:MI') AS daily_report_time,
              w.report_timezone,
              (now() AT TIME ZONE w.report_timezone)::date AS report_date
         FROM public.alerti_anonymous_workspaces w
        WHERE w.report_email IS NOT NULL
          AND w.report_email <> ''
          AND w.expires_at > now()
          AND w.daily_report_time <= (now() AT TIME ZONE w.report_timezone)::time
          AND NOT EXISTS (
            SELECT 1 FROM public.alerti_daily_report_runs sent
             WHERE sent.workspace_id = w.id
               AND sent.report_date = (now() AT TIME ZONE w.report_timezone)::date
               AND sent.status = 'sent'
          )
          AND NOT EXISTS (
            SELECT 1 FROM public.alerti_daily_report_runs active
             WHERE active.workspace_id = w.id
               AND active.report_date = (now() AT TIME ZONE w.report_timezone)::date
               AND active.status = 'processing'
               AND active.claimed_at >= now() - ($1::text || ' minutes')::interval
          )
          -- A recently failed run backs off so one broken workspace cannot
          -- occupy the single claim slot on every scheduler invocation.
          AND NOT EXISTS (
            SELECT 1 FROM public.alerti_daily_report_runs recent
             WHERE recent.workspace_id = w.id
               AND recent.report_date = (now() AT TIME ZONE w.report_timezone)::date
               AND recent.status = 'failed'
               AND recent.claimed_at >= now() - ($1::text || ' minutes')::interval
          )
        ORDER BY w.daily_report_time ASC, w.created_at ASC
        LIMIT 1
        FOR UPDATE OF w SKIP LOCKED`,
      [CLAIM_STALE_MINUTES],
    );

    if (!due.rowCount) {
      await client.query("COMMIT");
      return null;
    }

    const workspace = due.rows[0];
    // pg returns `date` columns as JS Date objects at UTC midnight. Passing one
    // back makes the driver serialize it in the process timezone, which can
    // shift the workspace-local calendar date by a day. Use a plain date string.
    const reportDate = workspace.report_date instanceof Date
      ? workspace.report_date.toISOString().slice(0, 10)
      : String(workspace.report_date).slice(0, 10);
    const run = await client.query(
      `INSERT INTO public.alerti_daily_report_runs
         (id, workspace_id, report_date, status, claimed_at)
       VALUES ($1, $2, $3::date, 'processing', now())
       ON CONFLICT (workspace_id, report_date) DO UPDATE SET
         status = 'processing',
         claimed_at = now(),
         sent_at = NULL,
         provider_message_id = NULL,
         error_code = NULL
       WHERE public.alerti_daily_report_runs.status = 'failed'
          OR (public.alerti_daily_report_runs.status = 'processing'
              AND public.alerti_daily_report_runs.claimed_at < now() - ($4::text || ' minutes')::interval)
       RETURNING id`,
      [randomUUID(), workspace.workspace_id, reportDate, CLAIM_STALE_MINUTES],
    );

    if (!run.rowCount) {
      await client.query("COMMIT");
      return null;
    }

    await client.query("COMMIT");
    return { ...workspace, report_run_id: run.rows[0].id };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function loadReportContext(client, workspaceId) {
  const competitors = await client.query(
    `SELECT c.id, c.store_domain, c.catalogue_status,
            count(p.id)::int AS product_count
       FROM public.alerti_competitors c
       LEFT JOIN public.alerti_catalog_products p
         ON p.competitor_id = c.id AND p.workspace_id = c.workspace_id
      WHERE c.workspace_id = $1
      GROUP BY c.id
      ORDER BY c.store_domain ASC`,
    [workspaceId],
  );

  const events = await client.query(
    `WITH new_arrivals AS (
       SELECT p.id AS product_id, p.competitor_id, c.store_domain,
              p.title, p.product_url, p.currency,
              NULL::numeric AS previous_price, p.price AS current_price, NULL::boolean AS previous_stock,
              p.in_stock AS current_stock, 'FIRST_DETECTED'::text AS event_type,
              p.first_seen_at AS observed_at
         FROM public.alerti_catalog_products p
         JOIN public.alerti_competitors c
           ON c.id = p.competitor_id AND c.workspace_id = p.workspace_id
        WHERE p.workspace_id = $1
          AND p.first_seen_at >= now() - interval '24 hours'
     ),
     observed AS (
       SELECT h.*, p.product_url, c.store_domain,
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
          AND h.observed_at >= now() - interval '24 hours'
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
     )
     SELECT * FROM (
       SELECT * FROM new_arrivals
       UNION ALL
       SELECT * FROM price_events
       UNION ALL
       SELECT * FROM stock_events
     ) all_events
     ORDER BY observed_at DESC
     LIMIT $2`,
    [workspaceId, MAX_EVENTS],
  );

  return {
    window_hours: 24,
    competitors: competitors.rows,
    events: events.rows,
    event_count: events.rowCount,
    has_changes: events.rowCount > 0,
  };
}

async function markRunFailed(client, runId, reason) {
  await client.query(
    `UPDATE public.alerti_daily_report_runs
        SET status = 'failed', error_code = $2
      WHERE id = $1`,
    [runId, String(reason || "email_delivery_failed").slice(0, 100)],
  );
}

async function deliverReport(client, req, sendEmail) {
  const runId = req.body?.report_run_id;
  const subject = safeSubject(req.body?.subject);
  const text = safeReportText(req.body?.text);
  if (typeof runId !== "string" || !/^[0-9a-f-]{36}$/i.test(runId) || !subject || !text) {
    return { status: 400, body: { error: "A valid report run, subject and report text are required." } };
  }

  await client.query("BEGIN");
  try {
    const result = await client.query(
      `SELECT r.id, r.status, w.report_email
         FROM public.alerti_daily_report_runs r
         JOIN public.alerti_anonymous_workspaces w ON w.id = r.workspace_id
        WHERE r.id = $1
        FOR UPDATE OF r`,
      [runId],
    );
    const run = result.rows[0];
    if (!run) {
      await client.query("ROLLBACK");
      return { status: 404, body: { error: "Daily report run not found." } };
    }
    if (run.status === "sent") {
      await client.query("COMMIT");
      return { status: 409, body: { error: "This daily report has already been sent." } };
    }
    if (run.status !== "processing") {
      await client.query("ROLLBACK");
      return { status: 409, body: { error: "This daily report is not currently claimed." } };
    }
    // The destination always comes from the workspace, never from the caller.
    // Reject an unusable saved recipient instead of asking the provider to send
    // to an empty address and silently reporting a successful run.
    const recipient = typeof run.report_email === "string"
      ? run.report_email.trim().toLowerCase() : "";
    if (!isValidReportEmail(recipient)) {
      console.error("Alerti daily report delivery failed: stage=recipient reason=invalid_recipient");
      await markRunFailed(client, runId, "invalid_recipient");
      await client.query("COMMIT");
      return { status: 502, body: { error: "A valid saved report recipient is required. The report can be retried." } };
    }

    const email = await sendEmail({
      to: recipient,
      subject,
      text,
      idempotencyKey: `alerti-daily-report-${runId}`,
    });
    if (!email.ok) {
      // Never mark a run sent unless the provider confirmed acceptance with a
      // message id. The stable idempotency key makes a retry safe. Keep the
      // provider status in the ledger so a rejected report is diagnosable
      // from Supabase without exposing addresses or credentials.
      const errorCode = Number.isInteger(email.status)
        ? `${email.reason}_${email.status}` : email.reason;
      console.error(`Alerti daily report delivery failed: stage=email reason=${email.reason}${Number.isInteger(email.status) ? ` status=${email.status}` : ""}`);
      await markRunFailed(client, runId, errorCode);
      await client.query("COMMIT");
      const status = email.reason === "not_configured" ? 503 : 502;
      return { status, body: { error: `${email.message} The report can be retried.` } };
    }

    await client.query(
      `UPDATE public.alerti_daily_report_runs
          SET status = 'sent', sent_at = now(), provider_message_id = $2,
              subject = $3, report_text = $4, error_code = NULL
        WHERE id = $1`,
      [runId, email.providerMessageId, subject, text],
    );
    await client.query("COMMIT");
    return { status: 200, body: { ok: true, sent: true, report_run_id: runId } };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}


export async function generateReportWithGroq(reportContext, fetchFn) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("groq_not_configured");

  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  const response = await fetchFn("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 1800,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "You are Alerti, a factual competitive-intelligence analyst.",
            "Use only the supplied report_context. Never invent competitor actions, products, prices, stock states, dates, or causes.",
            "FIRST_DETECTED means Alerti observed the product for the first time during this monitoring period. It does NOT prove the competitor newly launched or added the product during that period. Describe these as newly detected or newly observed by Alerti, never as confirmed new arrivals.",
            "If events is empty, clearly say no tracked changes were detected in the 24-hour window; do not imply that no changes occurred outside monitored public data.",
            "Explain only changes explicitly represented by event_type, previous/current values, and observed_at.",
            "Write plain text suitable for an email. Do not use Markdown, asterisks for bold, backslash escapes, Markdown links, or Markdown headings. Use clear section headings and simple bullet characters. Include a short note that first detection is not proof of a newly launched product.",
            "Keep the report concise, useful, neutral, and suitable for a business customer.",
            'Return valid JSON only with exactly two string fields: "subject" and "text".',
          ].join(" "),
        },
        {
          role: "user",
          content: `Create the customer's daily competitive intelligence report from this data:\n${JSON.stringify(reportContext)}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!response.ok) throw new Error("groq_request_failed");
  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("groq_empty_response");

  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("groq_invalid_json");
  }
  const subject = safeSubject(parsed?.subject);
  const text = safeReportText(parsed?.text);
  if (!subject || !text) throw new Error("groq_invalid_report");
  return { subject, text };
}

export function createReportsHandler({
  getPoolFn = getPool,
  getSecret = () => process.env.ALERTI_SCHEDULER_SECRET || process.env.ALERTI_N8N_SECRET,
  getDatabaseUrl = () => process.env.DATABASE_URL,
  fetchFn = (...args) => fetch(...args),
  generateReportFn = generateReportWithGroq,
  sendEmailFn,
} = {}) {
  const sendEmail = sendEmailFn || createAlertiEmailSender({ fetchFn });

  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return send(res, 405, { error: "Method not allowed." });
    }
    if (!authorized(req, getSecret())) {
      // A missing/mismatched Vault bearer token silently stops every scheduled
      // report. Make that configuration failure visible without logging secrets.
      console.error("Alerti daily report request rejected: stage=auth reason=scheduler_secret_mismatch");
      return send(res, 401, { error: "Unauthorized scheduler request." });
    }
    if (!getDatabaseUrl()) return send(res, 503, { error: "Alerti storage is not configured." });

    let client;
    try {
      client = await getPoolFn().connect();
      const action = req.body?.action || "claim";
      if (action === "run") {
        const claimed = await claimDueReport(client);
        if (!claimed) return send(res, 200, { ok: true, claimed: false });
        let generated;
        try {
          const context = await loadReportContext(client, claimed.workspace_id);
          generated = await generateReportFn(context, fetchFn);
        } catch (error) {
          const reason = typeof error?.message === "string" && error.message.startsWith("groq_")
            ? error.message : "unexpected_error";
          console.error(`Alerti Groq report generation failed: stage=generate reason=${reason}`);
          await client.query(
            `UPDATE public.alerti_daily_report_runs
                SET status = 'failed', error_code = 'report_generation_failed'
              WHERE id = $1 AND status = 'processing'`,
            [claimed.report_run_id],
          );
          return send(res, 502, { ok: false, error: "AI report generation failed. The report can be retried." });
        }
        const delivery = await deliverReport(client, {
          body: {
            report_run_id: claimed.report_run_id,
            subject: generated.subject,
            text: generated.text,
          },
        }, sendEmail);
        if (delivery.status >= 500) {
          console.error(`Alerti daily report delivery failed: stage=deliver status=${delivery.status}`);
        }
        return send(res, delivery.status, delivery.body);
      }
      if (action === "claim") {
        const claimed = await claimDueReport(client);
        if (!claimed) return send(res, 200, { ok: true, claimed: false });
        const context = await loadReportContext(client, claimed.workspace_id);
        return send(res, 200, {
          ok: true,
          claimed: true,
          report_run_id: claimed.report_run_id,
          report_date: claimed.report_date instanceof Date
            ? claimed.report_date.toISOString().slice(0, 10)
            : String(claimed.report_date),
          daily_report_time: claimed.daily_report_time,
          report_timezone: claimed.report_timezone,
          report_context: context,
        });
      }
      if (action === "deliver") {
        const result = await deliverReport(client, req, sendEmail);
        if (result.status >= 500) {
          console.error(`Alerti daily report delivery failed: stage=deliver status=${result.status}`);
        }
        return send(res, result.status, result.body);
      }
      if (action === "release") {
        const runId = req.body?.report_run_id;
        if (typeof runId !== "string" || !/^[0-9a-f-]{36}$/i.test(runId)) {
          return send(res, 400, { error: "A valid report run is required." });
        }
        const updated = await client.query(
          `UPDATE public.alerti_daily_report_runs
              SET status = 'failed', error_code = 'report_generation_failed'
            WHERE id = $1 AND status = 'processing'
            RETURNING id`,
          [runId],
        );
        return send(res, 200, { ok: true, released: updated.rowCount === 1 });
      }
      return send(res, 400, { error: "Unsupported report action." });
    } catch (error) {
      console.error(`Alerti daily report dispatch failed: stage=dispatch code=${error?.code || "unknown"}`);
      return send(res, 503, { error: "Unable to process the daily report right now." });
    } finally {
      client?.release();
    }
  };
}

export const handler = createReportsHandler();
