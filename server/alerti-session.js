import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

const SESSION_COOKIE = "alerti_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

const cleanToken = (value) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{40,100}$/.test(value) ? value : null;

function readCookie(header, name) {
  for (const part of String(header || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      return cleanToken(part.slice(separator + 1).trim());
    }
  }
  return null;
}

function cookie(token, maxAge, secure) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "https:" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"
      ? parsed.host === req.headers.host
      : false;
  } catch {
    return false;
  }
}

function getPool() {
  globalThis.__alertiSessionPool ||= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  return globalThis.__alertiSessionPool;
}

function storageFailureCategory(error) {
  const categories = {
    "42P01": "missing_table", "42703": "schema_mismatch", "42P10": "schema_mismatch",
    "42501": "permission_denied", "28P01": "authentication_failed", "28000": "authentication_failed",
    "3D000": "database_not_found", ECONNREFUSED: "connection_refused",
    ENOTFOUND: "dns_failure", EAI_AGAIN: "dns_failure", ETIMEDOUT: "connection_timeout",
    ECONNRESET: "connection_reset", CERT_HAS_EXPIRED: "tls_failure",
    SELF_SIGNED_CERT_IN_CHAIN: "tls_failure", UNABLE_TO_VERIFY_LEAF_SIGNATURE: "tls_failure",
  };
  return categories[error?.code] || "other";
}

function getClientIp(req) {
  if (!process.env.VERCEL) return req.socket?.remoteAddress || null;
  const value = req.headers["x-vercel-forwarded-for"]
    || req.headers["x-forwarded-for"]
    || req.headers["x-real-ip"];
  return String(value || "").split(",")[0].trim() || null;
}

function send(res, status, body) {
  return res.status(status).json(body);
}

function hasRateLimitSecret() {
  return typeof process.env.RATE_LIMIT_SECRET === "string" &&
    process.env.RATE_LIMIT_SECRET.length >= 32;
}

/**
 * Creates or resumes an anonymous Alerti workspace.
 * The client never chooses a workspace ID. It is derived from the validated
 * HttpOnly session cookie on the server.
 */
export async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Vary", "Cookie, Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");

  const secure = process.env.NODE_ENV === "production";
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(res, 405, { error: "Method not allowed." });
  }
  if (!isSameOrigin(req)) return send(res, 403, { error: "Invalid request origin." });
  if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) {
    return send(res, 415, { error: "Expected JSON." });
  }
  if (Number(req.headers["content-length"] || 0) > 1024) {
    return send(res, 413, { error: "Request is too large." });
  }

  if (!process.env.DATABASE_URL) {
    console.error("Alerti session unavailable: stage=config category=missing_database_url");
    return send(res, 503, { error: "Alerti workspace is not configured yet." });
  }
  const existingToken = readCookie(req.headers.cookie, SESSION_COOKIE);
  // New workspace creation needs the rate-limit secret; fail fast without
  // opening a database connection. A returning session is validated against
  // the database first, so a missing secret cannot lock out existing users.
  if (!existingToken && !hasRateLimitSecret()) {
    console.error("Alerti session unavailable: stage=config category=missing_or_invalid_rate_limit_secret");
    return send(res, 503, { error: "Alerti workspace is not configured yet." });
  }
  const clientIp = getClientIp(req);
  if (!existingToken && !clientIp) {
    console.error("Alerti session unavailable: stage=client_identity category=missing_client_ip_header");
    return send(res, 503, { error: "Unable to create a workspace right now." });
  }
  let client;
  let stage = "connect";
  try {
    const pool = getPool();
    client = await pool.connect();
    if (existingToken) {
      stage = "resume_lookup";
      const tokenHash = createHash("sha256").update(existingToken).digest("hex");
      const found = await client.query(
        `SELECT s.workspace_id, s.expires_at
           FROM public.alerti_anonymous_sessions s
           JOIN public.alerti_anonymous_workspaces w ON w.id = s.workspace_id
          WHERE s.token_hash = $1
            AND s.revoked_at IS NULL
            AND s.expires_at > now()
            AND w.expires_at > now()
          LIMIT 1`,
        [tokenHash],
      );
      if (found.rowCount) {
        await client.query(
          "UPDATE public.alerti_anonymous_sessions SET last_seen_at = now() WHERE token_hash = $1",
          [tokenHash],
        );
        const expiresAt = new Date(found.rows[0].expires_at);
        const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
        res.setHeader("Set-Cookie", cookie(existingToken, maxAge, secure));
        return send(res, 200, {
          ok: true,
          workspace_id: found.rows[0].workspace_id,
          expires_at: expiresAt.toISOString(),
          resumed: true,
        });
      }
    }

    // Only new workspace creation needs the rate-limit secret. An existing
    // valid session can resume without it, so a missing secret cannot lock
    // out workspaces that were already created.
    const rateLimitSecret = process.env.RATE_LIMIT_SECRET;
    if (!hasRateLimitSecret()) {
      console.error("Alerti session unavailable: stage=config category=missing_or_invalid_rate_limit_secret");
      return send(res, 503, { error: "Alerti workspace is not configured yet." });
    }
    const clientHash = createHmac("sha256", rateLimitSecret).update(clientIp).digest("hex");

    stage = "rate_limit";
    await client.query("BEGIN");
    const rate = await client.query(
      `INSERT INTO public.alerti_session_rate_limits AS limits
        (client_hash, window_start, count)
       VALUES ($1, now(), 1)
       ON CONFLICT (client_hash) DO UPDATE SET
         window_start = CASE
           WHEN limits.window_start < now() - interval '1 hour' THEN now()
           ELSE limits.window_start
         END,
         count = CASE
           WHEN limits.window_start < now() - interval '1 hour' THEN 1
           ELSE limits.count + 1
         END
       RETURNING count`,
      [clientHash],
    );
    if (rate.rows[0].count > 30) {
      await client.query("COMMIT");
      return send(res, 429, { error: "Too many new workspaces from this network. Please try again later." });
    }

    stage = "create_workspace";
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const workspaceId = randomUUID();
    const sessionId = randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await client.query(
      "INSERT INTO public.alerti_anonymous_workspaces (id, expires_at) VALUES ($1, $2)",
      [workspaceId, expiresAt],
    );
    await client.query(
      `INSERT INTO public.alerti_anonymous_sessions
        (id, workspace_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [sessionId, workspaceId, tokenHash, expiresAt],
    );
    stage = "commit";
    await client.query("COMMIT");

    res.setHeader("Set-Cookie", cookie(token, SESSION_TTL_SECONDS, secure));
    return send(res, 201, {
      ok: true,
      workspace_id: workspaceId,
      expires_at: expiresAt.toISOString(),
      resumed: false,
    });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    console.error(`Alerti anonymous session failed: stage=${stage} category=${storageFailureCategory(error)} code=${error?.code || "unknown"}`);
    return send(res, 503, { error: "Alerti workspace is temporarily unavailable." });
  } finally {
    client?.release();
  }
}
