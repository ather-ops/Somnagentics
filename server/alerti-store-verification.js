import dns from "node:dns/promises";
import https from "node:https";
import net from "node:net";

function isPublicIpv4(address) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 0 || b === 168)) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

export function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) return isPublicIpv4(address);
  if (family !== 6) return false;
  const normalized = address.toLowerCase();
  if (normalized.startsWith("::ffff:")) return false;
  const first = Number.parseInt(normalized.split(":")[0] || "0", 16);
  // Global unicast only; documentation prefix 2001:db8::/32 is not public.
  return first >= 0x2000 && first <= 0x3fff && !normalized.startsWith("2001:db8:");
}

export async function resolvePublicHost(hostname, lookup = dns.lookup) {
  if (net.isIP(hostname)) {
    if (!isPublicAddress(hostname)) throw new Error("unsafe_address");
    return hostname;
  }
  const records = await lookup(hostname, { all: true, verbatim: true });
  if (!records.length || records.some(record => !isPublicAddress(record.address))) {
    throw new Error("unsafe_address");
  }
  return records[0].address;
}

function requestPinned(url, pinnedAddress, accept = "application/json") {
  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: "GET",
      headers: {
        accept,
        "user-agent": "AlertiStoreVerifier/1.0 (+https://atherva-automations.vercel.app)",
      },
      servername: url.hostname,
      lookup: (_hostname, _options, callback) => callback(null, pinnedAddress, net.isIP(pinnedAddress)),
    }, response => {
      const chunks = [];
      let size = 0;
      response.on("data", chunk => {
        size += chunk.length;
        if (size > 1024 * 1024) request.destroy(new Error("response_too_large"));
        else chunks.push(chunk);
      });
      response.on("end", () => resolve({
        statusCode: response.statusCode || 0,
        headers: response.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      }));
    });
    request.setTimeout(10000, () => request.destroy(new Error("request_timeout")));
    request.on("error", reject);
    request.end();
  });
}

async function requestPublicUrl(startUrl, accept, options) {
  let current = new URL(startUrl);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    if (current.protocol !== "https:" || current.port || current.username || current.password) {
      throw new Error("unsafe_redirect");
    }
    const address = await resolvePublicHost(current.hostname, options.lookup || dns.lookup);
    const response = await (options.requestPinned || requestPinned)(current, address, accept);
    if (![301, 302, 303, 307, 308].includes(response.statusCode)) return response;
    if (redirects === 3 || !response.headers.location) throw new Error("redirect_limit");
    current = new URL(response.headers.location, current);
  }
  throw new Error("redirect_limit");
}

export function hasShopifyHtmlSignals(html) {
  if (typeof html !== "string" || html.length > 1024 * 1024) return false;
  const source = html.toLowerCase();
  const strongMarker = /<meta[^>]+name=["']generator["'][^>]+content=["'][^"']*shopify/i.test(html) ||
    /content=["'][^"']*shopify[^"']*["'][^>]+name=["']generator["']/i.test(html);
  if (strongMarker) return true;
  const signals = [
    /cdn\.shopify\.com/,
    /shopifycloud\.com/,
    /shopify-payment-button/,
    /shopify-section-/,
    /shopify\.theme/,
    /shopifyanalytics/,
    /"@type"\s*:\s*"product"/,
  ];
  return signals.filter(pattern => pattern.test(source)).length >= 2;
}

function failure(error) {
  if (error?.message === "request_timeout") return "timeout";
  if (error?.message === "unsafe_address") return "unsafe_or_unresolvable_host";
  if (error?.message === "unsafe_redirect") return "unsafe_redirect";
  if (error?.message === "redirect_limit") return "redirect_limit";
  return "unreachable";
}

export async function verifyShopifyStorefront(storeUrl, options = {}) {
  let current;
  try { current = new URL(storeUrl); }
  catch { return { verified: false, platform: "unknown", error: "invalid_url" }; }
  if (current.protocol !== "https:" || current.username || current.password ||
      current.port || current.hostname.length > 253) {
    return { verified: false, platform: "unknown", error: "invalid_url" };
  }

  let catalogueResponse;
  try {
    catalogueResponse = await requestPublicUrl(
      new URL("/products.json?limit=1", current.origin),
      "application/json",
      options,
    );
  } catch (error) {
    const reason = failure(error);
    // A blocked legacy catalogue endpoint does not prove the storefront is not Shopify.
    try {
      const homepage = await requestPublicUrl(current, "text/html,application/xhtml+xml", options);
      if (homepage.statusCode === 200 &&
          String(homepage.headers["content-type"] || "").toLowerCase().includes("html") &&
          hasShopifyHtmlSignals(homepage.body)) {
        return { verified: false, platform: "shopify", error: "catalogue_blocked", detection_method: "storefront_html" };
      }
    } catch {
      // Preserve the original catalogue request failure for useful diagnostics.
    }
    return { verified: false, platform: "unknown", error: reason };
  }

  if (catalogueResponse.statusCode === 200 &&
      String(catalogueResponse.headers["content-type"] || "").toLowerCase().includes("json")) {
    try {
      const payload = JSON.parse(catalogueResponse.body);
      if (payload && Array.isArray(payload.products)) {
        return { verified: true, platform: "shopify", error: null, product_count_sample: payload.products.length, detection_method: "products_json" };
      }
    } catch {
      // Continue to storefront HTML detection; malformed JSON is not proof of another platform.
    }
  }

  try {
    const homepage = await requestPublicUrl(current, "text/html,application/xhtml+xml", options);
    if (homepage.statusCode === 200 &&
        String(homepage.headers["content-type"] || "").toLowerCase().includes("html") &&
        hasShopifyHtmlSignals(homepage.body)) {
      return { verified: false, platform: "shopify", error: "catalogue_blocked", detection_method: "storefront_html" };
    }
    if (homepage.statusCode === 200 && !hasShopifyHtmlSignals(homepage.body)) {
      return { verified: false, platform: "unknown", error: "not_shopify_catalogue" };
    }
  } catch {
    // Return the catalogue endpoint's more specific failure below.
  }

  if (catalogueResponse.statusCode === 403 || catalogueResponse.statusCode === 401 ||
      catalogueResponse.statusCode === 429) {
    return { verified: false, platform: "unknown", error: "catalogue_access_blocked" };
  }
  if (catalogueResponse.statusCode !== 200) {
    return { verified: false, platform: "unknown", error: "shopify_endpoint_unavailable" };
  }
  return { verified: false, platform: "unknown", error: "invalid_catalogue_response" };
}
