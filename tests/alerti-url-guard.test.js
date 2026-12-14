import test from "node:test";
import assert from "node:assert/strict";
import { cleanPublicStorefrontUrl } from "../server/alerti-url-guard.js";

test("cleans paths, query strings, fragments and casing before workflow dispatch", () => {
  assert.deepEqual(
    cleanPublicStorefrontUrl("  https://WWW.Example.com/products/item?utm_source=partner#details  "),
    { storeUrl: "https://example.com", domain: "example.com" },
  );
});

test("preserves regional and market-specific storefront subdomains", () => {
  assert.deepEqual(
    cleanPublicStorefrontUrl("https://row.gymshark.com/collections/new?ref=partner"),
    { storeUrl: "https://row.gymshark.com", domain: "row.gymshark.com" },
  );
});

test("adds HTTPS when a bare domain is supplied", () => {
  assert.deepEqual(
    cleanPublicStorefrontUrl("row.gymshark.com"),
    { storeUrl: "https://row.gymshark.com", domain: "row.gymshark.com" },
  );
});

test("rejects unsafe protocols, credentials, ports, IPs and local hosts", () => {
  for (const value of [
    "http://example.com",
    "javascript:alert(1)",
    "https://user:pass@example.com",
    "https://example.com:8443",
    "https://127.0.0.1",
    "https://localhost",
    "https://internal.local",
    "https://example.com./",
    "not a domain",
  ]) {
    assert.equal(cleanPublicStorefrontUrl(value), null, value);
  }
});

test("rejects empty and oversized input", () => {
  assert.equal(cleanPublicStorefrontUrl(" "), null);
  assert.equal(cleanPublicStorefrontUrl("x".repeat(2049)), null);
});
