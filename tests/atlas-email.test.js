import test from "node:test";
import assert from "node:assert/strict";
import {
  atlasUnsubscribeHeaders,
  buildAtlasTestMessage,
  buildVerificationEmail,
  createAtlasEmailSender,
  escapeAtlasHtml,
  safeHttpsLink,
} from "../server/atlas-email.js";

test("HTML escaping and HTTPS link validation reject hostile values", () => {
  assert.equal(escapeAtlasHtml("<b>\"A\" & 'B'</b>"), "&lt;b&gt;&quot;A&quot; &amp; &#39;B&#39;&lt;/b&gt;");
  assert.equal(safeHttpsLink("https://atlas.example/unsubscribe?token=abc"), "https://atlas.example/unsubscribe?token=abc");
  assert.equal(safeHttpsLink("http://atlas.example/unsubscribe"), "");
  assert.equal(safeHttpsLink("https://user:pass@atlas.example"), "");
  assert.equal(safeHttpsLink("https://atlas.example:8443/unsubscribe"), "");
  assert.equal(safeHttpsLink("javascript:alert(1)"), "");
});

test("unsubscribe headers use only an HTTPS link and one-click POST semantics", () => {
  assert.deepEqual(atlasUnsubscribeHeaders("https://atlas.example/api/atlas/unsubscribe?token=abc"), {
    "List-Unsubscribe": "<https://atlas.example/api/atlas/unsubscribe?token=abc>",
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  });
  assert.deepEqual(atlasUnsubscribeHeaders("http://atlas.example/unsubscribe"), {});
});

test("verification and test messages are plain text and honest about what is running", () => {
  const link = "https://atlas.example/api/atlas/auth/verify?token=abc";
  const verification = buildVerificationEmail(link);
  assert.equal(verification.subject, "Verify your Atlas email");
  assert.match(verification.text, /single use and expires in 15 minutes/);
  const unsubscribe = "https://atlas.example/api/atlas/unsubscribe?token=abc";
  const testMessage = buildAtlasTestMessage(unsubscribe);
  assert.equal(testMessage.subject, "Atlas single-recipient test message");
  assert.match(testMessage.text, /one-recipient Atlas delivery test/);
  assert.match(testMessage.text, /No job search, matching, or six-hour digest schedule is running/);
  assert.match(testMessage.text, /Unsubscribe: https:\/\/atlas\.example/);
  assert.equal(buildAtlasTestMessage("http://atlas.example/unsubscribe"), null);
  assert.equal(buildVerificationEmail("http://atlas.example/verify"), null);
});

test("email sender requires configuration and a provider message id", async () => {
  const sender = createAtlasEmailSender({
    fetchFn: async () => ({ ok: true, async json() { return { id: "provider-message" }; } }),
    getConfig: () => ({ apiKey: "", from: "atlas@example.com" }),
  });
  const missingConfig = await sender({ to: "person@example.com", subject: "Test", text: "Body", idempotencyKey: "key" });
  assert.deepEqual(missingConfig, { ok: false, reason: "not_configured" });
  const configured = createAtlasEmailSender({
    fetchFn: async () => ({ ok: true, async json() { return { id: "provider-message" }; } }),
    getConfig: () => ({ apiKey: "test-key", from: "atlas@example.com" }),
  });
  const ok = await configured({ to: "person@example.com", subject: "Test", text: "Body", idempotencyKey: "key" });
  assert.deepEqual(ok, { ok: true, providerMessageId: "provider-message" });
  const unconfirmed = createAtlasEmailSender({
    fetchFn: async () => ({ ok: true, async json() { return {}; } }),
    getConfig: () => ({ apiKey: "test-key", from: "atlas@example.com" }),
  });
  assert.equal((await unconfirmed({ to: "person@example.com", subject: "Test", text: "Body", idempotencyKey: "key" })).reason, "provider_unconfirmed");
});

test("email sender forwards stable unsubscribe headers and rejects header injection", async () => {
  let request;
  const sender = createAtlasEmailSender({
    fetchFn: async (_url, init) => {
      request = init;
      return { ok: true, async json() { return { id: "provider-message" }; } };
    },
    getConfig: () => ({ apiKey: "test-key", from: "atlas@example.com" }),
  });
  const headers = atlasUnsubscribeHeaders("https://atlas.example/api/atlas/unsubscribe?token=abc");
  const ok = await sender({
    to: "person@example.com",
    subject: "Atlas single-recipient test message",
    text: "Body",
    idempotencyKey: "atlas-test-message-key",
    headers,
  });
  assert.equal(ok.ok, true);
  assert.equal(request.headers["Idempotency-Key"], "atlas-test-message-key");
  assert.equal(request.headers["List-Unsubscribe"], headers["List-Unsubscribe"]);
  assert.equal(request.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  const payload = JSON.parse(request.body);
  assert.deepEqual(payload.to, ["person@example.com"]);
  assert.equal(payload.from, "atlas@example.com");
  const rejected = await sender({
    to: "person@example.com",
    subject: "Test",
    text: "Body",
    idempotencyKey: "key",
    headers: { "X-Bad": "value\r\nInjected: yes" },
  });
  assert.deepEqual(rejected, { ok: false, reason: "invalid_headers" });
});
