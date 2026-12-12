import { useEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { routes } from "../../../app/routes";
import { Button } from "../../../components/ui/Button";
import { ApiError, iniciarSesionAdmin } from "../../auth/api/login";
import { useAuth } from "../../auth/AuthContext";

const destinations: readonly string[] = [
  routes.adminDashboard, routes.adminVentas, routes.adminInventario, routes.adminVideojuegos,
  routes.adminUsers, routes.adminRoles, routes.adminPedidos, routes.adminActivity, routes.adminSupport,
];

function returnPath(from: unknown) {
  if (typeof from === "string" && destinations.includes(from.split(/[?#]/, 1)[0])) return from;
  return routes.adminDashboard;
}

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if ([400, 401, 403].includes(error.status)) return "No se pudo acceder con esas credenciales.";
    if (error.status === 429) return "Demasiados intentos. Espera un momento antes de volver a intentarlo.";
  }
  return "No se pudo conectar con el portal. Vuelve a intentarlo.";
}

const fieldClass = "mt-1 w-full rounded-lg border border-control bg-canvas px-3 py-2 text-secondary-content focus-visible:outline-focus";

export function AdminLoginPage() {
  const { setSession, adminSession } = useAuth();
  const destination = returnPath(useLocation().state?.from);
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  if (adminSession) return <Navigate to={destination} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const fields = new FormData(event.currentTarget);
    const username = String(fields.get("username") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    if (!username || !password) {
      setError("Completa el usuario y la contraseña.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setPending(true);
    try {
      const session = await iniciarSesionAdmin({ username, password }, controller.signal);
      if (!controller.signal.aborted) {
        setSession({ ...session, portal: "admin" });
        navigate(destination, { replace: true });
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <main className="grid min-h-svh place-items-center bg-elevated px-4 py-8 text-secondary-content">
      <section aria-labelledby="admin-title" className="w-full max-w-md space-y-6 rounded-2xl border border-divider bg-canvas p-6 shadow-xl sm:p-8">
        <header>
          <p className="text-sm font-bold text-primary">Arkane Zone</p>
          <h1 id="admin-title" className="mt-2 text-2xl font-bold">Acceso administrativo</h1>
        </header>
        <form onSubmit={submit} aria-busy={pending} className="space-y-4">
          <div>
            <label htmlFor="admin-user">Usuario</label>
            <input id="admin-user" name="username" placeholder="Nombre de usuario" autoComplete="username" required className={fieldClass} />
          </div>
          <div>
            <label htmlFor="admin-password">Contraseña</label>
            <input id="admin-password" name="password" placeholder="Introduce tu contraseña" type={visible ? "text" : "password"} autoComplete="current-password" required className={fieldClass} />
            <button type="button" aria-controls="admin-password" onClick={() => setVisible(!visible)} className="mt-2 text-sm text-primary underline">
              {visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            </button>
          </div>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" disabled={pending} className="w-full">{pending ? "Entrando…" : "Entrar al panel"}</Button>
        </form>
      </section>
    </main>
  );
}
