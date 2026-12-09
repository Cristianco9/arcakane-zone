import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { emptyCartHandler } from "../test/homeHandlers";
import { handlers } from "../test/handlers";
import { escaparateHandler } from "../test/homeHandlers";
import { renderHome } from "../test/renderHome";
import { server } from "../test/server";
import { AnimatedRoutes } from "./AnimatedRoutes";

const SESSION_KEY = "arkanezone.auth.session";

function iniciarSesion(): void {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      token: "token-de-prueba",
      usuario: {
        id: 1,
        username: "ana",
        email: "ana@arcakane.test",
        first_name: "Ana",
        last_name: "Pérez",
      },
    }),
  );
}

describe("AnimatedRoutes", () => {
  beforeEach(() => {
    server.resetHandlers(escaparateHandler(), ...handlers);
  });

  it("renderiza la home en '/' sin romper <Routes>", async () => {
    renderHome(<AnimatedRoutes />);

    // Regresión: si los hijos de <Routes> no son <Route> ni fragmentos,
    // React Router lanza un error en render y la app queda en blanco.
    const headings = await screen.findAllByRole(
      "heading",
      { level: 2 },
      { timeout: 5000 },
    );
    expect(headings.length).toBeGreaterThan(0);
  });

  it("monta el árbol de rutas y muestra el inicio de sesión", async () => {
    renderHome(<AnimatedRoutes />, ["/iniciar-sesion"]);

    expect(await screen.findByLabelText(/Usuario o correo/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
  });

  it("protege /carrito y redirige al inicio de sesión sin sesión", async () => {
    renderHome(<AnimatedRoutes />, ["/carrito"]);

    expect(await screen.findByLabelText(/Usuario o correo/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Tu carrito/i }),
    ).not.toBeInTheDocument();
  });

  it("muestra el carrito cuando hay una sesión autenticada", async () => {
    iniciarSesion();
    server.use(emptyCartHandler());

    renderHome(<AnimatedRoutes />, ["/carrito"]);

    expect(
      await screen.findByRole("heading", { name: /Tu carrito/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Tu carrito est.* vac.*o/i)).toBeInTheDocument();
  });
});
