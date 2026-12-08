import { Navigate, Outlet, useLocation } from "react-router-dom";

import { routes } from "@/app/routes";
import { useAuth } from "./AuthContext";

/**
 * Protege las rutas de cuenta. Si no hay sesión, redirige al inicio de sesión
 * guardando la ruta solicitada para volver a ella después del acceso.
 */
export function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return (
      <Navigate
        to={routes.login}
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return <Outlet />;
}
