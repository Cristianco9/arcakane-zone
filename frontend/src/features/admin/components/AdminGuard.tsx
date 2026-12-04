import { Navigate, useLocation } from "react-router-dom";
import { routes } from "../../../app/routes";
import { useAuth } from "../../auth/AuthContext";

interface AdminGuardProps {
  children: React.ReactNode;
}

export function AdminGuard({ children }: AdminGuardProps) {
  const { isAuthenticated, isAdmin } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to={routes.login} replace state={{ from: location.pathname }} />;
  }

  if (!isAdmin) {
    return <Navigate to={routes.home} replace />;
  }

  return <>{children}</>;
}