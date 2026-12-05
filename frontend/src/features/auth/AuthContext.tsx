import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { cerrarSesionApi } from "./api/perfil";
import { esAdministrador, type SesionAuth, type UsuarioSesion } from "./types";

const STORAGE_KEY = "arkanezone.auth.session";

interface StoredSession extends SesionAuth {
  expires_at?: string;
}

interface AuthContextValue {
  user: UsuarioSesion | null;
  token: string | null;
  expiresAt: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  setSession: (sesion: StoredSession) => void;
  updateUser: (usuario: UsuarioSesion) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof (parsed as StoredSession).token !== "string" ||
      !(parsed as StoredSession).usuario
    ) {
      return null;
    }
    return parsed as StoredSession;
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<StoredSession | null>(() =>
    readStoredSession(),
  );

  const setSession = useCallback((nueva: StoredSession) => {
    writeStoredSession(nueva);
    setSesion(nueva);
  }, []);

  const updateUser = useCallback((usuario: UsuarioSesion) => {
    setSesion((anterior) => {
      if (!anterior) {
        return anterior;
      }
      const siguiente = { ...anterior, usuario };
      writeStoredSession(siguiente);
      return siguiente;
    });
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    const tokenActual = sesion?.token ?? null;
    try {
      await cerrarSesionApi(tokenActual);
    } catch {
      // La sesión local se limpia aunque el backend no responda.
    } finally {
      writeStoredSession(null);
      setSesion(null);
    }
  }, [sesion?.token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: sesion?.usuario ?? null,
      token: sesion?.token ?? null,
      expiresAt: sesion?.expires_at ?? null,
      isAuthenticated: Boolean(sesion?.usuario),
      isAdmin: esAdministrador(sesion?.usuario),
      setSession,
      updateUser,
      logout,
    }),
    [sesion, setSession, updateUser, logout],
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
