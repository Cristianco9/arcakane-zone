import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { HomePage } from "../catalog/pages/HomePage";
import { ProductDetailPage } from "../catalog/pages/ProductDetailPage";
import { renderHome } from "../../test/renderHome";
import { server } from "../../test/server";
import { PREFERENCES_STORAGE_KEY } from "./storage";

function guardarContexto(extra: Record<string, unknown>) {
  localStorage.setItem(
    PREFERENCES_STORAGE_KEY,
    JSON.stringify({ version: 1, ...extra }),
  );
}

function contextoGuardado(): Record<string, unknown> {
  return JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? "{}") as Record<
    string,
    unknown
  >;
}

describe("preferencias de navegación en la UI", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("muestra los videojuegos vistos recientemente en el inicio", async () => {
    guardarContexto({ recientes: ["1", "3"] });

    renderHome(<HomePage />);

    const seccion = await screen.findByRole("region", {
      name: "Vistos recientemente",
    });
    expect(await within(seccion).findByText("Neon Drift")).toBeInTheDocument();
    expect(within(seccion).getByText("Chrono Forge")).toBeInTheDocument();
  });

  it("no muestra la sección sin historial", () => {
    renderHome(<HomePage />);

    expect(
      screen.queryByRole("region", { name: "Vistos recientemente" }),
    ).not.toBeInTheDocument();
  });

  it("permite retomar la última sección visitada", async () => {
    guardarContexto({ ultimaRuta: "/catalogo" });

    renderHome(<HomePage />);

    expect(await screen.findByText("Continúa donde lo dejaste")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Retomar el catálogo" }),
    ).toHaveAttribute("href", "/catalogo");
  });

  it("registra la visita al abrir el detalle de un juego", async () => {
    server.use(
      http.get("*/api/v1/catalogo/videojuegos/1/", () =>
        HttpResponse.json({
          success: true,
          data: {
            id: 1,
            titulo: "Neon Drift",
            descripcion: "Un juego de carreras.",
            imagen_url: "",
            fecha_lanzamiento: null,
            clasificacion_edad: null,
            categorias: [{ id: 1, nombre: "Acción" }],
            generos: [{ id: 1, nombre: "RPG" }],
            desarrolladoras: [],
            distribuidoras: [],
            idiomas: [],
            ofertas: [],
          },
        }),
      ),
    );

    renderHome(
      <Routes>
        <Route path="/productos/:id" element={<ProductDetailPage />} />
      </Routes>,
      ["/productos/1"],
    );

    expect(
      await screen.findByRole("heading", { name: "Neon Drift" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(contextoGuardado().recientes).toEqual(["1"]),
    );
  });
});
