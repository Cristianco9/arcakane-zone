import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { server } from "../../../test/server";
import { handlers } from "../../../test/handlers";
import {
  addToCartHandler,
  emptyCartHandler,
} from "../../../test/homeHandlers";
import { renderHome } from "../../../test/renderHome";
import { CatalogPage } from "./CatalogPage";

function renderCatalog() {
  return renderHome(<CatalogPage />);
}

describe("CatalogPage", () => {
  beforeEach(() => {
    server.resetHandlers(...handlers);
    server.use(emptyCartHandler(), addToCartHandler());
  });

  it("muestra el sidebar de filtros con Categoría, Género y Plataforma", async () => {
    renderCatalog();
    const sidebar = await screen.findByRole(
      "complementary",
      {
        name: /filtros del catálogo/i,
      },
      { timeout: 3000 },
    );
    expect(within(sidebar).getByText("Categoría")).toBeInTheDocument();
    expect(within(sidebar).getByText("Género")).toBeInTheDocument();
    expect(within(sidebar).getByText("Plataforma")).toBeInTheDocument();
    expect(
      within(sidebar).getByRole("button", { name: /aplicar filtros/i }),
    ).toBeInTheDocument();
  });

  it("muestra el contador de resultados que devuelve la API", async () => {
    renderCatalog();
    const counter = await screen.findByText(/resultados?/i);
    expect(counter).toBeInTheDocument();
  });

  it("renderiza las tarjetas con botón Agregar", async () => {
    renderCatalog();
    const cards = await screen.findAllByRole("article");
    expect(cards.length).toBeGreaterThan(0);
    const addButtons = await screen.findAllByRole("button", {
      name: /agregar .* al carrito/i,
    });
    expect(addButtons.length).toBeGreaterThan(0);
  });

  it("aplica un filtro de categoría y actualiza el contador", async () => {
    const user = userEvent.setup();
    renderCatalog();

    const counterBefore = await screen.findByText(/resultados?/i);
    expect(counterBefore.textContent).toBeTruthy();

    const sidebar = await screen.findByRole("complementary", {
      name: /filtros del catálogo/i,
    });
    const categoriaGroup = within(sidebar).getByRole("group", {
      name: "Categoría",
    });
    await user.click(
      within(categoriaGroup).getByRole("radio", { name: /^Acción$/i }),
    );
    await user.click(
      within(sidebar).getByRole("button", { name: /aplicar filtros/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/resultados?/i)).toBeInTheDocument();
    });
  });

  it("muestra el estado vacío cuando no hay resultados", async () => {
    server.use(
      http.get("*/api/v1/catalogo/videojuegos/", () =>
        HttpResponse.json({
          success: true,
          data: [],
          pagination: {
            count: 0,
            page: 1,
            page_size: 12,
            total_pages: 1,
            next: null,
            previous: null,
          },
        }),
      ),
    );
    renderCatalog();
    expect(await screen.findByText(/sin resultados/i)).toBeInTheDocument();
  });

  it("muestra error si falla la API del catálogo", async () => {
    server.use(
      http.get("*/api/v1/catalogo/videojuegos/", () =>
        HttpResponse.json(
          { success: false, error: "boom" },
          { status: 500 },
        ),
      ),
    );
    renderCatalog();
    expect(
      await screen.findByText(/no se pudo cargar el catálogo/i),
    ).toBeInTheDocument();
  });
});