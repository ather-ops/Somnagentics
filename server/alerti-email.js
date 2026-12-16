/**
 * Shared Resend delivery for Alerti's store-verification and daily-report emails.
 *
 * A 2xx status alone does not confirm that the provider accepted a message:
 * Resend returns a message id in its JSON response. Callers must honour the
 * returned `ok` flag, and every send carries an idempotency key so a retried
 * request cannot create a duplicate email.
 *
 * When Resend rejects a message its JSON error body explains exactly why
 * (unverified domain, test sender, invalid key, suppressed recipient...). That
 * body is read, sanitised and surfaced so a delivery failure is actionable
 * instead of a generic "check your configuration". Only the error name — never
 * an address, key, subject or body — is written to logs.
 */

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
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
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.ALERTI_FROM_EMAIL,
  };
}

/**
 * A safe, non-secret description of a sender that cannot reach arbitrary
 * recipients. Surfaced in the workspace so "the API said accepted but nobody
 * got an email" is explained without reading server logs.
 */
export function alertiSenderWarning(getConfig = environmentConfig) {
  const config = getConfig() || {};
  const apiKey = typeof config.apiKey === "string" ? config.apiKey.trim() : "";
  const from = typeof config.from === "string" ? config.from.trim() : "";
  if (!apiKey || !from) {
    return "Email delivery is not configured. Set RESEND_API_KEY and ALERTI_FROM_EMAIL in Vercel Production, then redeploy. No emails can be sent until this is done.";
  }
  const fromDomain = (from.match(/@([A-Za-z0-9.-]+)/) || [, ""])[1].toLowerCase();
  if (fromDomain.endsWith("resend.dev")) {
    return "This workspace uses Resend's test sender (onboarding@resend.dev). It can ONLY deliver to the email address registered on your Resend account — every other recipient is refused. To email your team or customers, add and verify a sending domain in Resend, set ALERTI_FROM_EMAIL to an address on that domain in Vercel Production, then redeploy.";
  }
  return "";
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
    return {
      name: typeof parsed?.name === "string"
        ? parsed.name.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 60) : "",
      message: sanitizeProviderText(parsed?.message),
    };
  } catch {
    return { name: "", message: "" };
  }
}

/** Turn the provider status into an instruction the workspace owner can act on. */
function providerGuidance(status, from) {
  const fromDomain = (String(from).match(/@([A-Za-z0-9.-]+)/) || [, ""])[1].toLowerCase();
  if (status === 401) {
    return "RESEND_API_KEY was rejected by Resend. Set a valid API key in Vercel Production and redeploy.";
  }
  if (status === 403 && fromDomain.endsWith("resend.dev")) {
    return "ALERTI_FROM_EMAIL is Resend's test sender (onboarding@resend.dev), which can only email your Resend account address. Add and verify a sending domain in Resend, set ALERTI_FROM_EMAIL to an address on that domain in Vercel Production, then redeploy.";
  }
  if (status === 403) {
    return "Resend did not authorize this sender or recipient. Verify the ALERTI_FROM_EMAIL domain in Resend, check the API key's sending permission, and check Resend > Suppressions for this recipient.";
  }
  if (status === 422) {
    return "Resend rejected the message payload. Check ALERTI_FROM_EMAIL, the recipient address and the subject/text.";
  }
  if (status === 429) {
    return "Resend rate limit reached. The send is retried automatically; try again shortly if it keeps failing.";
  }
  if (status === 409) {
    return "Resend reported an idempotency conflict. Retry from a fresh workspace or after the day changes.";
  }
  if (Number.isInteger(status) && status >= 500) {
    return "Resend is temporarily unavailable. The send is retried automatically.";
  }
  return "Check the Resend dashboard for this message and the Vercel logs for the status code.";
}

function isTransient(status) {
  return status === 429 || (Number.isInteger(status) && status >= 500);
}

export function createAlertiEmailSender({
  fetchFn = (...args) => fetch(...args),
  getConfig = environmentConfig,
  retryDelayMs = RETRY_DELAY_MS,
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

    const request = {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": key.slice(0, 200),
      },
      body: JSON.stringify({ from, to: [recipient], subject: safeSubject, text: safeText }),
    };

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      let response;
      try {
        // A fresh timeout per attempt; the stable idempotency key makes a retry
        // safe because Resend will not create a duplicate message.
        response = await fetchFn(RESEND_EMAILS_URL, {
          ...request,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch {
        logFailure("provider_request", { reason: "unreachable", attempt });
        if (attempt < MAX_ATTEMPTS) { await delay(retryDelayMs); continue; }
        return {
          ok: false,
          reason: "provider_unreachable",
          message: "Email provider could not be reached after a retry. No email was confirmed.",
        };
      }

      const status = Number.isInteger(response?.status) ? response.status : undefined;
      if (!response?.ok) {
        const provider = await readProviderError(response);
        logFailure("provider_response", { status, reason: "rejected", attempt, providerError: provider.name });
        if (isTransient(status) && attempt < MAX_ATTEMPTS) { await delay(retryDelayMs); continue; }
        const detail = provider.message ? ` Resend said: ${provider.message}.` : "";
        return {
          ok: false,
          reason: "provider_rejected",
          status,
          message: `Email provider rejected the message (HTTP ${status ?? "unknown"}). ${providerGuidance(status, from)}${detail}`,
        };
      }

      let payload;
      try { payload = await response.json(); } catch { payload = null; }
      const providerMessageId = typeof payload?.id === "string" ? payload.id.trim().slice(0, 200) : "";
      if (!providerMessageId) {
        logFailure("provider_response_body", { status, reason: "missing_message_id", attempt });
        return {
          ok: false,
          reason: "provider_unconfirmed",
          message: "Email provider did not confirm acceptance with a message id. Delivery is unconfirmed.",
        };
      }

      return { ok: true, providerMessageId, message: "Email accepted by the provider." };
    }

    // The loop always returns on its final attempt; this keeps the contract explicit.
    return { ok: false, reason: "provider_unreachable", message: "Email provider could not be reached. No email was confirmed." };
  };
}

export const sendAlertiEmail = createAlertiEmailSender();
