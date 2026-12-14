import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { MoonIcon, SunIcon } from "../../../components/icons";
import { routes } from "../../../app/routes";
import { cn } from "../../../lib/cn";
import { useAuth } from "../../auth/AuthContext";
import { useTheme } from "../../theme/ThemeContext";
import { AdminGuard } from "../components/AdminGuard";

const navItems = [
  { label: "Panel", to: routes.adminDashboard, end: true },
  { label: "Ventas", to: routes.adminVentas, end: true },
  { label: "Pedidos", to: routes.adminPedidos, end: true },
  { label: "Inventario", to: routes.adminInventario, end: true },
  { label: "Videojuegos", to: routes.adminVideojuegos, end: true },
  { label: "Usuarios", to: routes.adminUsers, end: true },
  { label: "Roles", to: routes.adminRoles, end: true },
  { label: "Actividad", to: routes.adminActivity, end: true },
  { label: "Soporte", to: routes.adminSupport, end: true },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const isDark = theme === "dark";

  function handleLogout() {
    logout();
    navigate(routes.adminLogin, { replace: true });
  }

  return (
    <AdminGuard>
      <div className="min-h-screen bg-canvas text-secondary-content">
        <header className="sticky top-0 z-40 border-b border-divider bg-elevated backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <NavLink to={routes.adminDashboard} className="text-lg font-extrabold text-content">
                Arkane<span className="text-primary">Zone</span>
                <span className="ml-2 rounded-md bg-primary-tint px-2 py-0.5 text-xs font-semibold text-primary">
                  Admin
                </span>
              </NavLink>
            </div>

            <nav aria-label="Navegación administrativa" className="hidden items-center gap-1 lg:flex">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "rounded-lg px-3 py-2 text-sm font-medium transition",
                      isActive
                        ? "bg-primary-tint text-primary underline underline-offset-4"
                        : "text-muted hover:bg-subtle hover:text-content",
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
                className="grid h-10 w-10 place-items-center rounded-xl border border-divider text-secondary-content transition hover:bg-subtle"
              >
                {isDark ? <SunIcon className="h-5 w-5" /> : <MoonIcon className="h-5 w-5" />}
              </button>
              <span className="hidden text-sm text-muted sm:inline">
                {user?.first_name || user?.username}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-divider px-3 py-2 text-sm font-medium text-secondary-content transition hover:bg-subtle"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
          <nav aria-label="Navegación administrativa móvil" className="flex gap-1 overflow-x-auto px-4 pb-3 lg:hidden">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition",
                    isActive
                      ? "bg-primary-tint text-primary underline underline-offset-4"
                      : "text-muted hover:bg-subtle hover:text-content",
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </AdminGuard>
  );
}
