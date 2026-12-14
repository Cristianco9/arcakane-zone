import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../../auth/AuthContext";
import { CartProvider } from "../../cart";
import { products } from "../data/mockData";
import { HeroDestacado } from "./HeroDestacado";

function renderHero() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const list = products.slice(0, 4);
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter>
            <HeroDestacado products={list} />
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("HeroDestacado", () => {
  it("muestra el primer título como destacado y 4 entradas en la lista lateral", () => {
    renderHero();
    expect(screen.getByRole("heading", { name: "Neon Drift" })).toBeInTheDocument();
    const sidebar = screen.getByRole("complementary", { name: /más lanzamientos/i });
    expect(within(sidebar).getAllByRole("button")).toHaveLength(4);
  });

  it("cambia el destacado al seleccionar otra entrada", async () => {
    const user = userEvent.setup();
    renderHero();
    const sidebar = screen.getByRole("complementary", { name: /más lanzamientos/i });
    const buttons = within(sidebar).getAllByRole("button");

    expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
    await user.click(buttons[1]!);
    expect(buttons[1]).toHaveAttribute("aria-pressed", "true");
    expect(buttons[0]).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("heading", { level: 2 }).textContent).not.toBe("Neon Drift");
  });

  it("expone botones Comprar ahora y Ver detalles accesibles por teclado", () => {
    renderHero();
    expect(screen.getByRole("button", { name: /^Comprar ahora/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver detalles del juego" })).toHaveAttribute(
      "href",
      "/productos/1",
    );
  });
});