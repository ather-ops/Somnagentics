import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getStoredSession, refreshSession, signOut as signOutRequest, type AuthSession, type AuthUser } from "./supabaseAuth";

type AuthContextValue = { user: AuthUser | null; loading: boolean; signOut: () => Promise<void>; setSession: (session: AuthSession | null) => void };
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<AuthSession | null>(() => getStoredSession());
  const [loading, setLoading] = useState(true);
  const setSession = useCallback((value: AuthSession | null) => setSessionState(value), []);

  useEffect(() => {
    let active = true;
    const sync = async () => {
      const current = getStoredSession();
      if (current?.expires_at && current.expires_at * 1000 < Date.now() + 60_000) {
        try {
          const refreshed = await refreshSession();
          if (active) setSessionState(refreshed);
        } catch {
          if (active) setSessionState(null);
        }
      } else if (active) setSessionState(current);
      if (active) setLoading(false);
    };
    void sync();
    const timer = window.setInterval(() => { void sync(); }, 60_000);
    const onStorage = (event: StorageEvent) => {
      if (event.key === "somnagentics.auth.session.v1") setSessionState(getStoredSession());
    };
    window.addEventListener("storage", onStorage);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("storage", onStorage); };
  }, []);

  const signOut = useCallback(async () => {
    try { await signOutRequest(); } finally { setSessionState(null); }
  }, []);

  const value = useMemo(() => ({ user: session?.user ?? null, loading, signOut, setSession }), [session, loading, signOut, setSession]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
