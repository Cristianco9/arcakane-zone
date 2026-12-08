import { render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { server } from "../../test/server";
import { AuthProvider } from "../auth/AuthContext";
import { CartProvider, useCart } from "./index";

const SESSION_KEY = "arkanezone.auth.session";

function CartProbe() {
  const { cart, isLoading, error } = useCart();
  return (
    <div>
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="count">{cart.itemCount}</span>
      <span data-testid="error">{error ?? ""}</span>
    </div>
  );
}

function renderCart() {
  return render(
    <AuthProvider>
      <CartProvider>
        <CartProbe />
      </CartProvider>
    </AuthProvider>,
  );
}

describe("CartProvider", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("no pide el carrito cuando el visitante no tiene sesión", async () => {
    let llamado = false;
    server.use(
      http.get("*/api/v1/carrito/", () => {
        llamado = true;
        return HttpResponse.json({ success: true, data: { detalles: [] } });
      }),
    );

    renderCart();

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });
    expect(llamado).toBe(false);
    expect(screen.getByTestId("count")).toHaveTextContent("0");
    expect(screen.getByTestId("error")).toHaveTextContent("");
  });

  it("carga el carrito cuando hay sesión", async () => {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        token: "token-de-prueba",
        usuario: { id: 1, username: "cliente", email: "cliente@example.com" },
      }),
    );
    server.use(
      http.get("*/api/v1/carrito/", () =>
        HttpResponse.json({
          success: true,
          data: {
            detalles: [
              {
                id: 1,
                oferta: 10,
                titulo_snapshot: "Neon Drift",
                plataforma_snapshot: "PC",
                precio_unitario: "50000.00",
                cantidad: 2,
              },
            ],
          },
        }),
      ),
    );

    renderCart();

    await waitFor(() => {
      expect(screen.getByTestId("count")).toHaveTextContent("2");
    });
    expect(screen.getByTestId("loading")).toHaveTextContent("false");
  });
});
