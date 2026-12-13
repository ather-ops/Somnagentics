import { randomUUID } from "node:crypto";
import { requestPublicUrl } from "./alerti-store-verification.js";

const MAX_PRODUCTS = 250;
const CATALOGUE_LIMITS = [50, 25, 10, 5];

export function normalizeShopifyProduct(product, storeUrl) {
  if (!product || (typeof product.id !== "string" && typeof product.id !== "number")) return null;
  const title = typeof product.title === "string" ? product.title.trim().slice(0, 500) : "";
  const handle = typeof product.handle === "string" ? product.handle.trim().slice(0, 500) : "";
  if (!title || !handle) return null;

  const variants = Array.isArray(product.variants) ? product.variants : [];
  const prices = variants
    .map(variant => Number(variant?.price))
    .filter(price => Number.isFinite(price) && price >= 0);
  const price = prices.length ? Math.min(...prices) : null;
  const availability = variants
    .map(variant => variant?.available)
    .filter(value => typeof value === "boolean");
  const inStock = availability.length ? availability.some(Boolean) : null;
  const imageUrl = typeof product.image?.src === "string"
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

export async function fetchShopifyCatalogue(storeUrl, options = {}) {
  const origin = new URL(storeUrl).origin;
  let lastOversizeError = false;

  // Large Shopify catalogues can exceed the bounded 1 MB response limit even
  // when requesting the API's maximum page size. Retry with progressively
  // smaller public batches; never raise the global response-size ceiling.
  for (const limit of CATALOGUE_LIMITS) {
    let response;
    try {
      response = await requestPublicUrl(
        new URL(`/products.json?limit=${limit}`, origin),
        "application/json",
        options,
      );
    } catch (error) {
      if (error?.message === "response_too_large") {
        lastOversizeError = true;
        continue;
      }
      const code = error?.message === "request_timeout" ? "catalogue_timeout"
        : error?.message === "unsafe_address" || error?.message === "unsafe_redirect" ? "catalogue_unsafe_destination"
        : "catalogue_request_failed";
      return { ok: false, error: code };
    }

    if (response.statusCode !== 200) {
      return { ok: false, error: response.statusCode === 403 ? "catalogue_access_denied"
        : response.statusCode === 404 ? "catalogue_not_available"
        : `catalogue_http_${response.statusCode}` };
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

    const products = payload.products.slice(0, MAX_PRODUCTS)
      .map(product => normalizeShopifyProduct(product, origin))
      .filter(Boolean);
    return {
      ok: true,
      products,
      truncated: payload.products.length > limit || limit < MAX_PRODUCTS,
      requested_limit: limit,
    };
  }

  return { ok: false, error: lastOversizeError ? "catalogue_response_too_large" : "catalogue_request_failed" };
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
