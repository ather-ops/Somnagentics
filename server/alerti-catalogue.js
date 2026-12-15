import { randomUUID } from "node:crypto";
import { requestPublicUrl } from "./alerti-store-verification.js";
import { cleanPublicStorefrontUrl } from "./alerti-url-guard.js";

// The public storefront endpoint may ignore `fields` and include full variant/image
// payloads. Start small and fall back to one product so a large catalogue cannot
// make every discovery attempt fail at the 1 MB response guard.
const LIST_LIMITS = [10, 5, 1];
const MAX_PRODUCTS_PER_SCAN = 20;
const DETAIL_CONCURRENCY = 4;

export function normalizeShopifyProduct(product, storeUrl, { priceInCents = false } = {}) {
  if (!product || (typeof product.id !== "string" && typeof product.id !== "number")) return null;
  const title = typeof product.title === "string" ? product.title.trim().slice(0, 500) : "";
  const handle = typeof product.handle === "string" ? product.handle.trim().slice(0, 500) : "";
  if (!title || !handle) return null;

  const variants = Array.isArray(product.variants) ? product.variants : [];
  const prices = variants
    .map(variant => Number(variant?.price))
    .filter(price => Number.isFinite(price) && price >= 0)
    .map(price => priceInCents ? price / 100 : price);
  const price = prices.length ? Math.min(...prices) : null;
  const availability = variants
    .map(variant => variant?.available)
    .filter(value => typeof value === "boolean");
  const inStock = availability.length ? availability.some(Boolean) : null;
  const imageUrl = typeof product.image === "string"
    ? product.image
    : typeof product.image?.src === "string"
      ? product.image.src
      : typeof product.images?.[0]?.src === "string" ? product.images[0].src : null;

  return {
    source_product_id: String(product.id),
    title,
    handle,
    product_url: new URL(`/products/${encodeURIComponent(handle)}`, storeUrl).toString(),
    price,
    currency: null,
    in_stock: inStock,
    image_url: imageUrl && /^https:\/\//i.test(imageUrl) ? imageUrl.slice(0, 2048) : null,
  };
}

async function fetchProductList(origin, options) {
  let lastOversizeError = false;
  for (const limit of LIST_LIMITS) {
    let response;
    try {
      const url = new URL("/products.json", origin);
      url.searchParams.set("limit", String(limit));
      // Only request identifiers and display labels here. Variant and image
      // payloads are fetched separately, one product at a time.
      url.searchParams.set("fields", "id,title,handle");
      response = await requestPublicUrl(url, "application/json", options);
    } catch (error) {
      if (error?.message === "response_too_large") {
        lastOversizeError = true;
        continue;
      }
      const code = error?.message === "request_timeout" ? "catalogue_timeout"
        : error?.message === "unsafe_address" || error?.message === "unsafe_redirect" ? "catalogue_unsafe_destination"
        : error?.message === "unsupported_content_encoding" ? "catalogue_unsupported_content_encoding"
        : "catalogue_request_failed";
      return { ok: false, error: code };
    }

    if (response.statusCode !== 200) {
      return { ok: false, error: response.statusCode === 403 ? "catalogue_access_denied"
        : response.statusCode === 404 ? "catalogue_not_available"
        : `catalogue_http_${response.statusCode}` };
    }
    // requestPublicUrl resolves with a bounded prefix (truncated: true) rather
    // than throwing when a 200 response exceeds the byte guard. Treat that as
    // an oversized listing so smaller limits and the sitemap fallback can run.
    // Access-denied responses above are never retried through the sitemap.
    if (response.truncated) {
      lastOversizeError = true;
      continue;
    }
    if (!String(response.headers["content-type"] || "").toLowerCase().includes("json")) {
      return { ok: false, error: "catalogue_invalid_content_type" };
    }

    let payload;
    try { payload = JSON.parse(response.body); }
    catch { return { ok: false, error: "catalogue_invalid_json" }; }
    if (!payload || !Array.isArray(payload.products)) {
      return { ok: false, error: "catalogue_invalid_shape" };
    }
    return { ok: true, products: payload.products, requested_limit: limit };
  }
  return { ok: false, error: lastOversizeError ? "catalogue_response_too_large" : "catalogue_request_failed" };
}

async function fetchProductDetails(origin, product, options) {
  const fallback = normalizeShopifyProduct(product, origin);
  if (!fallback) return null;
  try {
    const url = new URL(`/products/${encodeURIComponent(fallback.handle)}.js`, origin);
    const response = await requestPublicUrl(url, "application/json", options);
    if (response.statusCode !== 200 ||
        !String(response.headers["content-type"] || "").toLowerCase().includes("json")) return fallback;
    const detail = JSON.parse(response.body);
    return normalizeShopifyProduct(detail, origin, { priceInCents: true }) || fallback;
  } catch {
    // A public product page can omit its Ajax JSON endpoint or exceed our
    // response budget. Keep the public list record, but don't bypass controls.
    return fallback;
  }
}

function sitemapLocations(xml) {
  if (typeof xml !== "string" || xml.length > 1024 * 1024) return [];
  return [...xml.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)]
    .map(match => match[1].trim().replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">"))
    .filter(Boolean);
}

function sameStoreHost(left, right) {
  const normalize = hostname => hostname.toLowerCase().replace(/^www\./, "");
  return normalize(left) === normalize(right);
}

function sameOriginSitemapUrl(value, origin) {
  try {
    const url = new URL(value, origin);
    const base = new URL(origin);
    if (!sameStoreHost(url.hostname, base.hostname) || url.protocol !== "https:" ||
        url.port || url.username || url.password) return null;
    if (!/^\/sitemap_products(?:_[0-9]+)?\.xml$/i.test(url.pathname)) return null;
    return url;
  } catch { return null; }
}

function productHandleFromSitemapUrl(value, origin) {
  try {
    const url = new URL(value, origin);
    const base = new URL(origin);
    if (!sameStoreHost(url.hostname, base.hostname) || url.protocol !== "https:" ||
        url.port || url.username || url.password) return null;
    const match = url.pathname.match(/^\/products\/([^/]+)\/?$/i);
    return match ? decodeURIComponent(match[1]).slice(0, 500) : null;
  } catch { return null; }
}

async function fetchSitemapProductHandles(origin, options) {
  let root;
  try {
    root = await requestPublicUrl(new URL("/sitemap.xml", origin), "application/xml,text/xml", options);
  } catch (error) {
    return { ok: false, error: error?.message === "response_too_large" ? "catalogue_sitemap_response_too_large" : "catalogue_sitemap_unavailable" };
  }
  if (root.statusCode !== 200) {
    return { ok: false, error: root.statusCode === 403 ? "catalogue_sitemap_access_denied" : `catalogue_sitemap_http_${root.statusCode}` };
  }
  const locations = sitemapLocations(root.body);
  const productSitemaps = [];
  if (/sitemapindex/i.test(root.body.slice(0, 4096))) {
    for (const location of locations) {
      const sitemapUrl = sameOriginSitemapUrl(location, origin);
      if (sitemapUrl) productSitemaps.push(sitemapUrl);
      if (productSitemaps.length >= 2) break;
    }
    if (!productSitemaps.length) return { ok: false, error: "catalogue_sitemap_has_no_product_maps" };
  } else {
    productSitemaps.push(new URL("/sitemap.xml", origin));
  }
  const handles = [];
  let sitemapFailure = null;
  for (const sitemapUrl of productSitemaps) {
    let response;
    try {
      response = sitemapUrl.href === new URL("/sitemap.xml", origin).href
        ? root
        : await requestPublicUrl(sitemapUrl, "application/xml,text/xml", options);
    } catch (error) {
      sitemapFailure ||= error?.message === "response_too_large"
        ? "catalogue_product_sitemap_response_too_large" : "catalogue_product_sitemap_unavailable";
      continue;
    }
    if (response.statusCode !== 200) {
      sitemapFailure ||= response.statusCode === 403
        ? "catalogue_product_sitemap_access_denied" : `catalogue_product_sitemap_http_${response.statusCode}`;
      continue;
    }
    for (const location of sitemapLocations(response.body)) {
      const handle = productHandleFromSitemapUrl(location, origin);
      if (handle && !handles.includes(handle)) handles.push(handle);
      if (handles.length >= MAX_PRODUCTS_PER_SCAN) break;
    }
    if (handles.length >= MAX_PRODUCTS_PER_SCAN) break;
  }
  return handles.length
    ? { ok: true, handles, error: null }
    : { ok: false, error: sitemapFailure || "catalogue_sitemap_no_products" };
}

async function fetchSitemapProductDetails(origin, handle, options) {
  try {
    const url = new URL(`/products/${encodeURIComponent(handle)}.js`, origin);
    const response = await requestPublicUrl(url, "application/json", options);
    if (response.statusCode !== 200 ||
        !String(response.headers["content-type"] || "").toLowerCase().includes("json")) return null;
    return normalizeShopifyProduct(JSON.parse(response.body), origin, { priceInCents: true });
  } catch { return null; }
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await mapper(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

export async function fetchShopifyCatalogue(storeUrl, options = {}) {
  const cleaned = cleanPublicStorefrontUrl(storeUrl);
  if (!cleaned) return { ok: false, error: "catalogue_unsafe_destination" };
  const origin = cleaned.storeUrl;
  const listing = await fetchProductList(origin, options);
  if (listing.ok) {
    const listed = listing.products.slice(0, MAX_PRODUCTS_PER_SCAN);
    const products = (await mapWithConcurrency(
      listed,
      DETAIL_CONCURRENCY,
      product => fetchProductDetails(origin, product, options),
    )).filter(Boolean);
    return {
      ok: true,
      products,
      truncated: listing.products.length > MAX_PRODUCTS_PER_SCAN || listing.requested_limit < 250,
      requested_limit: listing.requested_limit,
      detail_count: products.length,
      discovery_method: "products_json",
    };
  }

  // Only use the public sitemap as an alternate discovery source when the
  // catalogue JSON endpoint is oversized. A 403/access-denied response remains
  // an access denial; this fallback is not a way around storefront restrictions.
  if (listing.error !== "catalogue_response_too_large") return listing;
  const sitemap = await fetchSitemapProductHandles(origin, options);
  if (!sitemap.ok) return sitemap;
  const products = (await mapWithConcurrency(
    sitemap.handles,
    DETAIL_CONCURRENCY,
    handle => fetchSitemapProductDetails(origin, handle, options),
  )).filter(Boolean);
  if (!products.length) return { ok: false, error: "catalogue_product_details_unavailable" };
  return {
    ok: true,
    products,
    truncated: true,
    requested_limit: null,
    detail_count: products.length,
    discovery_method: "sitemap",
  };
}

export async function discoverAndSaveProducts(client, { workspaceId, competitor }) {
  const catalogue = await fetchShopifyCatalogue(competitor.store_url);
  if (!catalogue.ok) return { ok: false, error: catalogue.error };

  const sourceIds = catalogue.products.map(product => product.source_product_id);
  const existingResult = sourceIds.length
    ? await client.query(
      `SELECT source_product_id, title, price, currency, in_stock
         FROM public.alerti_catalog_products
        WHERE workspace_id = $1 AND competitor_id = $2 AND source_product_id = ANY($3::text[])`,
      [workspaceId, competitor.id, sourceIds],
    )
    : { rows: [] };
  const existing = new Map(existingResult.rows.map(row => [row.source_product_id, row]));

  let newCount = 0;
  let updatedCount = 0;
  let priceChanges = 0;
  let stockChanges = 0;

  await client.query("BEGIN");
  try {
    for (const product of catalogue.products) {
      const previous = existing.get(product.source_product_id);
      const productId = randomUUID();
      const saved = await client.query(
        `INSERT INTO public.alerti_catalog_products
           (id, workspace_id, competitor_id, source_product_id, title, handle,
            product_url, price, currency, in_stock, image_url, first_seen_at, last_seen_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now(), now())
         ON CONFLICT (competitor_id, source_product_id) DO UPDATE SET
           title = EXCLUDED.title,
           handle = EXCLUDED.handle,
           product_url = EXCLUDED.product_url,
           price = EXCLUDED.price,
           currency = EXCLUDED.currency,
           in_stock = EXCLUDED.in_stock,
           image_url = EXCLUDED.image_url,
           last_seen_at = now()
         RETURNING id`,
        [productId, workspaceId, competitor.id, product.source_product_id,
          product.title, product.handle, product.product_url, product.price,
          product.currency, product.in_stock, product.image_url],
      );

      if (!previous) newCount += 1;
      else {
        updatedCount += 1;
        if (previous.price !== null && product.price !== null &&
            Number(previous.price) !== product.price) priceChanges += 1;
        if (previous.in_stock !== null && product.in_stock !== null &&
            previous.in_stock !== product.in_stock) stockChanges += 1;
      }

      await client.query(
        `INSERT INTO public.alerti_catalog_product_history
           (workspace_id, competitor_id, product_id, title, price, currency, in_stock)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [workspaceId, competitor.id, saved.rows[0].id, product.title,
          product.price, product.currency, product.in_stock],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }

  return {
    ok: true,
    discovered_count: catalogue.products.length,
    new_count: newCount,
    updated_count: updatedCount,
    price_changes: priceChanges,
    stock_changes: stockChanges,
    truncated: catalogue.truncated,
    requested_limit: catalogue.requested_limit,
  };
}
