import test from "node:test";
import assert from "node:assert/strict";
import { fetchShopifyCatalogue, normalizeShopifyProduct } from "../server/alerti-catalogue.js";

const json = body => ({
  statusCode: 200,
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify(body),
});

test("normalizes Shopify product JSON and Ajax API prices correctly", () => {
  const base = { id: 123, title: "Everyday Runner", handle: "everyday-runner" };
  assert.equal(normalizeShopifyProduct({
    ...base, variants: [{ price: "99.50", available: true }],
    images: [{ src: "https://cdn.example.com/shoe.jpg" }],
  }, "https://shop.example.com").price, 99.5);
  assert.equal(normalizeShopifyProduct({
    ...base, variants: [{ price: 9950, available: true }],
    image: "https://cdn.example.com/shoe.jpg",
  }, "https://shop.example.com", { priceInCents: true }).price, 99.5);
});

test("rejects malformed products without stable identifiers", () => {
  assert.equal(normalizeShopifyProduct({ title: "Missing ID", handle: "missing-id" }, "https://shop.example.com"), null);
  assert.equal(normalizeShopifyProduct({ id: 1, title: "", handle: "empty" }, "https://shop.example.com"), null);
});

test("requests a lean product list and fetches product details individually", async () => {
  const requested = [];
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      requested.push(url.toString());
      if (url.pathname === "/products.json") {
        assert.equal(url.searchParams.get("fields"), "id,title,handle");
        return json({ products: [{ id: 7, title: "Bag", handle: "bag" }] });
      }
      assert.equal(url.pathname, "/products/bag.js");
      return json({ id: 7, title: "Bag", handle: "bag", variants: [{ price: 4000, available: true }] });
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].price, 40);
  assert.equal(result.products[0].in_stock, true);
  assert.equal(requested.length, 2);
});

test("retries an oversized lean product list with smaller limits", async () => {
  const limits = [];
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      if (url.pathname === "/products.json") {
        const limit = Number(url.searchParams.get("limit"));
        limits.push(limit);
        if (limit > 1) throw new Error("response_too_large");
        return json({ products: [{ id: 9, title: "Shoe", handle: "shoe" }] });
      }
      return json({ id: 9, title: "Shoe", handle: "shoe", variants: [{ price: 9900, available: true }] });
    },
  });
  assert.deepEqual(limits, [10, 5, 1]);
  assert.equal(result.ok, true);
  assert.equal(result.requested_limit, 1);
  assert.equal(result.products[0].price, 99);
});

test("preserves a product listing when its detail endpoint is unavailable", async () => {
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      if (url.pathname === "/products.json") return json({ products: [{ id: 11, title: "Cap", handle: "cap" }] });
      return { statusCode: 403, headers: { "content-type": "text/html" }, body: "Forbidden" };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].title, "Cap");
  assert.equal(result.products[0].price, null);
});

test("does not bypass a blocked public product catalogue", async () => {
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async () => ({ statusCode: 403, headers: { "content-type": "text/html" }, body: "Forbidden" }),
  });
  assert.deepEqual(result, { ok: false, error: "catalogue_access_denied" });
});

test("falls back to public Shopify product sitemaps when products.json is oversized", async () => {
  const requested = [];
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      requested.push(url.pathname);
      if (url.pathname === "/products.json") throw new Error("response_too_large");
      if (url.pathname === "/sitemap.xml") {
        return {
          statusCode: 200,
          headers: { "content-type": "application/xml" },
          body: '<?xml version="1.0"?><sitemapindex><sitemap><loc>https://shop.example.com/sitemap_products_1.xml</loc></sitemap></sitemapindex>',
        };
      }
      if (url.pathname === "/sitemap_products_1.xml") {
        return {
          statusCode: 200,
          headers: { "content-type": "application/xml" },
          body: '<urlset><url><loc>https://shop.example.com/products/field-bag</loc></url></urlset>',
        };
      }
      if (url.pathname === "/products/field-bag.js") {
        return json({ id: 44, title: "Field Bag", handle: "field-bag", variants: [{ price: 12900, available: true }] });
      }
      throw new Error("unexpected_request");
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.discovery_method, "sitemap");
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].title, "Field Bag");
  assert.equal(result.products[0].price, 129);
  assert.ok(requested.includes("/sitemap.xml"));
  assert.ok(requested.includes("/sitemap_products_1.xml"));
});


test("accepts www and non-www canonical URLs in a same-store product sitemap", async () => {
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      if (url.pathname === "/products.json") throw new Error("response_too_large");
      if (url.pathname === "/sitemap.xml") return {
        statusCode: 200, headers: { "content-type": "application/xml" },
        body: '<sitemapindex><sitemap><loc>https://www.shop.example.com/sitemap_products_1.xml</loc></sitemap></sitemapindex>',
      };
      if (url.pathname === "/sitemap_products_1.xml") return {
        statusCode: 200, headers: { "content-type": "application/xml" },
        body: '<urlset><url><loc>https://www.shop.example.com/products/cap</loc></url></urlset>',
      };
      if (url.pathname === "/products/cap.js") return json({
        id: 51, title: "Cap", handle: "cap", variants: [{ price: 2500, available: true }],
      });
      throw new Error("unexpected_request");
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.discovery_method, "sitemap");
  assert.equal(result.products[0].handle, "cap");
});

test("preserves the sitemap failure instead of masking it as an oversized catalogue", async () => {
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      if (url.pathname === "/products.json") throw new Error("response_too_large");
      if (url.pathname === "/sitemap.xml") return {
        statusCode: 503, headers: { "content-type": "text/html" }, body: "Unavailable",
      };
      throw new Error("unexpected_request");
    },
  });
  assert.deepEqual(result, { ok: false, error: "catalogue_sitemap_http_503" });
});

test("does not use sitemap fallback when Shopify explicitly denies catalogue access", async () => {
  const requested = [];
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      requested.push(url.pathname);
      if (url.pathname === "/products.json") {
        return { statusCode: 403, headers: { "content-type": "text/html" }, body: "Forbidden" };
      }
      throw new Error("unexpected_request");
    },
  });
  assert.deepEqual(result, { ok: false, error: "catalogue_access_denied" });
  assert.deepEqual(requested, ["/products.json"]);
});

test("a truncated bounded listing retries smaller limits before using the sitemap fallback", async () => {
  const limits = [];
  const requested = [];
  const result = await fetchShopifyCatalogue("https://shop.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    requestPinned: async url => {
      requested.push(url.pathname);
      if (url.pathname === "/products.json") {
        limits.push(Number(url.searchParams.get("limit")));
        return { statusCode: 200, headers: { "content-type": "application/json" }, body: '{"products":[{', truncated: true };
      }
      if (url.pathname === "/sitemap.xml") {
        return {
          statusCode: 200,
          headers: { "content-type": "application/xml" },
          body: '<sitemapindex><sitemap><loc>https://shop.example.com/sitemap_products_1.xml</loc></sitemap></sitemapindex>',
        };
      }
      if (url.pathname === "/sitemap_products_1.xml") {
        return {
          statusCode: 200,
          headers: { "content-type": "application/xml" },
          body: '<urlset><url><loc>https://shop.example.com/products/cap</loc></url></urlset>',
        };
      }
      if (url.pathname === "/products/cap.js") {
        return json({ id: 60, title: "Cap", handle: "cap", variants: [{ price: 1200, available: true }] });
      }
      throw new Error("unexpected_request");
    },
  });
  assert.deepEqual(limits, [10, 5, 1]);
  assert.equal(result.ok, true);
  assert.equal(result.discovery_method, "sitemap");
  assert.equal(result.products[0].price, 12);
  assert.ok(requested.includes("/sitemap.xml"));
});
