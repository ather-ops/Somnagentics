import dns from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import { cleanPublicStorefrontUrl } from "./alerti-url-guard.js";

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

export function createPinnedLookup(pinnedAddress) {
  const family = net.isIP(pinnedAddress);
  return (_hostname, lookupOptions, callback) => {
    // Node.js 18.18+/20+ may request all DNS records when autoSelectFamily
    // is enabled. A custom lookup must return an array in that mode.
    if (lookupOptions?.all) {
      callback(null, [{ address: pinnedAddress, family }]);
      return;
    }
    callback(null, pinnedAddress, family);
  };
}

export function publicRequestHeaders(accept, { maxBytes = 1024 * 1024, range = false } = {}) {
  const headers = {
    accept,
    "user-agent": "AlertiStoreVerifier/1.0 (+https://atherva-automations.vercel.app)",
    // Node's https module does not decompress responses for us. Request an
    // uncompressed body so JSON/HTML parsing sees the real storefront payload.
    "accept-encoding": "identity",
  };
  // Ask for only the document prefix when inspecting storefront HTML. Some
  // storefronts ignore Range, so the streaming byte cap remains authoritative.
  if (range) headers.range = `bytes=0-${maxBytes - 1}`;
  return headers;
}

// Some CDNs compress even when the client asked for identity. Decode the known
// encodings with a bounded output so a compressed body is never parsed as
// UTF-8 text (which made valid Shopify stores fail verification).
export function decodePublicResponseBody(buffer, encoding, maxBytes = 1024 * 1024) {
  const normalized = String(encoding || "identity").toLowerCase().trim();
  if (normalized === "identity") return buffer.toString("utf8");
  const decompress = {
    gzip: zlib.gunzipSync,
    deflate: zlib.inflateSync,
    br: zlib.brotliDecompressSync,
  }[normalized];
  if (!decompress) return null;
  try {
    return decompress(buffer, { maxOutputLength: maxBytes * 4 }).toString("utf8");
  } catch {
    return null;
  }
}

function requestPinned(url, pinnedAddress, accept = "application/json", requestOptions = {}) {
  return new Promise((resolve, reject) => {
    const maxBytes = Math.min(
      Number.isInteger(requestOptions.maxBytes) ? requestOptions.maxBytes : 1024 * 1024,
      1024 * 1024,
    );
    const headers = publicRequestHeaders(accept, { maxBytes, range: requestOptions.range });

    const request = https.request(url, {
      method: "GET",
      headers,
      servername: url.hostname,
      lookup: createPinnedLookup(pinnedAddress),
    }, response => {
      const chunks = [];
      let size = 0;
      let settled = false;
      const finish = truncated => {
        if (settled) return;
        settled = true;
        const body = decodePublicResponseBody(Buffer.concat(chunks), response.headers["content-encoding"], maxBytes);
        if (body === null) {
          // A truncated compressed stream cannot be decoded; treat it as an
          // oversized response so callers retry with a smaller bounded read.
          reject(new Error(truncated ? "response_too_large" : "unsupported_content_encoding"));
          return;
        }
        resolve({
          statusCode: response.statusCode || 0,
          headers: response.headers,
          body,
          truncated,
        });
      };
      response.on("data", chunk => {
        const remaining = maxBytes - size;
        if (chunk.length > remaining) {
          if (remaining > 0) chunks.push(chunk.subarray(0, remaining));
          size = maxBytes;
          finish(true);
          response.destroy();
          return;
        }
        chunks.push(chunk);
        size += chunk.length;
        if (size >= maxBytes) {
          finish(true);
          response.destroy();
        }
      });
      response.on("end", () => finish(false));
      response.on("error", error => {
        if (!settled) reject(error);
      });
    });
    request.setTimeout(10000, () => request.destroy(new Error("request_timeout")));
    request.on("error", reject);
    request.end();
  });
}

export async function requestPublicUrl(startUrl, accept, options = {}, requestOptions = {}) {
  let current = new URL(startUrl);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    if (current.protocol !== "https:" || current.port || current.username || current.password) {
      throw new Error("unsafe_redirect");
    }
    const address = await resolvePublicHost(current.hostname, options.lookup || dns.lookup);
    const response = await (options.requestPinned || requestPinned)(current, address, accept, requestOptions);
    if (![301, 302, 303, 307, 308].includes(response.statusCode)) return response;
    if (redirects === 3 || !response.headers.location) throw new Error("redirect_limit");
    current = new URL(response.headers.location, current);
  }
  throw new Error("redirect_limit");
}

export function hasShopifyResponseSignals(headers = {}) {
  const normalized = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), String(value || "").toLowerCase()]),
  );
  return [
    "x-shopify-stage",
    "x-shopify-shop-id",
    "x-shopid",
    "x-sorting-hat-shopid",
  ].some(name => Boolean(normalized[name]));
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

// Convert Node/network failures into safe, stable diagnostic codes. Never return
// raw error messages, hostnames, addresses, or stack traces to the browser.
export function classifyVerificationFailure(error) {
  const message = String(error?.message || "");
  const code = String(error?.code || error?.cause?.code || "");
  if (message === "request_timeout" || ["ETIMEDOUT", "ESOCKETTIMEDOUT", "ECONNABORTED"].includes(code)) return "timeout";
  if (message === "response_too_large") return "response_too_large";
  if (message === "unsupported_content_encoding") return "unsupported_content_encoding";
  if (message === "unsafe_address") return "unsafe_address";
  if (message === "unsafe_redirect") return "unsafe_redirect";
  if (message === "redirect_limit") return "redirect_limit";
  if (["ENOTFOUND", "EAI_AGAIN", "EAI_FAIL", "ENODATA"].includes(code)) return "dns_lookup_failed";
  if (["ECONNREFUSED"].includes(code)) return "connection_refused";
  if (["ECONNRESET", "EPIPE"].includes(code)) return "connection_reset";
  if (["ENETUNREACH", "EHOSTUNREACH"].includes(code)) return "network_unreachable";
  if (code.startsWith("ERR_TLS") || code.startsWith("ERR_SSL") ||
      code.startsWith("CERT_") || code.startsWith("UNABLE_TO_") ||
      ["EPROTO", "ERR_SSL_WRONG_VERSION_NUMBER"].includes(code)) return "tls_handshake_failed";
  if (["ECONN", "EHOST", "ENET", "EAI", "ERR_SOCKET"].some(prefix => code.startsWith(prefix))) return "socket_error";
  return "request_failed";
}

function withPhase(phase, diagnostic) {
  return `${phase}_${diagnostic}`;
}

function httpDiagnostic(response) {
  return `http_${response.statusCode || 0}`;
}

export async function verifyShopifyStorefront(storeUrl, options = {}) {
  const cleaned = cleanPublicStorefrontUrl(storeUrl);
  if (!cleaned) return { verified: false, platform: "unknown", error: "invalid_url" };
  const current = new URL(cleaned.storeUrl);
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
  } catch (catalogueError) {
    const catalogueFailure = classifyVerificationFailure(catalogueError);
    try {
      const homepage = await requestPublicUrl(current, "text/html,application/xhtml+xml", options, { maxBytes: 512 * 1024, range: true });
      if ([200, 206].includes(homepage.statusCode) &&
          String(homepage.headers["content-type"] || "").toLowerCase().includes("html") &&
          (hasShopifyHtmlSignals(homepage.body) || hasShopifyResponseSignals(homepage.headers))) {
        return {
          verified: false,
          platform: "shopify",
          error: "catalogue_blocked_" + withPhase("catalogue", catalogueFailure),
          detection_method: "storefront_html",
        };
      }
      return {
        verified: false,
        platform: "unknown",
        error: withPhase("catalogue", catalogueFailure) + "_homepage_" +
          ([200, 206].includes(homepage.statusCode) ? "not_shopify" : httpDiagnostic(homepage)),
      };
    } catch (homepageError) {
      return {
        verified: false,
        platform: "unknown",
        error: withPhase("catalogue", catalogueFailure) + "_homepage_" +
          classifyVerificationFailure(homepageError),
      };
    }
  }

  if (catalogueResponse.statusCode === 200 &&
      String(catalogueResponse.headers["content-type"] || "").toLowerCase().includes("json")) {
    try {
      const payload = JSON.parse(catalogueResponse.body);
      if (payload && Array.isArray(payload.products)) {
        return { verified: true, platform: "shopify", error: null, product_count_sample: payload.products.length, detection_method: "products_json" };
      }
    } catch {
      // Malformed JSON is not proof of another platform. Check public HTML signals.
    }
  }

  try {
    const homepage = await requestPublicUrl(current, "text/html,application/xhtml+xml", options, { maxBytes: 512 * 1024, range: true });
    if ([200, 206].includes(homepage.statusCode) &&
        String(homepage.headers["content-type"] || "").toLowerCase().includes("html") &&
        (hasShopifyHtmlSignals(homepage.body) || hasShopifyResponseSignals(homepage.headers))) {
      return {
        verified: false,
        platform: "shopify",
        error: "catalogue_blocked_" + (catalogueResponse.statusCode === 200
          ? "catalogue_invalid_json_or_content_type"
          : withPhase("catalogue", httpDiagnostic(catalogueResponse))),
        detection_method: "storefront_html",
      };
    }
    if ([200, 206].includes(homepage.statusCode) &&
        !hasShopifyHtmlSignals(homepage.body) &&
        !hasShopifyResponseSignals(homepage.headers)) {
      // Keep the catalogue HTTP status in the diagnostic even for a 200 whose
      // body was not an identifiable Shopify catalogue.
      const catalogueDiagnostic = withPhase("catalogue", httpDiagnostic(catalogueResponse));
      const homepageType = String(homepage.headers["content-type"] || "").toLowerCase().includes("html")
        ? "html" : "non_html";
      return {
        verified: false,
        platform: "unknown",
        error: `${catalogueDiagnostic}_homepage_http_${homepage.statusCode}_non_shopify_${homepageType}`,
      };
    }
    return {
      verified: false,
      platform: "unknown",
      error: withPhase("catalogue", catalogueResponse.statusCode === 200
        ? "invalid_response" : httpDiagnostic(catalogueResponse)) +
        "_homepage_" + httpDiagnostic(homepage),
    };
  } catch (homepageError) {
    return {
      verified: false,
      platform: "unknown",
      error: withPhase("homepage", classifyVerificationFailure(homepageError)),
    };
  }
}
