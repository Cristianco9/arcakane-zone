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
      <div className="min-h-screen bg-ink-900 text-slate-100">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-ink-950/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <NavLink to={routes.adminDashboard} className="text-lg font-extrabold text-white">
                Arkane<span className="text-brand-300">Zone</span>
                <span className="ml-2 rounded-md bg-brand-500/15 px-2 py-0.5 text-xs font-semibold text-brand-200">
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
                        ? "bg-brand-500/15 text-brand-200"
                        : "text-slate-400 hover:bg-white/5 hover:text-white",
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
                className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 text-slate-200 transition hover:bg-white/5"
              >
                {isDark ? <SunIcon className="h-5 w-5" /> : <MoonIcon className="h-5 w-5" />}
              </button>
              <span className="hidden text-sm text-slate-400 sm:inline">
                {user?.first_name || user?.username}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-white/10 px-3 py-2 text-sm font-medium text-slate-200 transition hover:bg-white/5"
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
                      ? "bg-brand-500/15 text-brand-200"
                      : "text-slate-400 hover:bg-white/5 hover:text-white",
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
