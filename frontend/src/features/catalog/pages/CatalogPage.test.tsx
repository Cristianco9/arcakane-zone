import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { SiteHeader } from "../../../components/layout/SiteHeader";
import { server } from "../../../test/server";
import {
  addToCartHandler,
  emptyCartHandler,
  videojuegosHandler,
} from "../../../test/homeHandlers";
import { renderHome } from "../../../test/renderHome";
import { HomePage } from "./HomePage";

describe("HomePage", () => {
  beforeEach(() => {
    localStorage.clear();
    server.use(videojuegosHandler(), emptyCartHandler(), addToCartHandler());
  });

  it("renderiza las secciones Novedades y Más vendidos con 5 tarjetas cada una", async () => {
    renderHome(<HomePage />);

    const novedades = await screen.findByRole("region", { name: "Novedades" });
    expect(within(novedades).getAllByRole("article")).toHaveLength(5);

    const masVendidos = screen.getByRole("region", { name: "Más vendidos" });
    expect(within(masVendidos).getAllByRole("article")).toHaveLength(5);
  });

  it("muestra el hero con la lista lateral de 4 títulos", async () => {
    renderHome(<HomePage />);
    const heroSection = await screen.findByRole("region", { name: /Neon Drift/i });
    // El hero se selecciona a través del heading nivel 2
    expect(within(heroSection).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Neon Drift",
    );
    const sidebar = screen.getByRole("complementary", { name: /más lanzamientos/i });
    expect(within(sidebar).getAllByRole("button")).toHaveLength(4);
  });

  it("Agregar desde una tarjeta actualiza el contador del carrito en la cabecera", async () => {
    const user = userEvent.setup();
    // El carrito exige sesión en el backend: simulamos un usuario autenticado.
    localStorage.setItem(
      "arkanezone.auth.session",
      JSON.stringify({
        token: "token-de-prueba",
        usuario: { id: 1, username: "cliente", email: "cliente@example.com" },
      }),
    );
    renderHome(
      <>
        <SiteHeader />
        <HomePage />
      </>,
    );

    const cartLink = await screen.findByRole("link", { name: /Ver carrito \(0 artículos\)/i });
    expect(cartLink).toBeInTheDocument();

    const addButtons = await screen.findAllByRole("button", { name: /Agregar .* al carrito/i });
    await user.click(addButtons[0]!);

    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: /Ver carrito \(1 artículo\)/i }),
      ).toBeInTheDocument();
    });
  });

  it("muestra el estado de error si falla la API del catálogo", async () => {
    server.use(
      http.get("*/api/v1/catalogo/videojuegos/", () =>
        HttpResponse.json(
          { success: false, error: "boom" },
          { status: 500 },
        ),
      ),
    );
    renderHome(<HomePage />);
    expect(
      await screen.findByText(/No se pudo cargar el catálogo/i),
    ).toBeInTheDocument();
  });
});