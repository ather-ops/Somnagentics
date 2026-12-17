import type { AtlasProfile } from "./data";

/**
 * Rolevity API adapter.
 *
 * With VITE_ATLAS_API_URL set, requests go to the Rolevity backend. Without it,
 * every call resolves in "preview" mode and nothing leaves the browser. The
 * UI reads `mode` so it never claims a save or a send that did not happen.
 */
const BASE = (import.meta.env.VITE_ATLAS_API_URL as string | undefined)?.replace(/\/$/, "");

export const atlasConnected = Boolean(BASE);

export interface ApiResult {
  ok: boolean;
  mode: "live" | "preview";
  message: string;
  skills?: string[];
}

async function request(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${BASE}${path}`, { credentials: "include", ...init });
}

export async function uploadResume(file: File): Promise<ApiResult> {
  if (!BASE) return { ok: true, mode: "preview", message: "Resume noted in this browser only. It is not uploaded in preview mode." };
  try {
    const body = new FormData();
    body.append("resume", file);
    const res = await request("/api/v1/profile/resume", { method: "POST", body });
    if (!res.ok) return { ok: false, mode: "live", message: "The resume could not be processed. Please try again." };
    const data = (await res.json()) as { skills?: string[] };
    return { ok: true, mode: "live", message: "Resume uploaded.", skills: data.skills };
  } catch {
    return { ok: false, mode: "live", message: "The Rolevity service is not reachable right now." };
  }
}

export async function saveProfile(profile: AtlasProfile): Promise<ApiResult> {
  if (!BASE) return { ok: true, mode: "preview", message: "Saved in this browser only. Digests begin once the Rolevity backend is connected." };
  try {
    const res = await request("/api/v1/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) });
    if (!res.ok) return { ok: false, mode: "live", message: "Your profile could not be saved. Please try again." };
    return { ok: true, mode: "live", message: "Profile saved. Your first digest is scheduled." };
  } catch {
    return { ok: false, mode: "live", message: "The Rolevity service is not reachable right now." };
  }
}

export async function requestTestDigest(): Promise<ApiResult> {
  if (!BASE) return { ok: false, mode: "preview", message: "Test digests need the Rolevity backend and email service, which are not connected in this preview." };
  try {
    const res = await request("/api/v1/digests/test", { method: "POST" });
    return res.ok
      ? { ok: true, mode: "live", message: "A test digest has been queued." }
      : { ok: false, mode: "live", message: "The test digest could not be queued." };
  } catch {
    return { ok: false, mode: "live", message: "The Rolevity service is not reachable right now." };
  }
}
