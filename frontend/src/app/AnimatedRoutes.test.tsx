import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthProvider } from "../features/auth/AuthContext";
import { CartProvider } from "../features/cart";
import { emptyCartHandler } from "../test/homeHandlers";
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

function renderRutas(path: string) {
  return render(
    <AuthProvider>
      <CartProvider>
        <MemoryRouter initialEntries={[path]}>
          <AnimatedRoutes />
        </MemoryRouter>
      </CartProvider>
    </AuthProvider>,
  );
}

describe("AnimatedRoutes", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("monta el árbol de rutas y muestra el inicio de sesión", async () => {
    renderRutas("/iniciar-sesion");

    expect(await screen.findByLabelText(/Usuario o correo/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
  });

  it("protege /carrito y redirige al inicio de sesión sin sesión", async () => {
    renderRutas("/carrito");

    expect(await screen.findByLabelText(/Usuario o correo/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Mi carrito/i })).not.toBeInTheDocument();
  });

  it("muestra el carrito cuando hay una sesión autenticada", async () => {
    iniciarSesion();
    server.use(emptyCartHandler());

    renderRutas("/carrito");

    expect(
      await screen.findByRole("heading", { name: /Mi carrito/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Tu carrito está vacío")).toBeInTheDocument();
  });
});
