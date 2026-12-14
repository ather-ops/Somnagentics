import net from "node:net";

/**
 * Normalize a customer-supplied storefront URL before it enters Alerti's
 * verification or monitoring workflow. This is syntax/canonicalization only;
 * DNS safety is enforced again by requestPublicUrl at connection time.
 *
 * Regional hosts (for example row.gymshark.com) are intentionally preserved.
 */
export function cleanPublicStorefrontUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  const input = value.trim().replace(/^[<"'\u0060]+|[>"'\u0060]+$/g, "");
  if (!input || /[\\u0000-\\u0020\\u007f]/.test(input)) return null;

  let parsed;
  try {
    parsed = new URL(input.includes("://") ? input : `https://${input}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
      parsed.port || parsed.hostname.endsWith(".")) return null;

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname.length > 253 || net.isIP(hostname) !== 0 ||
      hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") || hostname.split(".").length < 2) return null;

  const labels = hostname.split(".");
  if (!labels.every(label =>
    label.length <= 63 &&
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
  )) return null;

  // Remove only the conventional www alias. Do not collapse regional or
  // market-specific subdomains because they may serve different storefronts.
  const domain = hostname.replace(/^www\./, "");
  return { storeUrl: `https://${domain}`, domain };
}
