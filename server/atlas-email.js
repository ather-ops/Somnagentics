/**
 * Atlas email transport.
 *
 * A 2xx response alone is not proof of provider acceptance; Resend must return
 * a message id. Every send uses a stable idempotency key. Addresses, subjects,
 * bodies, tokens, API keys and provider error payloads are never logged.
 * Digest callers must pass signed HTTPS unsubscribe headers and escaped HTML.
 */

import { normalizeEmail } from "./atlas-auth.js";
import { normalizeText } from "./atlas-core.js";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 15000;

export function escapeAtlasHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeHttpsLink(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      ? url.toString()
      : "";
  } catch {
    return "";
  }
}

export function atlasUnsubscribeHeaders(url) {
  const safe = safeHttpsLink(url);
  if (!safe) return {};
  return {
    "List-Unsubscribe": `<${safe}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export function buildVerificationEmail(link) {
  const safe = safeHttpsLink(link);
  if (!safe) return null;
  const text = [
    "Verify your email address to sign in to Atlas.",
    "",
    safe,
    "",
    "This link is single use and expires in 15 minutes. If you did not request it, you can ignore this email.",
    "",
    "Atlas sends job digests only after email verification and explicit consent.",
  ].join("\n");
  return {
    subject: "Verify your Atlas email",
    text,
  };
}

export function buildAtlasTestMessage(unsubscribeUrl) {
  const safe = safeHttpsLink(unsubscribeUrl);
  if (!safe) return null;
  const text = [
    "This is a one-recipient Atlas delivery test.",
    "No job search, matching, or six-hour digest schedule is running.",
    "",
    `Unsubscribe: ${safe}`,
    "",
    "If you did not expect this message, use the unsubscribe link.",
  ].join("\n");
  return {
    subject: "Atlas single-recipient test message",
    text,
  };
}

function safeLog(stage, reason, status) {
  const parts = [`stage=${stage}`];
  if (Number.isInteger(status)) parts.push(`status=${status}`);
  if (reason) parts.push(`reason=${reason}`);
  console.error(`Atlas email delivery failed: ${parts.join(" ")}`);
}

export function createAtlasEmailSender({
  fetchFn = (...args) => fetch(...args),
  getConfig = () => ({
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.ATLAS_FROM_EMAIL,
  }),
} = {}) {
  return async function sendAtlasEmail(options) {
    const config = getConfig() || {};
    const apiKey = typeof config.apiKey === "string" ? config.apiKey.trim() : "";
    const from = normalizeEmail(config.from);
    const to = normalizeEmail(options?.to);
    const subject = normalizeText(options?.subject, 180).replace(/[\r\n]+/g, " ");
    const text = typeof options?.text === "string" ? options.text.slice(0, 20000).trim() : "";
    const html = typeof options?.html === "string" ? options.html.slice(0, 50000).trim() : "";
    const idempotencyKey = typeof options?.idempotencyKey === "string"
      ? options.idempotencyKey.slice(0, 200)
      : "";
    const extraHeaders = options?.headers && typeof options.headers === "object" ? options.headers : {};

    if (!apiKey || !from) {
      safeLog("configuration", "sender_not_configured");
      return { ok: false, reason: "not_configured" };
    }
    if (!to || !subject || !text || !idempotencyKey) {
      safeLog("message", "invalid_message");
      return { ok: false, reason: "invalid_message" };
    }
    for (const [name, value] of Object.entries(extraHeaders)) {
      if (!/^[A-Za-z0-9-]{1,80}$/.test(name) || typeof value !== "string" || /[\r\n]/.test(value)) {
        safeLog("headers", "invalid_header");
        return { ok: false, reason: "invalid_headers" };
      }
    }

    const payload = { from, to: [to], subject, text };
    if (html) payload.html = html;
    let response;
    try {
      response = await fetchFn(RESEND_EMAILS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
          ...extraHeaders,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      safeLog("provider_request", "unreachable");
      return { ok: false, reason: "provider_unreachable" };
    }
    if (!response?.ok) {
      safeLog("provider_response", "rejected", response?.status);
      return { ok: false, reason: "provider_rejected", status: response?.status };
    }
    let body;
    try { body = await response.json(); }
    catch { body = null; }
    const providerMessageId = typeof body?.id === "string" ? body.id.trim().slice(0, 200) : "";
    if (!providerMessageId) {
      safeLog("provider_response_body", "missing_message_id", response.status);
      return { ok: false, reason: "provider_unconfirmed" };
    }
    return { ok: true, providerMessageId };
  };
}

export const sendAtlasEmail = createAtlasEmailSender();
