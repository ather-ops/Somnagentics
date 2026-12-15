import test from "node:test";
import assert from "node:assert/strict";
import { createAlertiEmailSender, isValidReportEmail } from "../server/alerti-email.js";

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
