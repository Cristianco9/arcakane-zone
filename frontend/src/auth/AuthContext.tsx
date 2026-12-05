/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { authApi, setAuthToken, type Usuario } from "../api/client";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

interface AuthContextValue {
  user: Usuario | null;
  status: AuthStatus;
  login: (username: string, password: string) => Promise<Usuario>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<Usuario | null>;
  updateUser: (usuario: Usuario) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Usuario | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const refreshUser = useCallback(async (): Promise<Usuario | null> => {
    try {
      const usuario = await authApi.me();
      setUser(usuario);
      setStatus("authenticated");
      return usuario;
    } catch {
      setAuthToken(null);
      setUser(null);
      setStatus("anonymous");
      return null;
    }
  }, []);

  useEffect(() => {
    let activo = true;
    authApi
      .me()
      .then((usuario) => {
        if (!activo) {
          return;
        }
        setUser(usuario);
        setStatus("authenticated");
      })
      .catch(() => {
        if (!activo) {
          return;
        }
        setAuthToken(null);
        setUser(null);
        setStatus("anonymous");
      });
    return () => {
      activo = false;
    };
  }, []);

  const login = useCallback(
    async (username: string, password: string): Promise<Usuario> => {
      const resultado = await authApi.login(username, password);
      setUser(resultado.usuario);
      setStatus("authenticated");
      return resultado.usuario;
    },
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } finally {
      setAuthToken(null);
      setUser(null);
      setStatus("anonymous");
    }
  }, []);

  const updateUser = useCallback((usuario: Usuario): void => {
    setUser(usuario);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, logout, refreshUser, updateUser }),
    [user, status, login, logout, refreshUser, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe usarse dentro de <AuthProvider>.");
  }
  return context;
}
