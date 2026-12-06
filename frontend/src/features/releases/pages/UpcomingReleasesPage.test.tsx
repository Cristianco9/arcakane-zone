import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { AnimatedRoutes } from "../../../app/AnimatedRoutes";
import { routes } from "../../../app/routes";
import { paginado, videojuegosApi } from "../../../test/handlers";
import { renderHome } from "../../../test/renderHome";
import { server } from "../../../test/server";
import { UpcomingReleasesPage } from "./UpcomingReleasesPage";

/** Fecha `YYYY-MM-DD` desplazada respecto a hoy. */
function fechaRelativa(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

/** Asigna una fecha de lanzamiento a los primeros productos del catálogo API. */
function catalogoConFechas(fechas: (string | null)[]): void {
  server.use(
    http.get("*/api/v1/catalogo/videojuegos/", ({ request }) =>
      HttpResponse.json(
        paginado(
          videojuegosApi.map((juego, indice) => ({
            ...juego,
            fecha_lanzamiento:
              indice < fechas.length ? fechas[indice] : juego.fecha_lanzamiento,
          })),
          request,
        ),
      ),
    ),
  );
}

describe("UpcomingReleasesPage", () => {
  it("muestra solo los próximos con fecha válida y separa los ya lanzados", async () => {
    catalogoConFechas([
      fechaRelativa(30),
      fechaRelativa(5),
      fechaRelativa(-10),
      "no-es-fecha",
      null,
    ]);

    renderHome(<UpcomingReleasesPage />);

    const destacado = await screen.findByRole("region", {
      name: "Lanzamiento más cercano",
    });
    expect(
      within(destacado).getByRole("heading", { name: "Guardians of Aurora" }),
    ).toBeInTheDocument();

    const proximos = screen.getByRole("region", { name: "Más lanzamientos" });
    expect(within(proximos).getByText("Neon Drift")).toBeInTheDocument();
    expect(within(proximos).queryByText("Guardians of Aurora")).not.toBeInTheDocument();

    const lanzados = screen.getByRole("region", { name: "Ya disponibles" });
    expect(within(lanzados).getByText("Chrono Forge")).toBeInTheDocument();
    // Sin fecha o con fecha inválida no se consideran lanzados ni próximos.
    expect(within(lanzados).queryByText("Shadow Bloom")).not.toBeInTheDocument();
    expect(within(lanzados).queryByText("Skybound Odyssey")).not.toBeInTheDocument();
  });

  it("ordena cronológicamente de forma ascendente", async () => {
    catalogoConFechas([fechaRelativa(30), fechaRelativa(5), fechaRelativa(10)]);

    renderHome(<UpcomingReleasesPage />);

    const proximos = await screen.findByRole("region", {
      name: "Más lanzamientos",
    });
    expect(
      within(proximos)
        .getAllByRole("link")
        .map((enlace) => enlace.getAttribute("aria-label")),
    ).toEqual(["Ver detalle de Chrono Forge", "Ver detalle de Neon Drift"]);
  });

  it("muestra la vista vacía si no hay fechas futuras válidas", async () => {
    catalogoConFechas([fechaRelativa(-1), "no-es-fecha", null]);

    renderHome(<UpcomingReleasesPage />);

    expect(
      await screen.findByRole("heading", { name: "No hay próximos lanzamientos" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explorar el catálogo" })).toHaveAttribute(
      "href",
      routes.catalog,
    );
  });

  it("muestra el error del catálogo y permite reintentar", async () => {
    server.use(
      http.get("*/api/v1/catalogo/videojuegos/", () =>
        HttpResponse.json({ success: false }, { status: 500 }),
      ),
    );

    renderHome(<UpcomingReleasesPage />);

    expect(
      await screen.findByRole("heading", {
        name: "No se pudieron cargar los lanzamientos",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("registra la ruta pública /proximos-lanzamientos", async () => {
    catalogoConFechas([fechaRelativa(3), fechaRelativa(8)]);

    renderHome(<AnimatedRoutes />, [routes.upcoming]);

    expect(
      await screen.findByRole(
        "heading",
        { level: 1, name: "Próximos lanzamientos" },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
  });
});
