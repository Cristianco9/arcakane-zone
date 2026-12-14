import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { routes } from "../../../app/routes";
import { useAuth } from "../../auth/AuthContext";

async function verifyAccess(token: string, signal: AbortSignal) {
  // Roles exige EsAdministrador, la misma regla que el login administrativo.
  const response = await fetch("/api/v1/roles/?page_size=1", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    credentials: "omit", cache: "no-store", signal,
  });
  if (response.status === 401 || response.status === 403) return response.status;
  if (!response.ok || (await response.json()).success !== true) throw new Error();
  return 200;
}

export function AdminGuard({ children }: { children: ReactNode }) {
  const { token, adminSession, clearSession, leaveAdminSession } = useAuth();
  const location = useLocation();
  const client = useQueryClient();
  const access = useQuery({
    queryKey: ["admin-access", token, location.key],
    queryFn: ({ signal }) => verifyAccess(token!, signal),
    enabled: Boolean(token),
    gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });
  useEffect(() => () => client.removeQueries({ queryKey: ["admin"] }), [client, token]);
  useEffect(() => {
    if (access.data === 401) clearSession();
    if (access.data === 403) leaveAdminSession();
  }, [access.data, clearSession, leaveAdminSession]);

  const login = <Navigate to={routes.adminLogin} replace state={{ from: location.pathname + location.search + location.hash }} />;
  if (!token || access.data === 401) return login;
  if (access.data === 403) return <Navigate to={routes.home} replace />;
  if (access.isError) return (
    <main className="p-6">
      <p role="alert">No se pudo verificar el acceso administrativo.</p>
      <button type="button" onClick={() => void access.refetch()}>Reintentar</button>
    </main>
  );
  if (access.data !== 200) return <p role="status">Verificando acceso…</p>;
  if (!adminSession) return login;
  return <>{children}</>;
}
