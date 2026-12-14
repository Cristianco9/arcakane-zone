import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthProvider } from "../../auth/AuthContext";
import { CartProvider } from "../../cart";
import { WishlistProvider } from "../../wishlist/WishlistContext";
import { WISHLIST_STORAGE_KEY } from "../../wishlist/storage";
import { products } from "../data/mockData";
import { VideojuegoCard } from "./VideojuegoCard";

function renderCard() {
  const product = products[0];
  expect(product).toBeDefined();
  if (!product) throw new Error("Sin producto");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <CartProvider>
          <WishlistProvider>
            <MemoryRouter>
              <VideojuegoCard product={product} />
            </MemoryRouter>
          </WishlistProvider>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("VideojuegoCard", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("muestra plataforma · género, título, precio y botón Agregar", () => {
    renderCard();
    expect(screen.getByRole("link", { name: "Ver detalle de Neon Drift" })).toHaveAttribute(
      "href",
      "/productos/1",
    );
    expect(screen.getByText(/PC · Acción/i)).toBeInTheDocument();
    expect(screen.getByText(/Neon Drift/)).toBeInTheDocument();
    expect(screen.getByText(/89\.000/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Agregar Neon Drift al carrito/i }),
    ).toBeInTheDocument();
  });

  it("muestra un fallback degradado cuando no hay portada", () => {
    const product = products[0]!;
    const withoutCover = { ...product, cover: "" };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>
              <MemoryRouter>
                <VideojuegoCard product={withoutCover} />
              </MemoryRouter>
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </QueryClientProvider>,
    );
    expect(screen.queryByRole("img", { name: /Portada de Neon Drift/i })).not.toBeInTheDocument();
  });

  it("guarda y quita el juego de favoritos", async () => {
    const user = userEvent.setup();
    renderCard();

    const agregar = screen.getByRole("button", {
      name: "Agregar Neon Drift a favoritos",
    });
    expect(agregar).toHaveAttribute("aria-pressed", "false");

    await user.click(agregar);

    expect(
      screen.getByRole("button", { name: "Quitar Neon Drift de favoritos" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      JSON.parse(localStorage.getItem(WISHLIST_STORAGE_KEY) ?? "[]"),
    ).toEqual(["1"]);
  });
});