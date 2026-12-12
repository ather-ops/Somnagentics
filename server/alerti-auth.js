import { createHash } from "node:crypto";

const cleanToken = (value) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{40,100}$/.test(value) ? value : null;

function readSessionToken(header) {
  for (const part of String(header || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === "alerti_session") {
      return cleanToken(part.slice(separator + 1).trim());
    }
  }
  return null;
}

export async function getAlertiWorkspaceId(req, client) {
  const token = readSessionToken(req.headers?.cookie);
  if (!token) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const result = await client.query(
    `SELECT s.workspace_id
       FROM public.alerti_anonymous_sessions s
       JOIN public.alerti_anonymous_workspaces w ON w.id = s.workspace_id
      WHERE s.token_hash = $1
        AND s.revoked_at IS NULL
        AND s.expires_at > now()
        AND w.expires_at > now()
      LIMIT 1`,
    [tokenHash],
  );
  return result.rowCount ? result.rows[0].workspace_id : null;
}

export function isAlertiSameOrigin(req) {
  const origin = req.headers?.origin;

  // Browsers commonly omit Origin on same-origin GET requests. Only allow
  // that case when Fetch Metadata explicitly identifies the request as same-origin.
  if (!origin) {
    return req.method === "GET" &&
      req.headers?.["sec-fetch-site"] === "same-origin";
  }

  try {
    const parsed = new URL(origin);
    const host = req.headers?.host;
    return Boolean(host) && parsed.host === host &&
      (parsed.protocol === "https:" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}
