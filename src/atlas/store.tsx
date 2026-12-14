import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { EMPTY_PROFILE, SAMPLE_ALERTS, SAMPLE_JOBS, type AtlasAlert, type AtlasJob, type AtlasProfile } from "./data";

export type Stage = "Saved" | "Applied" | "Interview" | "Offer";
export const STAGES: Stage[] = ["Saved", "Applied", "Interview", "Offer"];

interface Persisted {
  profile: AtlasProfile;
  profileSaved: boolean;
  stages: Record<string, Stage>;
  read: string[];
  paused: boolean;
  prefs: { digest: boolean; highMatch: boolean; weekly: boolean };
  extraAlerts: AtlasAlert[];
}

const KEY = "atlas-preview-v1";
const DEFAULT: Persisted = {
  profile: EMPTY_PROFILE,
  profileSaved: false,
  stages: {},
  read: [],
  paused: false,
  prefs: { digest: true, highMatch: true, weekly: false },
  extraAlerts: [],
};

function load(): Persisted {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT;
    return { ...DEFAULT, ...(JSON.parse(raw) as Partial<Persisted>) };
  } catch {
    return DEFAULT;
  }
}

interface Ctx extends Persisted {
  jobs: AtlasJob[];
  alerts: AtlasAlert[];
  matches: AtlasJob[];
  unread: number;
  completeness: number;
  setProfile: (p: Partial<AtlasProfile>) => void;
  commitProfile: (p: AtlasProfile) => void;
  setStage: (jobId: string, stage: Stage | null) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  setPaused: (v: boolean) => void;
  setPref: (k: keyof Persisted["prefs"], v: boolean) => void;
  pushAlert: (a: Omit<AtlasAlert, "id">) => void;
  resetPreview: () => void;
}

const AtlasContext = createContext<Ctx | null>(null);

export function AtlasProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(load);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage is optional */ }
  }, [state]);

  const setProfile = useCallback((p: Partial<AtlasProfile>) => setState(s => ({ ...s, profile: { ...s.profile, ...p } })), []);
  const commitProfile = useCallback((p: AtlasProfile) => setState(s => ({ ...s, profile: p, profileSaved: true })), []);
  const setStage = useCallback((jobId: string, stage: Stage | null) => setState(s => {
    const stages = { ...s.stages };
    if (stage) stages[jobId] = stage; else delete stages[jobId];
    return { ...s, stages };
  }), []);
  const markRead = useCallback((id: string) => setState(s => (s.read.includes(id) ? s : { ...s, read: [...s.read, id] })), []);
  const setPaused = useCallback((paused: boolean) => setState(s => ({ ...s, paused })), []);
  const setPref = useCallback((k: keyof Persisted["prefs"], v: boolean) => setState(s => ({ ...s, prefs: { ...s.prefs, [k]: v } })), []);
  const pushAlert = useCallback((a: Omit<AtlasAlert, "id">) => setState(s => ({ ...s, extraAlerts: [{ ...a, id: `x${Date.now()}` }, ...s.extraAlerts] })), []);
  const resetPreview = useCallback(() => setState(DEFAULT), []);

  const value = useMemo<Ctx>(() => {
    const alerts = [...state.extraAlerts, ...SAMPLE_ALERTS];
    const matches = SAMPLE_JOBS;
    const p = state.profile;
    const filled = [p.name, p.email, p.resumeName, p.skills.length, p.roles.length, p.locations.length].filter(Boolean).length;
    return {
      ...state,
      jobs: SAMPLE_JOBS,
      alerts,
      matches,
      unread: alerts.filter(a => !state.read.includes(a.id)).length,
      completeness: Math.round((filled / 6) * 100),
      setProfile,
      commitProfile,
      setStage,
      markRead,
      markAllRead: () => setState(s => ({ ...s, read: [...s.extraAlerts, ...SAMPLE_ALERTS].map(a => a.id) })),
      setPaused,
      setPref,
      pushAlert,
      resetPreview,
    };
  }, [state, setProfile, commitProfile, setStage, markRead, setPaused, setPref, pushAlert, resetPreview]);

  return <AtlasContext.Provider value={value}>{children}</AtlasContext.Provider>;
}

export function useAtlas(): Ctx {
  const ctx = useContext(AtlasContext);
  if (!ctx) throw new Error("useAtlas must be used inside AtlasProvider");
  return ctx;
}
