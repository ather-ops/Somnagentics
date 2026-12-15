/**
 * Shared Resend delivery for Alerti's store-verification and daily-report emails.
 *
 * A 2xx status alone does not confirm that the provider accepted a message:
 * Resend returns a message id in its JSON response. Callers must honour the
 * returned `ok` flag, and every send carries an idempotency key so a retried
 * request cannot create a duplicate email.
 *
 * Never log addresses, subjects, bodies, keys or provider error payloads.
 */

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 15000;

export function isValidReportEmail(email) {
  return typeof email === "string" && email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function logFailure(stage, { status, reason } = {}) {
  const parts = [`stage=${stage}`];
  if (Number.isInteger(status)) parts.push(`status=${status}`);
  if (reason) parts.push(`reason=${reason}`);
  console.error(`Alerti email delivery failed: ${parts.join(" ")}`);
}

function environmentConfig() {
  return {
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.ALERTI_FROM_EMAIL,
  };
}

export function createAlertiEmailSender({
  fetchFn = (...args) => fetch(...args),
  getConfig = environmentConfig,
} = {}) {
  return async function sendAlertiEmail({ to, subject, text, idempotencyKey }) {
    const config = getConfig() || {};
    const apiKey = typeof config.apiKey === "string" ? config.apiKey.trim() : "";
    const from = typeof config.from === "string" ? config.from.trim() : "";
    const recipient = typeof to === "string" ? to.trim().toLowerCase() : "";
    const safeSubject = typeof subject === "string" ? subject.replace(/[\r\n]+/g, " ").trim() : "";
    const safeText = typeof text === "string" ? text.trim() : "";
    const key = typeof idempotencyKey === "string" ? idempotencyKey.trim() : "";

    if (!apiKey || !from) {
      logFailure("configuration", { reason: "sender_not_configured" });
      return {
        ok: false,
        reason: "not_configured",
        message: "Email delivery is not configured. Check RESEND_API_KEY and ALERTI_FROM_EMAIL.",
      };
    }
    if (!isValidReportEmail(recipient)) {
      logFailure("recipient", { reason: "invalid_recipient" });
      return {
        ok: false,
        reason: "invalid_recipient",
        message: "A valid saved report recipient is required before sending email.",
      };
    }
    if (!safeSubject || safeSubject.length > 180 || !safeText || !key) {
      logFailure("message", { reason: "invalid_message" });
      return { ok: false, reason: "invalid_message", message: "The email content could not be prepared." };
    }

    let response;
    try {
      response = await fetchFn(RESEND_EMAILS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": key.slice(0, 200),
        },
        body: JSON.stringify({ from, to: [recipient], subject: safeSubject, text: safeText }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      logFailure("provider_request", { reason: "unreachable" });
      return {
        ok: false,
        reason: "provider_unreachable",
        message: "Email provider could not be reached. No email was confirmed.",
      };
    }

    if (!response?.ok) {
      logFailure("provider_response", { status: response?.status, reason: "rejected" });
      return {
        ok: false,
        reason: "provider_rejected",
        status: response?.status,
        message: "Email provider rejected the message. Check the Alerti sender configuration.",
      };
    }

    let payload;
    try { payload = await response.json(); }
    catch { payload = null; }
    const providerMessageId = typeof payload?.id === "string" ? payload.id.trim().slice(0, 200) : "";
    if (!providerMessageId) {
      logFailure("provider_response_body", { status: response.status, reason: "missing_message_id" });
      return {
        ok: false,
        reason: "provider_unconfirmed",
        message: "Email provider did not confirm acceptance with a message id. Delivery is unconfirmed.",
      };
    }

    return { ok: true, providerMessageId, message: "Email accepted by the provider." };
  };
}

export const sendAlertiEmail = createAlertiEmailSender();
