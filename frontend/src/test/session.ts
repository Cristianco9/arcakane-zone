export const SESSION_KEY = "arkanezone.auth.session";

/** Simula una sesión de cliente válida en localStorage. */
export function iniciarSesion(usuario: Record<string, unknown> = {}) {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      token: "token-de-prueba",
      usuario: { id: 1, username: "cliente", email: "cliente@example.com", ...usuario },
    }),
  );
}
