import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { esAdministrador, sessionSchema, type SesionAuth, type UsuarioSesion } from "./types";

const STORAGE_KEY = "arkanezone.auth.session";

interface StoredSession extends SesionAuth {
  expires_at?: string;
  portal?: "admin";
}

interface AuthContextValue {
  user: UsuarioSesion | null;
  token: string | null;
  expiresAt: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  adminSession: boolean;
  leaveAdminSession: () => void;
  clearSession: () => void;
  setSession: (sesion: StoredSession) => void;
  updateUser: (usuario: UsuarioSesion) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = sessionSchema.parse(JSON.parse(raw));
    if (session.expires_at && !(Date.parse(session.expires_at) > Date.now())) {
      writeStoredSession(null);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

function writeStoredSession(sesion: StoredSession | null): void {
  try {
    if (sesion) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sesion));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    /* localStorage puede no estar disponible (modo privado, cuota, etc.). */
  }
}

function expireLegacyAppCookie(): void {
  try {
    // The retired analytics cookie was host-only and always used the root path.
    const secure = document.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `arkane_anon_id=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  } catch {
    // Browser cookie restrictions must not prevent local sign-out.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<StoredSession | null>(() =>
    readStoredSession(),
  );

  const setSession = useCallback((nueva: StoredSession) => {
    writeStoredSession(nueva);
    setSesion(nueva);
  }, []);

  const leaveAdminSession = useCallback(() => {
    if (sesion?.portal === "admin") setSession({ ...sesion, portal: undefined });
  }, [sesion, setSession]);

  const clearSession = useCallback(() => {
    writeStoredSession(null);
    setSesion(null);
  }, []);

  const updateUser = useCallback((usuario: UsuarioSesion) => {
    setSesion((prev) => {
      if (!prev) return prev;
      const next = { ...prev, usuario };
      writeStoredSession(next);
      return next;
    });
  }, []);

  const logout = useCallback(async () => {
    const token = sesion?.token;
    clearSession();
    expireLegacyAppCookie();

    if (token) {
      await fetch("/api/v1/auth/logout/", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "omit",
        keepalive: true,
      }).catch(() => undefined);
    }
  }, [sesion, clearSession]);

  useEffect(() => {
    function syncStorage(event: StorageEvent) {
      if (!event.key || event.key === STORAGE_KEY) setSesion(readStoredSession());
    }
    function restorePage(event: PageTransitionEvent) {
      if (event.persisted) setSesion(readStoredSession());
    }
    window.addEventListener("storage", syncStorage);
    window.addEventListener("pageshow", restorePage);
    return () => {
      window.removeEventListener("storage", syncStorage);
      window.removeEventListener("pageshow", restorePage);
    };
  }, []);

  useEffect(() => {
    if (!sesion?.expires_at) return;
    const expires = Date.parse(sesion.expires_at);
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      const remaining = expires - Date.now();
      if (!(remaining > 0)) clearSession();
      else timer = setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    }
    schedule();
    return () => clearTimeout(timer);
  }, [sesion, clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: sesion?.usuario ?? null,
      token: sesion?.token ?? null,
      expiresAt: sesion?.expires_at ?? null,
      isAuthenticated: Boolean(sesion?.usuario),
      isAdmin: esAdministrador(sesion?.usuario),
      adminSession: sesion?.portal === "admin",
      leaveAdminSession,
      clearSession,
      setSession,
      updateUser,
      logout,
    }),
    [sesion, setSession, updateUser, logout, clearSession, leaveAdminSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// El hook convive con el provider a propósito: comparten el mismo contexto.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>.");
  return ctx;
}
