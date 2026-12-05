import { Outlet } from "react-router-dom";

import { Header } from "../components/Header";

export function AppLayout() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-sky-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-950"
      >
        Saltar al contenido principal
      </a>
      <Header />
      <main
        id="contenido-principal"
        className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12"
      >
        <Outlet />
      </main>
      <footer className="border-t border-slate-900 py-6 text-center text-xs text-slate-500">
        Arcakane Zone · Tienda de videojuegos
      </footer>
    </div>
  );
}
