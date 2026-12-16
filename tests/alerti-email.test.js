import test from "node:test";
import assert from "node:assert/strict";
import { alertiSenderWarning, createAlertiEmailSender, isValidReportEmail } from "../server/alerti-email.js";

const config = { apiKey: "test-resend-key", from: "  Alerti <reports@example.com>  " };
const message = {
  to: "  Customer@Example.com  ",
  subject: "Alerti: competitor store setup successful",
  text: "Verified: 1 of 1\n- shop.example.com: Shopify verified",
  idempotencyKey: "alerti-setup-workspace-store-2026-12-15",
};

function okResponse(payload = { id: "resend-message-123" }) {
  return { ok: true, status: 200, json: async () => payload };
}

// Captures console.error output so tests can assert that no secret, address,
// subject or body is written to logs.
function captureLogs(fn) {
  const lines = [];
  const previous = console.error;
  console.error = (...args) => lines.push(args.join(" "));
  return Promise.resolve()
    .then(fn)
    .finally(() => { console.error = previous; })
    .then(() => lines);
}

test("validates recipient addresses without normalizing them implicitly", () => {
  assert.equal(isValidReportEmail("customer@example.com"), true);
  assert.equal(isValidReportEmail(" Customer@Example.com "), false);
  assert.equal(isValidReportEmail("not-an-email"), false);
});

test("sends a confirmed message to the normalized recipient with an idempotency key", async () => {
  let request;
  const send = createAlertiEmailSender({
    getConfig: () => config,
    fetchFn: async (url, options) => {
      request = { url, options };
      return okResponse();
    },
  });
  const result = await send(message);
  assert.equal(result.ok, true);
  assert.equal(result.providerMessageId, "resend-message-123");
  assert.equal(request.url, "https://api.resend.com/emails");
  assert.equal(request.options.headers["Idempotency-Key"], message.idempotencyKey);
  assert.equal(request.options.headers.Authorization, "Bearer test-resend-key");
  assert.deepEqual(JSON.parse(request.options.body), {
    from: "Alerti <reports@example.com>",
    to: ["customer@example.com"],
    subject: message.subject,
    text: message.text,
  });
});

test("does not report success when the provider rejects the message", async () => {
  const lines = await captureLogs(async () => {
    let calls = 0;
    const send = createAlertiEmailSender({
      getConfig: () => config,
      fetchFn: async () => { calls += 1; return { ok: false, status: 422, json: async () => ({}) }; },
    });
    const result = await send(message);
    assert.equal(result.ok, false);
    assert.equal(result.reason, "provider_rejected");
    assert.equal(result.status, 422);
    assert.equal(calls, 1);
  });
  assert.ok(lines.some(line => line.includes("stage=provider_response")));
  assert.ok(lines.every(line => !line.includes("test-resend-key") && !line.includes("customer@example.com")));
});

test("a 2xx without a provider message id is not treated as delivered", async () => {
  for (const response of [okResponse({}), { ok: true, status: 200, json: async () => { throw new Error("invalid json"); } }]) {
    const lines = await captureLogs(async () => {
      const send = createAlertiEmailSender({ getConfig: () => config, fetchFn: async () => response });
      const result = await send(message);
      assert.equal(result.ok, false);
      assert.equal(result.reason, "provider_unconfirmed");
      assert.match(result.message, /unconfirmed/i);
    });
    assert.ok(lines.some(line => line.includes("reason=missing_message_id")));
  }
});

test("provider network failures are visible and never reported as sent", async () => {
  const lines = await captureLogs(async () => {
    const send = createAlertiEmailSender({
      getConfig: () => config,
      fetchFn: async () => { throw new Error("socket failure with private details"); },
    });
    const result = await send(message);
    assert.equal(result.ok, false);
    assert.equal(result.reason, "provider_unreachable");
    assert.equal(result.providerMessageId, undefined);
  });
  assert.ok(lines.some(line => line.includes("stage=provider_request")));
  assert.ok(lines.every(line => !line.includes("socket failure")));
});

test("missing sender configuration and invalid recipients stop before any provider call", async () => {
  let calls = 0;
  const fetchFn = async () => { calls += 1; return okResponse(); };
  const unconfigured = createAlertiEmailSender({
    getConfig: () => ({ apiKey: "", from: "" }),
    fetchFn,
  });
  await captureLogs(async () => {
    const result = await unconfigured(message);
    assert.equal(result.ok, false);
    assert.equal(result.reason, "not_configured");
  });
  const configured = createAlertiEmailSender({ getConfig: () => config, fetchFn });
  await captureLogs(async () => {
    const result = await configured({ ...message, to: "" });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "invalid_recipient");
  });
  assert.equal(calls, 0);
});

test("a 403 rejection names the test-sender problem and never leaks the address", async () => {
  const lines = await captureLogs(async () => {
    let calls = 0;
    const send = createAlertiEmailSender({
      getConfig: () => ({ apiKey: "test-resend-key", from: "Alerti <onboarding@resend.dev>" }),
      fetchFn: async () => {
        calls += 1;
        return {
          ok: false, status: 403,
          text: async () => JSON.stringify({
            name: "validation_error",
            message: "You can only send testing emails to your own email address (pirather8@gmail.com).",
          }),
        };
      },
      retryDelayMs: 0,
    });
    const result = await send(message);
    assert.equal(result.ok, false);
    assert.equal(result.status, 403);
    assert.match(result.message, /HTTP 403/);
    assert.match(result.message, /verify a sending domain/i);
    assert.match(result.message, /Resend said/);
    assert.ok(!result.message.includes("pirather8@gmail.com"));
    assert.equal(calls, 1); // 403 is not a transient failure
  });
  assert.ok(lines.some(line => line.includes("stage=provider_response") && line.includes("provider_error=validation_error")));
  assert.ok(lines.every(line => !line.includes("pirather8@gmail.com") && !line.includes("test-resend-key")));
});

test("a 422 rejection gives payload guidance and redacts provider error details", async () => {
  const send = createAlertiEmailSender({
    getConfig: () => config,
    fetchFn: async () => ({
      ok: false, status: 422,
      text: async () => JSON.stringify({ name: "validation_error", message: "Invalid `from` field re_abcdefgh123456 for owner@example.org" }),
    }),
    retryDelayMs: 0,
  });
  const lines = await captureLogs(async () => {
    const result = await send(message);
    assert.equal(result.reason, "provider_rejected");
    assert.match(result.message, /HTTP 422/);
    assert.match(result.message, /rejected the message payload/i);
    assert.ok(!result.message.includes("owner@example.org"));
    assert.ok(!result.message.includes("re_abcdefgh123456"));
  });
  assert.ok(lines.every(line => !line.includes("owner@example.org") && !line.includes("re_abcdefgh123456")));
});

test("a transient provider error is retried once with the same idempotency key", async () => {
  let calls = 0;
  const keys = [];
  const send = createAlertiEmailSender({
    getConfig: () => config,
    fetchFn: async (url, options) => {
      calls += 1;
      keys.push(options.headers["Idempotency-Key"]);
      if (calls === 1) return { ok: false, status: 503, text: async () => JSON.stringify({ name: "application_error" }) };
      return okResponse();
    },
    retryDelayMs: 0,
  });
  const lines = await captureLogs(async () => {
    const result = await send(message);
    assert.equal(result.ok, true);
    assert.equal(result.providerMessageId, "resend-message-123");
  });
  assert.equal(calls, 2);
  assert.deepEqual(keys, [message.idempotencyKey, message.idempotencyKey]);
  assert.ok(lines.some(line => line.includes("status=503") && line.includes("attempt=1")));
});

test("a network failure is retried once and still never reported as sent", async () => {
  let calls = 0;
  const send = createAlertiEmailSender({
    getConfig: () => config,
    fetchFn: async () => { calls += 1; throw new Error("socket failure with private details"); },
    retryDelayMs: 0,
  });
  const lines = await captureLogs(async () => {
    const result = await send(message);
    assert.equal(result.ok, false);
    assert.equal(result.reason, "provider_unreachable");
    assert.equal(result.providerMessageId, undefined);
  });
  assert.equal(calls, 2);
  assert.ok(lines.some(line => line.includes("stage=provider_request") && line.includes("attempt=2")));
  assert.ok(lines.every(line => !line.includes("socket failure")));
});


test("the sender warning explains why other recipients never receive mail", () => {
  assert.match(
    alertiSenderWarning(() => ({ apiKey: "re_key", from: "Alerti <onboarding@resend.dev>" })),
    /test sender.*ONLY deliver/i
  );
  assert.match(
    alertiSenderWarning(() => ({ apiKey: "", from: "Alerti <alerts@example.com>" })),
    /not configured/i
  );
  assert.equal(
    alertiSenderWarning(() => ({ apiKey: "re_key", from: "Alerti <alerts@verified.example.com>" })),
    ""
  );
  const warning = alertiSenderWarning(() => ({ apiKey: "re_secret_key_123", from: "Alerti <alerts@verified.example.com>" }));
  assert.ok(!warning.includes("re_secret_key_123"));
});

test("Brevo sends to any recipient without a verified domain, with a UUID idempotency key", async () => {
  let request;
  const send = createAlertiEmailSender({
    getConfig: () => ({ provider: "brevo", brevoApiKey: "xkeysib-secretkey123", from: "Alerti <pirather8@gmail.com>" }),
    fetchFn: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 201, json: async () => ({ messageId: "brevo-message-77" }) };
    },
  });
  const result = await send(message);
  assert.equal(result.ok, true);
  assert.equal(result.providerMessageId, "brevo-message-77");
  assert.equal(request.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(request.options.headers["api-key"], "xkeysib-secretkey123");
  assert.equal(request.options.headers["Idempotency-Key"], undefined);
  const body = JSON.parse(request.options.body);
  assert.deepEqual(body.sender, { name: "Alerti", email: "pirather8@gmail.com" });
  assert.deepEqual(body.to, [{ email: "customer@example.com" }]);
  assert.equal(body.subject, message.subject);
  assert.equal(body.textContent, message.text);
  assert.match(body.headers.idempotencyKey, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("the same Brevo message always produces the same idempotency key", async () => {
  const keys = [];
  const send = createAlertiEmailSender({
    getConfig: () => ({ provider: "brevo", brevoApiKey: "xkeysib-secretkey123", from: "alerts@example.com" }),
    fetchFn: async (url, options) => {
      keys.push(JSON.parse(options.body).headers.idempotencyKey);
      return { ok: true, status: 201, json: async () => ({ messageId: "brevo-1" }) };
    },
  });
  await send(message);
  await send(message);
  assert.equal(keys[0], keys[1]);
  const changed = createAlertiEmailSender({
    getConfig: () => ({ provider: "brevo", brevoApiKey: "xkeysib-secretkey123", from: "alerts@example.com" }),
    fetchFn: async (url, options) => {
      keys.push(JSON.parse(options.body).headers.idempotencyKey);
      return { ok: true, status: 201, json: async () => ({ messageId: "brevo-2" }) };
    },
  });
  await changed({ ...message, idempotencyKey: "another-logical-email" });
  assert.notEqual(keys[0], keys[2]);
});

test("a Brevo duplicate response is treated as already sent, not a failure", async () => {
  let calls = 0;
  const send = createAlertiEmailSender({
    getConfig: () => ({ provider: "brevo", brevoApiKey: "xkeysib-secretkey123", from: "alerts@example.com" }),
    fetchFn: async () => {
      calls += 1;
      return { ok: false, status: 400, text: async () => JSON.stringify({ code: "duplicate_parameter", message: "Duplicate" }) };
    },
    retryDelayMs: 0,
  });
  const lines = await captureLogs(async () => {
    const result = await send(message);
    assert.equal(result.ok, true);
    assert.match(result.message, /already sent/i);
  });
  assert.equal(calls, 1);
  assert.ok(lines.every(line => !line.includes("xkeysib-secretkey123") && !line.includes("customer@example.com")));
});

test("Brevo auth errors give actionable, secret-free guidance", async () => {
  const send = createAlertiEmailSender({
    getConfig: () => ({ provider: "brevo", brevoApiKey: "xkeysib-secretkey123", from: "alerts@example.com" }),
    fetchFn: async () => ({ ok: false, status: 401, text: async () => JSON.stringify({ code: "unauthorized", message: "Key not found for owner@example.org" }) }),
    retryDelayMs: 0,
  });
  const lines = await captureLogs(async () => {
    const result = await send(message);
    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
    assert.match(result.message, /BREVO_API_KEY/);
    assert.ok(!result.message.includes("owner@example.org"));
    assert.ok(!result.message.includes("xkeysib-secretkey123"));
  });
  assert.ok(lines.every(line => !line.includes("xkeysib-secretkey123") && !line.includes("owner@example.org")));
});

test("a Brevo sender must be one valid address and no request is made without it", async () => {
  let calls = 0;
  const send = createAlertiEmailSender({
    getConfig: () => ({ provider: "brevo", brevoApiKey: "xkeysib-secretkey123", from: "not-an-address" }),
    fetchFn: async () => { calls += 1; return okResponse(); },
  });
  await captureLogs(async () => {
    const result = await send(message);
    assert.equal(result.ok, false);
    assert.equal(result.reason, "invalid_message");
  });
  assert.equal(calls, 0);
});

test("the no-domain option is explained in the workspace warning", () => {
  assert.equal(alertiSenderWarning(() => ({ provider: "brevo", brevoApiKey: "xkeysib-abc", from: "alerts@example.com" })), "");
  assert.match(alertiSenderWarning(() => ({ provider: "brevo", brevoApiKey: "", from: "alerts@example.com" })), /BREVO_API_KEY/);
  assert.match(alertiSenderWarning(() => ({ provider: "brevo", brevoApiKey: "xkeysib-abc", from: "pirather8@gmail.com" })), /spam/i);
  assert.match(alertiSenderWarning(() => ({ apiKey: "re_abc", from: "Alerti <onboarding@resend.dev>" })), /ALERTI_EMAIL_PROVIDER=brevo/);
});
