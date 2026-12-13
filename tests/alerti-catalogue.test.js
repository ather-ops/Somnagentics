import test from "node:test";
import assert from "node:assert/strict";
import { fetchShopifyCatalogue, normalizeShopifyProduct } from "../server/alerti-catalogue.js";

test("normalizes a Shopify product into Alerti catalogue fields", () => {
  const product = normalizeShopifyProduct({
    id: 123,
    title: "Everyday Runner",
    handle: "everyday-runner",
    variants: [
      { price: "120.00", available: false },
      { price: "99.50", available: true },
    ],
    images: [{ src: "https://cdn.example.com/shoe.jpg" }],
  }, "https://shop.example.com");
  assert.deepEqual(product, {
    source_product_id: "123",
    title: "Everyday Runner",
    handle: "everyday-runner",
    product_url: "https://shop.example.com/products/everyday-runner",
    price: 99.5,
    currency: null,
    in_stock: true,
    image_url: "https://cdn.example.com/shoe.jpg",
  });
});

test("rejects malformed products without stable Shopify identifiers", () => {
  assert.equal(normalizeShopifyProduct({ title: "Missing ID", handle: "missing-id" }, "https://shop.example.com"), null);
  assert.equal(normalizeShopifyProduct({ id: 1, title: "", handle: "empty" }, "https://shop.example.com"), null);
});

test("fetches a bounded Shopify batch through the pinned request path", async () => {
  let requestedUrl = "";
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      requestedUrl = url.toString();
      return {
        statusCode: 200,
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({ products: [{ id: 7, title: "Bag", handle: "bag", variants: [{ price: "40.00", available: true }] }] }),
      };
    },
  });
  assert.equal(requestedUrl, "https://shop.example.com/products.json?limit=50");
  assert.equal(result.ok, true);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].source_product_id, "7");
  assert.equal(result.requested_limit, 50);
});

test("retries oversized catalogue responses with smaller bounded batches", async () => {
  const requestedLimits = [];
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      const limit = Number(new URL(url).searchParams.get("limit"));
      requestedLimits.push(limit);
      if (limit > 10) throw new Error("response_too_large");
      return {
        statusCode: 200,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ products: [{ id: 9, title: "Shoe", handle: "shoe", variants: [] }] }),
      };
    },
  });
  assert.deepEqual(requestedLimits, [50, 25, 10]);
  assert.equal(result.ok, true);
  assert.equal(result.requested_limit, 10);
  assert.equal(result.products.length, 1);
});

test("returns a stable size error when every bounded batch is oversized", async () => {
  const requestedLimits = [];
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      requestedLimits.push(Number(new URL(url).searchParams.get("limit")));
      throw new Error("response_too_large");
    },
  });
  assert.deepEqual(requestedLimits, [50, 25, 10, 5]);
  assert.deepEqual(result, { ok: false, error: "catalogue_response_too_large" });
});

test("reports blocked public catalogues without attempting to bypass access controls", async () => {
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async () => ({
      statusCode: 403,
      headers: { "content-type": "text/html" },
      body: "Forbidden",
    }),
  });
  assert.deepEqual(result, { ok: false, error: "catalogue_access_denied" });
});
