const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export type AuthUser = { id: string; email?: string; user_metadata?: Record<string, unknown> };
export type AuthSession = { access_token: string; refresh_token: string; expires_at?: number; expires_in?: number; user: AuthUser };
const SESSION_KEY = "somnagentics.auth.session.v1";
const VERIFIER_KEY = "somnagentics.auth.pkce.v1";

function config() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error("Authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the deployment environment.");
  }
  return { url: SUPABASE_URL, key: SUPABASE_KEY };
}

function readSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) as AuthSession : null;
  } catch { return null; }
}

function saveSession(session: AuthSession | null) {
  try {
    if (session) {
      const expiresAt = session.expires_at ?? (session.expires_in ? Math.floor(Date.now() / 1000) + session.expires_in : undefined);
      localStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, expires_at: expiresAt }));
    } else localStorage.removeItem(SESSION_KEY);
  } catch { /* Browser storage may be unavailable. */ }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const { url, key } = config();
  const response = await fetch(`${url}/auth/v1${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload.msg || payload.message || payload.error_description || payload.error || "Authentication request failed.";
    throw new Error(message);
  }
  return payload as T;
}

export function getStoredSession() { return readSession(); }

export async function signIn(email: string, password: string) {
  const session = await request<AuthSession>("/token?grant_type=password", { method: "POST", body: JSON.stringify({ email, password }) });
  saveSession(session);
  return session;
}

export async function signUp(email: string, password: string, name: string) {
  const result = await request<AuthSession & { user: AuthUser }>("/signup", {
    method: "POST",
    body: JSON.stringify({ email, password, data: { full_name: name } }),
  });
  if (result.access_token) saveSession(result);
  return result;
}

function randomVerifier() {
  const bytes = crypto.getRandomValues(new Uint8Array(48));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function signInWithGoogle() {
  const { url } = config();
  const verifier = randomVerifier();
  const challenge = await sha256(verifier);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  const redirectTo = `${window.location.origin}/alerti/auth/callback`;
  const authUrl = new URL(`${url}/auth/v1/authorize`);
  authUrl.searchParams.set("provider", "google");
  authUrl.searchParams.set("redirect_to", redirectTo);
  authUrl.searchParams.set("code_challenge", challenge);
  authUrl.searchParams.set("code_challenge_method", "s256");
  window.location.assign(authUrl.toString());
}

export async function completeOAuth(code: string) {
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  if (!verifier) throw new Error("Your sign-in session expired. Please try Google sign-in again.");
  const session = await request<AuthSession>("/token?grant_type=pkce", {
    method: "POST",
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
  });
  sessionStorage.removeItem(VERIFIER_KEY);
  saveSession(session);
  return session;
}

export async function refreshSession() {
  const current = readSession();
  if (!current?.refresh_token) return null;
  const refreshed = await request<AuthSession>("/token?grant_type=refresh_token", {
    method: "POST",
    body: JSON.stringify({ refresh_token: current.refresh_token }),
  });
  saveSession(refreshed);
  return refreshed;
}

export async function signOut() {
  const current = readSession();
  try {
    if (current?.access_token) await request("/logout", { method: "POST" }, current.access_token);
  } finally {
    saveSession(null);
  }
}

export async function sendPasswordReset(email: string) {
  const { url, key } = config();
  const response = await fetch(`${url}/auth/v1/recover?redirect_to=${encodeURIComponent(`${window.location.origin}/alerti/auth/reset-password`)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key },
    body: JSON.stringify({ email }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.msg || payload.message || "Could not send the password reset email.");
  }
}

export async function updatePassword(password: string) {
  const current = readSession();
  if (!current?.access_token) throw new Error("Your reset link has expired. Request a new one.");
  await request("/user", { method: "PUT", body: JSON.stringify({ password }) }, current.access_token);
}

export async function acceptRecoverySession() {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const type = params.get("type");
  if (!accessToken || !refreshToken || type !== "recovery") return false;
  const user = await request<AuthUser>("/user", { method: "GET" }, accessToken);
  saveSession({ access_token: accessToken, refresh_token: refreshToken, expires_at: Number(params.get("expires_at")) || undefined, user });
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return true;
}
