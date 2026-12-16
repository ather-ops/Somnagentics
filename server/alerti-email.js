/**
 * Shared transactional email delivery for Alerti's store-verification and
 * daily-report emails.
 *
 * Two providers, selected with ALERTI_EMAIL_PROVIDER:
 *   - "resend" (default): requires a domain verified in Resend. Without one,
 *     Resend's onboarding@resend.dev test sender can only reach the Resend
 *     account address. This is a server-side anti-abuse rule, not app logic.
 *   - "brevo": verifies a SINGLE sender address with a confirmation email, so
 *     no domain or DNS records are needed. Free plan: 300 emails/day.
 *
 * A 2xx alone does not confirm acceptance: we require a provider message id.
 * Every send carries a stable idempotency key so retries cannot create
 * duplicates. Never log addresses, keys, subjects or bodies.
 */

import { createHash } from "node:crypto";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const BREVO_EMAILS_URL = "https://api.brevo.com/v3/smtp/email";
const REQUEST_TIMEOUT_MS = 8000;
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 300;
const MAX_PROVIDER_ERROR_CHARS = 240;

export function isValidReportEmail(email) {
  return typeof email === "string" && email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function logFailure(stage, { status, reason, attempt, providerError } = {}) {
  const parts = [`stage=${stage}`];
  if (Number.isInteger(status)) parts.push(`status=${status}`);
  if (reason) parts.push(`reason=${reason}`);
  if (Number.isInteger(attempt)) parts.push(`attempt=${attempt}`);
  if (providerError) parts.push(`provider_error=${providerError}`);
  console.error(`Alerti email delivery failed: ${parts.join(" ")}`);
}

function environmentConfig() {
  return {
    provider: process.env.ALERTI_EMAIL_PROVIDER,
    apiKey: process.env.RESEND_API_KEY,
    brevoApiKey: process.env.BREVO_API_KEY,
    from: process.env.ALERTI_FROM_EMAIL,
  };
}

function resolveConfig(raw) {
  const provider = typeof raw?.provider === "string" && raw.provider.trim().toLowerCase() === "brevo"
    ? "brevo" : "resend";
  const keyValue = provider === "brevo" ? raw?.brevoApiKey : raw?.apiKey;
  return {
    provider,
    apiKey: typeof keyValue === "string" ? keyValue.trim() : "",
    from: typeof raw?.from === "string" ? raw.from.trim() : "",
  };
}

function apiKeyName(provider) {
  return provider === "brevo" ? "BREVO_API_KEY" : "RESEND_API_KEY";
}

/** Brevo needs the name and address split; Resend accepts "Name <addr>". */
function parseSender(from) {
  const match = String(from).match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  const email = (match ? match[2] : from).trim();
  const name = match?.[1]?.replace(/["\r\n]/g, "").trim().slice(0, 80);
  return { name: name || "Alerti", email };
}

function fromDomain(from) {
  return (String(from).match(/@([A-Za-z0-9.-]+)/) || [, ""])[1].toLowerCase();
}

/** Brevo requires a UUID idempotency key (30-minute TTL). */
function brevoUuid(key) {
  const h = createHash("sha256").update(key).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Strip anything that could be a credential or a personal address. */
function sanitizeProviderText(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[address]")
    .replace(/\bre_[A-Za-z0-9_-]{8,}\b/g, "[key]")
    .replace(/\bxkeysib-[A-Za-z0-9_-]{8,}\b/g, "[key]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_PROVIDER_ERROR_CHARS);
}

async function readProviderError(response) {
  try {
    let parsed = null;
    if (typeof response?.text === "function") {
      const raw = await response.text();
      if (typeof raw === "string" && raw.length <= 4096) {
        try { parsed = JSON.parse(raw); } catch { /* Not JSON. */ }
      }
    } else if (typeof response?.json === "function") {
      try { parsed = await response.json(); } catch { /* Not JSON. */ }
    }
    const name = typeof parsed?.name === "string" ? parsed.name : "";
    const code = typeof parsed?.code === "string" ? parsed.code : "";
    return {
      name: (name || code).replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 60),
      code: code.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 60),
      message: sanitizeProviderText(parsed?.message),
    };
  } catch {
    return { name: "", code: "", message: "" };
  }
}

/** Turn a provider status into an instruction the workspace owner can act on. */
function providerGuidance(status, { provider, from, code } = {}) {
  if (provider === "brevo") {
    if (status === 401) return "BREVO_API_KEY was rejected. Create an API key under Brevo > SMTP & API > API keys, set it in Vercel Production and redeploy.";
    if (status === 402 || code === "not_enough_credits") return "Brevo sending quota is exhausted (the free plan allows 300 emails/day). Wait for the reset or upgrade.";
    if (status === 400 || status === 422) return "Brevo rejected the message. Confirm ALERTI_FROM_EMAIL is a verified sender under Brevo > Senders, domains, IPs (click the confirmation link Brevo emailed you), and check the recipient address.";
    if (status === 403) return "Brevo refused the sender. Verify the From address in Brevo and make sure the account has been approved for sending.";
    if (status === 429) return "Brevo rate limit reached. The send is retried automatically.";
    if (Number.isInteger(status) && status >= 500) return "Brevo is temporarily unavailable. The send is retried automatically.";
    return "Check the Brevo dashboard and the Vercel logs for this status code.";
  }
  if (status === 401) return "RESEND_API_KEY was rejected by Resend. Set a valid API key in Vercel Production and redeploy.";
  if (status === 403 && fromDomain(from).endsWith("resend.dev")) {
    return "ALERTI_FROM_EMAIL is Resend's test sender (onboarding@resend.dev), which can only email your Resend account address. Verify a sending domain in Resend — or set ALERTI_EMAIL_PROVIDER=brevo, which needs no domain.";
  }
  if (status === 403) return "Resend did not authorize this sender or recipient. Verify the ALERTI_FROM_EMAIL domain in Resend, check the API key's sending permission, and check Resend > Suppressions for this recipient.";
  if (status === 422) return "Resend rejected the message payload. Check ALERTI_FROM_EMAIL, the recipient address and the subject/text.";
  if (status === 429) return "Resend rate limit reached. The send is retried automatically; try again shortly if it keeps failing.";
  if (status === 409) return "Resend reported an idempotency conflict. Retry from a fresh workspace or after the day changes.";
  if (Number.isInteger(status) && status >= 500) return "Resend is temporarily unavailable. The send is retried automatically.";
  return "Check the Resend dashboard for this message and the Vercel logs for the status code.";
}

function isTransient(status) {
  return status === 429 || (Number.isInteger(status) && status >= 500);
}

function buildRequest({ provider, apiKey, from, recipient, subject, text, key }) {
  if (provider === "brevo") {
    return {
      url: BREVO_EMAILS_URL,
      options: {
        method: "POST",
        headers: { "api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: parseSender(from),
          to: [{ email: recipient }],
          subject,
          textContent: text,
          headers: { idempotencyKey: brevoUuid(key) },
        }),
      },
    };
  }
  return {
    url: RESEND_EMAILS_URL,
    options: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": key.slice(0, 200),
      },
      body: JSON.stringify({ from, to: [recipient], subject, text }),
    },
  };
}

function providerMessageId(provider, payload) {
  const value = provider === "brevo" ? payload?.messageId : payload?.id;
  return typeof value === "string" ? value.trim().slice(0, 200) : "";
}

/**
 * A safe, non-secret description of a sender that cannot reach arbitrary
 * recipients. Surfaced in the workspace so "the API said accepted but nobody
 * got an email" is explained without reading server logs.
 */
export function alertiSenderWarning(getConfig = environmentConfig) {
  const { provider, apiKey, from } = resolveConfig(getConfig());
  if (!apiKey || !from) {
    return `Email delivery is not configured. Set ${apiKeyName(provider)} and ALERTI_FROM_EMAIL in Vercel Production, then redeploy. No emails can be sent until this is done.`;
  }
  if (provider === "brevo") {
    if (/^(gmail|googlemail|outlook|hotmail|yahoo|icloud|aol)\./i.test(fromDomain(from))) {
      return "Brevo is configured with a free-mail sender. Brevo replaces the From address for free-mail senders and these messages often land in spam. Ask recipients to check their spam folder; move to an authenticated domain when you have one.";
    }
    return "";
  }
  if (fromDomain(from).endsWith("resend.dev")) {
    return "This workspace uses Resend's test sender (onboarding@resend.dev). It can ONLY deliver to the email address registered on your Resend account — every other recipient is refused. To email your team or customers without a domain, set ALERTI_EMAIL_PROVIDER=brevo and BREVO_API_KEY in Vercel Production, then redeploy. Otherwise verify a sending domain in Resend and set ALERTI_FROM_EMAIL to an address on it.";
  }
  return "";
}

export function createAlertiEmailSender({
  fetchFn,
  getConfig = environmentConfig,
  retryDelayMs = RETRY_DELAY_MS,
} = {}) {
  const call = fetchFn || ((...args) => fetch(...args));
  return async function sendAlertiEmail({ to, subject, text, idempotencyKey }) {
    const { provider, apiKey, from } = resolveConfig(getConfig() || {});
    const recipient = typeof to === "string" ? to.trim().toLowerCase() : "";
    const safeSubject = typeof subject === "string" ? subject.replace(/[\r\n]+/g, " ").trim() : "";
    const safeText = typeof text === "string" ? text.trim() : "";
    const key = typeof idempotencyKey === "string" ? idempotencyKey.trim() : "";

    if (!apiKey || !from) {
      logFailure("configuration", { reason: "sender_not_configured" });
      return {
        ok: false,
        reason: "not_configured",
        message: `Email delivery is not configured. Check ${apiKeyName(provider)} and ALERTI_FROM_EMAIL.`,
      };
    }
    if (!isValidReportEmail(recipient)) {
      logFailure("recipient", { reason: "invalid_recipient" });
      return { ok: false, reason: "invalid_recipient", message: "A valid saved report recipient is required before sending email." };
    }
    if (provider === "brevo" && !isValidReportEmail(parseSender(from).email)) {
      logFailure("configuration", { reason: "invalid_sender" });
      return { ok: false, reason: "invalid_message", message: "ALERTI_FROM_EMAIL must be one valid sender address for Brevo." };
    }
    if (!safeSubject || safeSubject.length > 180 || !safeText || !key) {
      logFailure("message", { reason: "invalid_message" });
      return { ok: false, reason: "invalid_message", message: "The email content could not be prepared." };
    }

    const { url, options } = buildRequest({
      provider, apiKey, from, recipient, subject: safeSubject, text: safeText, key,
    });

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      let response;
      try {
        // A fresh timeout per attempt; the stable idempotency key makes a retry
        // safe because the provider will not create a duplicate message.
        response = await call(url, { ...options, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      } catch {
        logFailure("provider_request", { reason: "unreachable", attempt });
        if (attempt < MAX_ATTEMPTS) { await delay(retryDelayMs); continue; }
        return { ok: false, reason: "provider_unreachable", message: "Email provider could not be reached after a retry. No email was confirmed." };
      }

      const status = Number.isInteger(response?.status) ? response.status : undefined;
      if (!response?.ok) {
        const providerError = await readProviderError(response);
        logFailure("provider_response", { status, reason: "rejected", attempt, providerError: providerError.name });
        // Brevo returns 400 duplicate_parameter when the same idempotency key
        // was already processed within 30 minutes: the email went out once.
        if (provider === "brevo" && status === 400 && providerError.code === "duplicate_parameter") {
          return { ok: true, providerMessageId: "brevo-duplicate-suppressed", message: "Email already sent; the duplicate request was suppressed." };
        }
        if (isTransient(status) && attempt < MAX_ATTEMPTS) { await delay(retryDelayMs); continue; }
        const providerName = provider === "brevo" ? "Brevo" : "Resend";
        const detail = providerError.message
          ? ` ${providerName} said: ${providerError.message.replace(/[.!\s]+$/, "")}.` : "";
        return {
          ok: false,
          reason: "provider_rejected",
          status,
          message: `Email provider rejected the message (HTTP ${status ?? "unknown"}). ${providerGuidance(status, { provider, from, code: providerError.code })}${detail}`,
        };
      }

      let payload;
      try { payload = await response.json(); } catch { payload = null; }
      const messageId = providerMessageId(provider, payload);
      if (!messageId) {
        logFailure("provider_response_body", { status, reason: "missing_message_id", attempt });
        return { ok: false, reason: "provider_unconfirmed", message: "Email provider did not confirm acceptance with a message id. Delivery is unconfirmed." };
      }
      return { ok: true, providerMessageId: messageId, message: "Email accepted by the provider." };
    }

    // The loop always returns on its final attempt; this keeps the contract explicit.
    return { ok: false, reason: "provider_unreachable", message: "Email provider could not be reached. No email was confirmed." };
  };
}

export const sendAlertiEmail = createAlertiEmailSender();
