/**
 * Who is signed in.
 *
 * Intent: load the profile once on start; screens read it from context and call `refresh` after
 * anything that changes credits or plan. A 401 anywhere means "show the welcome screen".
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, SIGNED_OUT_EVENT, type Me } from "./api";
import { endSession } from "./session";

interface AuthState {
  me: Me | null;
  ready: boolean;
  /** Set when the profile could not be loaded, which is not the same as being signed out. */
  error: string;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  const forget = useCallback(() => {
    setMe(null);
    setError(""); // An older load error must not hide the welcome screen.
  }, []);

  const refresh = useCallback(async () => {
    try {
      setMe(await api.me());
      setError("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) forget();
      else setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setReady(true);
    }
  }, [forget]);

  const signOut = useCallback(async () => {
    await api.signOut().catch(() => undefined);
    endSession(); // The next student on this device must not resume it.
    forget();
  }, [forget]);

  useEffect(() => {
    void refresh();
    window.addEventListener(SIGNED_OUT_EVENT, forget);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, forget);
  }, [refresh, forget]);

  return (
    <AuthContext.Provider value={{ me, ready, error, refresh, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
