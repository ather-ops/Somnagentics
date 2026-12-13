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
  // Only globally-routable unicast IPv6 (2000::/3) is accepted.
  const first = Number.parseInt(normalized.split(":")[0] || "0", 16);
  return first >= 0x2000 && first <= 0x3fff;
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

function requestPinned(url, pinnedAddress) {
  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: "GET",
      headers: {
        accept: "application/json",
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

export async function verifyShopifyStorefront(storeUrl, options = {}) {
  let current;
  try {
    current = new URL(storeUrl);
  } catch {
    return { verified: false, platform: "unknown", error: "invalid_url" };
  }
  if (current.protocol !== "https:" || current.username || current.password ||
      current.port || current.hostname.length > 253) {
    return { verified: false, platform: "unknown", error: "invalid_url" };
  }

  for (let redirects = 0; redirects <= 3; redirects += 1) {
    if (current.protocol !== "https:" || current.port || current.username || current.password) {
      return { verified: false, platform: "unknown", error: "unsafe_redirect" };
    }
    let address;
    try {
      address = await resolvePublicHost(current.hostname, options.lookup || dns.lookup);
    } catch {
      return { verified: false, platform: "unknown", error: "unsafe_or_unresolvable_host" };
    }

    let response;
    try {
      const endpoint = new URL("/products.json?limit=1", current.origin);
      response = await (options.requestPinned || requestPinned)(endpoint, address);
    } catch (error) {
      return { verified: false, platform: "unknown", error: error?.message === "request_timeout" ? "timeout" : "unreachable" };
    }

    if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
      if (redirects === 3 || !response.headers.location) {
        return { verified: false, platform: "unknown", error: "redirect_limit" };
      }
      try {
        current = new URL(response.headers.location, current);
      } catch {
        return { verified: false, platform: "unknown", error: "invalid_redirect" };
      }
      continue;
    }

    if (response.statusCode !== 200) {
      return { verified: false, platform: "unknown", error: "shopify_endpoint_unavailable" };
    }
    const contentType = String(response.headers["content-type"] || "").toLowerCase();
    if (!contentType.includes("json")) {
      return { verified: false, platform: "unknown", error: "unexpected_content_type" };
    }
    try {
      const payload = JSON.parse(response.body);
      if (!payload || !Array.isArray(payload.products)) {
        return { verified: false, platform: "unknown", error: "not_shopify_catalogue" };
      }
      return { verified: true, platform: "shopify", error: null, product_count_sample: payload.products.length };
    } catch {
      return { verified: false, platform: "unknown", error: "invalid_catalogue_response" };
    }
  }
  return { verified: false, platform: "unknown", error: "redirect_limit" };
}
