import test from "node:test";
import assert from "node:assert/strict";
import { isPublicAddress, resolvePublicHost, verifyShopifyStorefront } from "../server/alerti-store-verification.js";

test("accepts public IPv4 and globally routable IPv6 addresses", () => {
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
});

test("rejects private, loopback, link-local and reserved addresses", () => {
  for (const address of ["127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "224.0.0.1", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1"]) {
    assert.equal(isPublicAddress(address), false, address);
  }
});

test("rejects a hostname if any DNS answer is non-public", async () => {
  await assert.rejects(
    resolvePublicHost("mixed.example", async () => [
      { address: "8.8.8.8", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]),
    /unsafe_address/,
  );
});

test("verifies a valid Shopify products JSON response", async () => {
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => ({
      statusCode: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ products: [{ id: 1, title: "Example" }] }),
    }),
  });
  assert.equal(result.verified, true);
  assert.equal(result.platform, "shopify");
});

test("does not classify non-Shopify JSON as Shopify", async () => {
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => ({
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: [] }),
    }),
  });
  assert.equal(result.verified, false);
  assert.equal(result.platform, "unknown");
});

test("rejects unsafe redirect targets before making another request", async () => {
  let requests = 0;
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => {
      requests += 1;
      return { statusCode: 302, headers: { location: "http://127.0.0.1/admin" }, body: "" };
    },
  });
  assert.equal(result.verified, false);
  assert.equal(requests, 1);
});
