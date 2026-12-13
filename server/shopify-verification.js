import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import https from "node:https";

function ipv4Number(address) {
  return address.split(".").reduce((value, part) => ((value << 8) | Number(part)) >>> 0, 0);
}

function isPublicIpv4(address) {
  if (isIP(address) !== 4) return false;
  const value = ipv4Number(address);
  const blocked = [
    ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10],
    ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
    ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24],
    ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
    ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
  ];
  return !blocked.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (value & mask) === (ipv4Number(base) & mask);
  });
}

function requestShopifyProducts(hostname, address) {
  return new Promise(resolve => {
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const request = https.request({
      hostname,
      port: 443,
      method: "GET",
      path: "/products.json?limit=1",
      headers: {
        Accept: "application/json",
        "User-Agent": "Alerti-Storefront-Verification/1.0",
      },
      timeout: 7000,
      maxHeaderSize: 16 * 1024,
      // Pin the validated public IPv4 address to prevent a second DNS lookup
      // from resolving the hostname to a private address.
      lookup: (_host, options, callback) => {
        if (options?.all) callback(null, [{ address, family: 4 }]);
        else callback(null, address, 4);
      },
    }, response => {
      const contentType = String(response.headers["content-type"] || "").toLowerCase();
      if (response.statusCode !== 200 || !contentType.includes("application/json")) {
        response.resume();
        finish(false);
        return;
      }

      const chunks = [];
      let bytes = 0;
      response.on("data", chunk => {
        bytes += chunk.length;
        if (bytes > 256 * 1024) {
          request.destroy();
          finish(false);
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => {
        try {
          const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          finish(Boolean(payload && Array.isArray(payload.products)));
        } catch {
          finish(false);
        }
      });
      response.on("error", () => finish(false));
    });

    request.on("timeout", () => request.destroy(new Error("Storefront verification timed out.")));
    request.on("error", () => finish(false));
    request.end();
  });
}

/**
 * Confirms the public Shopify products JSON endpoint without following redirects.
 * Requests are pinned to a validated public IPv4 address to reduce SSRF risk.
 */
export async function verifyShopifyStore(domain) {
  try {
    const records = await dnsLookup(domain, { all: true, verbatim: true });
    const address = records.find(record => isPublicIpv4(record.address));
    if (!address) return { ok: false, reason: "no_public_ipv4" };
    const ok = await requestShopifyProducts(domain, address.address);
    return ok ? { ok: true } : { ok: false, reason: "shopify_endpoint_not_confirmed" };
  } catch {
    return { ok: false, reason: "verification_unavailable" };
  }
}
