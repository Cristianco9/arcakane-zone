import { Link } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { Avatar } from "./Avatar";

export function Header() {
  const { user } = useAuth();
  const nombreVisible = user?.first_name || user?.username || "Mi cuenta";

  return (
    <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          to="/cuenta/perfil"
          className="group flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          <span
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500 font-bold text-slate-950 shadow-lg shadow-sky-500/20"
            aria-hidden="true"
          >
            AZ
          </span>
          <span className="text-sm font-semibold tracking-wide text-slate-100 group-hover:text-white sm:text-base">
            Arcakane Zone
          </span>
        </Link>

        {user && (
          <Link
            to="/cuenta/perfil"
            className="flex items-center gap-3 rounded-full border border-slate-800 bg-slate-900/80 py-1 pl-1 pr-3 transition hover:border-sky-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
            aria-label={`Ir a mi perfil, ${nombreVisible}`}
          >
            <Avatar user={user} size="sm" />
            <span className="hidden max-w-40 truncate text-sm font-medium text-slate-200 sm:block">
              {nombreVisible}
            </span>
          </Link>
        )}
      </div>
    </header>
  );
}
