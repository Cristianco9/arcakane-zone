import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthProvider } from "../../features/auth/AuthContext";
import { CartProvider } from "../../features/cart";
import { ThemeProvider } from "../../features/theme/ThemeContext";
import { SiteHeader } from "./SiteHeader";

function renderHeader() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <AuthProvider>
          <CartProvider>
            <MemoryRouter>
              <SiteHeader />
            </MemoryRouter>
          </CartProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("SiteHeader", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.theme = "dark";
  });

  it("renderiza la navegación y abre el menú móvil", async () => {
    const user = userEvent.setup();
    renderHeader();

    expect(screen.getByRole("link", { name: "Inicio" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Catálogos" })).toBeInTheDocument();

    const menuButton = screen.getByRole("button", { name: "Abrir menú" });
    expect(menuButton).toHaveAttribute("aria-expanded", "false");

    await user.click(menuButton);

    expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByRole("navigation", { name: "Navegación móvil" })).toBeInTheDocument();
  });

  it("muestra el carrito con 0 artículos cuando el carrito está vacío", () => {
    renderHeader();
    expect(
      screen.getByRole("link", { name: /Ver carrito \(0 artículos\)/i }),
    ).toBeInTheDocument();
  });

  it("permite alternar entre modo claro y oscuro", async () => {
    const user = userEvent.setup();
    renderHeader();

    const toggle = screen.getByRole("button", { name: "Cambiar a modo claro" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");

    await user.click(toggle);

    expect(
      screen.getByRole("button", { name: "Cambiar a modo oscuro" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem("arkanezone.theme")).toBe("light");
  });
});