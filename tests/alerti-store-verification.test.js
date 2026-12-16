import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { classifyVerificationFailure, createPinnedLookup, decodePublicResponseBody, hasShopifyHtmlSignals, hasShopifyResponseSignals, isPublicAddress, publicRequestHeaders, resolvePublicHost, verifyShopifyStorefront } from "../server/alerti-store-verification.js";

test("classifies network errors into safe diagnostic categories", () => {
  const cases = [
    [{ code: "ENOTFOUND" }, "dns_lookup_failed"],
    [{ code: "EAI_AGAIN" }, "dns_lookup_failed"],
    [{ code: "ECONNRESET" }, "connection_reset"],
    [{ code: "ECONNREFUSED" }, "connection_refused"],
    [{ code: "ENETUNREACH" }, "network_unreachable"],
    [{ code: "ETIMEDOUT" }, "timeout"],
    [{ code: "EPROTO" }, "tls_handshake_failed"],
    [{ code: "ERR_TLS_CERT_ALTNAME_INVALID" }, "tls_handshake_failed"],
    [{ message: "response_too_large" }, "response_too_large"],
    [{ message: "unsafe_address" }, "unsafe_address"],
  ];
  for (const [error, expected] of cases) {
    assert.equal(classifyVerificationFailure(error), expected);
  }
});


test("pinned DNS lookup supports Node's all-records callback mode", () => {
  const lookup = createPinnedLookup("8.8.8.8");
  let allResult;
  lookup("shop.example", { all: true }, (error, records) => {
    assert.equal(error, null);
    allResult = records;
  });
  assert.deepEqual(allResult, [{ address: "8.8.8.8", family: 4 }]);

  let singleResult;
  lookup("shop.example", { all: false }, (error, address, family) => {
    assert.equal(error, null);
    singleResult = { address, family };
  });
  assert.deepEqual(singleResult, { address: "8.8.8.8", family: 4 });
});

test("accepts public IPv4 and globally routable IPv6 addresses", () => {
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
});

test("rejects private, loopback, link-local and reserved addresses", () => {
  for (const address of ["127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "224.0.0.1", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "2001:db8::1"]) {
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
  assert.equal(result.detection_method, "products_json");
});

test("does not classify non-Shopify JSON or generic HTML as Shopify", async () => {
  let requestCount = 0;
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => {
      requestCount += 1;
      return requestCount === 1
        ? { statusCode: 200, headers: { "content-type": "application/json" }, body: JSON.stringify({ items: [] }) }
        : { statusCode: 200, headers: { "content-type": "text/html" }, body: "<html><title>Generic shop</title></html>" };
    },
  });
  assert.equal(result.verified, false);
  assert.equal(result.platform, "unknown");
  assert.equal(result.error, "catalogue_http_200_homepage_http_200_non_shopify_html");
});

test("recognises multiple independent Shopify storefront HTML signals", () => {
  assert.equal(hasShopifyHtmlSignals('<script src="https://cdn.shopify.com/s/files/theme.js"></script><div class="shopify-section-header">'), true);
  assert.equal(hasShopifyHtmlSignals("<html><script src='/assets/store.js'></script></html>"), false);
});

test("classifies a Shopify storefront with blocked catalogue endpoint separately", async () => {
  let requestCount = 0;
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => {
      requestCount += 1;
      return requestCount === 1
        ? { statusCode: 403, headers: { "content-type": "text/html" }, body: "Forbidden" }
        : { statusCode: 200, headers: { "content-type": "text/html" }, body: '<script src="https://cdn.shopify.com/theme.js"></script><div class="shopify-section-header"></div>' };
    },
  });
  assert.equal(result.verified, false);
  assert.equal(result.platform, "shopify");
  assert.equal(result.error, "catalogue_blocked_catalogue_http_403");
  assert.equal(result.detection_method, "storefront_html");
});

test("reports catalogue and homepage failures separately without raw error text", async () => {
  let requestCount = 0;
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => {
      requestCount += 1;
      const error = new Error("private host detail should not escape");
      error.code = requestCount === 1 ? "ENOTFOUND" : "ECONNRESET";
      throw error;
    },
  });
  assert.equal(result.error, "catalogue_dns_lookup_failed_homepage_connection_reset");
  assert.equal(JSON.stringify(result).includes("private host detail"), false);
});

test("falls back to homepage detection when products endpoint is unreachable", async () => {
  let requestCount = 0;
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => {
      requestCount += 1;
      if (requestCount === 1) throw new Error("socket hang up");
      return { statusCode: 200, headers: { "content-type": "text/html" }, body: '<script src="https://cdn.shopify.com/theme.js"></script><div class="shopify-section-header"></div>' };
    },
  });
  assert.equal(result.platform, "shopify");
  assert.equal(result.error, "catalogue_blocked_catalogue_request_failed");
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
  assert.equal(result.error, "catalogue_unsafe_redirect_homepage_unsafe_redirect");
  assert.equal(requests, 2);
});


test("uses a bounded range read to detect Shopify when the homepage exceeds the normal response budget", async () => {
  let requestCount = 0;
  let homepageOptions;
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async (_url, _address, _accept, requestOptions = {}) => {
      requestCount += 1;
      if (requestCount === 1) throw new Error("response_too_large");
      homepageOptions = requestOptions;
      return {
        statusCode: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
        body: '<html><head><script src="https://cdn.shopify.com/theme.js"></script></head><body><div class="shopify-section-header"></div>',
        truncated: true,
      };
    },
  });
  assert.deepEqual(homepageOptions, { maxBytes: 512 * 1024, range: true });
  assert.equal(result.verified, false);
  assert.equal(result.platform, "shopify");
  assert.equal(result.error, "catalogue_blocked_catalogue_response_too_large");
  assert.equal(result.detection_method, "storefront_html");
});


test("recognises explicit Shopify response headers on regional storefronts", () => {
  assert.equal(hasShopifyResponseSignals({ "x-shopify-stage": "production" }), true);
  assert.equal(hasShopifyResponseSignals({ "X-Sorting-Hat-Shopid": "12345" }), true);
  assert.equal(hasShopifyResponseSignals({ "content-type": "text/html" }), false);
});

test("reports the catalogue and homepage response separately when Shopify is not detected", async () => {
  let requestCount = 0;
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => {
      requestCount += 1;
      return requestCount === 1
        ? { statusCode: 404, headers: { "content-type": "text/html" }, body: "Not found" }
        : { statusCode: 200, headers: { "content-type": "text/html" }, body: "<html><title>Regional storefront</title></html>" };
    },
  });
  assert.equal(result.verified, false);
  assert.equal(result.platform, "unknown");
  assert.equal(result.error, "catalogue_http_404_homepage_http_200_non_shopify_html");
});

test("recognises Shopify from response headers even without HTML markers", async () => {
  let requestCount = 0;
  const result = await verifyShopifyStorefront("https://shop.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => {
      requestCount += 1;
      return requestCount === 1
        ? { statusCode: 404, headers: { "content-type": "text/html" }, body: "Not found" }
        : { statusCode: 200, headers: { "content-type": "text/html", "x-shopify-stage": "production" }, body: "<html><title>Store</title></html>" };
    },
  });
  assert.equal(result.platform, "shopify");
  assert.equal(result.error, "catalogue_blocked_catalogue_http_404");
  assert.equal(result.detection_method, "storefront_html");
});


test("does not claim Shopify when the catalogue is forbidden and partial homepage has no Shopify signals", async () => {
  let requestCount = 0;
  const result = await verifyShopifyStorefront("https://regional.example", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }],
    requestPinned: async () => {
      requestCount += 1;
      return requestCount === 1
        ? { statusCode: 403, headers: { "content-type": "application/json" }, body: '{"error":"Forbidden"}' }
        : { statusCode: 206, headers: { "content-type": "text/html; charset=utf-8", "content-range": "bytes 0-524287/2000000" }, body: "<html><title>Regional store</title><body>Partial page</body></html>", truncated: true };
    },
  });
  assert.equal(result.verified, false);
  assert.equal(result.platform, "unknown");
  assert.equal(result.error, "catalogue_http_403_homepage_http_206_non_shopify_html");
});

test("storefront requests ask for an uncompressed body and a bounded HTML prefix", () => {
  const jsonHeaders = publicRequestHeaders("application/json", { maxBytes: 1024 });
  assert.equal(jsonHeaders["accept-encoding"], "identity");
  assert.equal(jsonHeaders.range, undefined);
  const htmlHeaders = publicRequestHeaders("text/html", { maxBytes: 512 * 1024, range: true });
  assert.equal(htmlHeaders["accept-encoding"], "identity");
  assert.equal(htmlHeaders.range, "bytes=0-524287");
});

test("compressed storefront responses are decoded before JSON parsing", () => {
  const payload = JSON.stringify({ products: [{ id: 1, title: "Example" }] });
  assert.equal(decodePublicResponseBody(zlib.gzipSync(Buffer.from(payload)), "gzip", 1024 * 1024), payload);
  assert.equal(decodePublicResponseBody(zlib.deflateSync(Buffer.from(payload)), "deflate", 1024 * 1024), payload);
  assert.equal(decodePublicResponseBody(zlib.brotliCompressSync(Buffer.from(payload)), "br", 1024 * 1024), payload);
  assert.equal(decodePublicResponseBody(Buffer.from(payload), "identity", 1024 * 1024), payload);
  assert.equal(decodePublicResponseBody(Buffer.from(payload), "unknown", 1024 * 1024), null);
  assert.equal(classifyVerificationFailure({ message: "unsupported_content_encoding" }), "unsupported_content_encoding");
});
