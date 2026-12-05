import { useState, type ReactNode } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { Avatar } from "../components/Avatar";

interface ItemMenu {
  to: string;
  etiqueta: string;
  icono: ReactNode;
}

const claseEnlace = ({ isActive }: { isActive: boolean }): string =>
  [
    "flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900",
    isActive
      ? "bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-500/30"
      : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100",
  ].join(" ");

function IconoPerfil() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" strokeLinecap="round" />
    </svg>
  );
}

function IconoPedidos() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M5 7.5h14l-1 12H6l-1-12Z" strokeLinejoin="round" />
      <path d="M9 7.5V6a3 3 0 0 1 6 0v1.5" strokeLinecap="round" />
    </svg>
  );
}

function IconoPassword() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8.5 10V7a3.5 3.5 0 0 1 7 0v3" strokeLinecap="round" />
      <circle cx="12" cy="15" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconoSalir() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        d="M14 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h7"
        strokeLinecap="round"
      />
      <path d="m17 8 4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 12H10" strokeLinecap="round" />
    </svg>
  );
}

const items: ItemMenu[] = [
  { to: "/cuenta/perfil", etiqueta: "Mi perfil", icono: <IconoPerfil /> },
  { to: "/cuenta/pedidos", etiqueta: "Mis pedidos", icono: <IconoPedidos /> },
  {
    to: "/cuenta/cambiar-password",
    etiqueta: "Cambiar contraseña",
    icono: <IconoPassword />,
  },
];

export function CuentaLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [cerrandoSesion, setCerrandoSesion] = useState(false);

  const cerrarSesion = async (): Promise<void> => {
    setCerrandoSesion(true);
    try {
      await logout();
    } finally {
      setCerrandoSesion(false);
      navigate("/login", { replace: true });
    }
  };

  const nombre = [user?.first_name, user?.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
      <aside className="rounded-2xl border border-slate-800 bg-slate-900/70 p-2 shadow-xl shadow-slate-950/40 lg:sticky lg:top-24 lg:p-4">
        <div className="hidden items-center gap-3 px-2 pb-4 lg:flex">
          <Avatar user={user} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-100">
              {nombre || user?.username}
            </p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
        </div>

        <p className="hidden px-2 pb-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 lg:block">
          Mi cuenta
        </p>

        <nav aria-label="Menú de cuenta">
          <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {items.map((item) => (
              <li key={item.to} className="shrink-0 lg:w-full">
                <NavLink to={item.to} className={claseEnlace}>
                  {item.icono}
                  <span className="whitespace-nowrap">{item.etiqueta}</span>
                </NavLink>
              </li>
            ))}
            <li className="ml-1 shrink-0 lg:ml-0 lg:mt-2 lg:w-full lg:border-t lg:border-slate-800 lg:pt-2">
              <button
                type="button"
                onClick={() => void cerrarSesion()}
                disabled={cerrandoSesion}
                className="flex w-full items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/10 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-60 lg:justify-start"
              >
                <IconoSalir />
                <span className="whitespace-nowrap">
                  {cerrandoSesion ? "Cerrando sesión…" : "Cerrar sesión"}
                </span>
              </button>
            </li>
          </ul>
        </nav>
      </aside>

      <section aria-label="Contenido de mi cuenta" className="min-w-0">
        <Outlet />
      </section>
    </div>
  );
}
