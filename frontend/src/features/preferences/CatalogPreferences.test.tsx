import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { CatalogPage } from "../catalog/pages/CatalogPage";
import { renderHome } from "../../test/renderHome";
import { PREFERENCES_STORAGE_KEY } from "./storage";

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="url">{location.search}</p>;
}

function renderCatalogo(entrada = "/catalogo") {
  return renderHome(
    <>
      <LocationProbe />
      <CatalogPage />
    </>,
    [entrada],
  );
}

function guardarContexto(extra: Record<string, unknown>) {
  localStorage.setItem(
    PREFERENCES_STORAGE_KEY,
    JSON.stringify({ version: 1, ...extra }),
  );
}

function filtrosGuardados(): Record<string, unknown> | null {
  const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
  if (!raw) return null;
  return (JSON.parse(raw) as { filtros?: Record<string, unknown> }).filtros ?? null;
}

describe("catálogo con preferencias", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("restaura los filtros guardados cuando la URL no trae ninguno", async () => {
    guardarContexto({
      filtros: {
        q: "",
        categoria: "1",
        genero: "todas",
        plataforma: "todas",
        ordering: "-creado_en",
      },
    });

    renderCatalogo();

    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("categoria=1"),
    );
  });

  it("no pisa la URL si ya trae filtros", async () => {
    guardarContexto({
      filtros: {
        q: "",
        categoria: "1",
        genero: "todas",
        plataforma: "todas",
        ordering: "-creado_en",
      },
    });

    renderCatalogo("/catalogo?q=neon");

    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("q=neon"),
    );
    expect(screen.getByTestId("url")).not.toHaveTextContent("categoria=1");
  });

  it("guarda los filtros aplicados desde la URL", async () => {
    renderCatalogo("/catalogo?q=rpg&categoria=2");

    await waitFor(() =>
      expect(filtrosGuardados()).toMatchObject({ q: "rpg", categoria: "2" }),
    );
  });

  it("muestra y aplica las búsquedas recientes", async () => {
    const user = userEvent.setup();
    guardarContexto({ busquedas: ["Acción", "rpg"] });

    renderCatalogo();

    const grupo = await screen.findByRole("group", { name: "Búsquedas recientes" });
    await user.click(within(grupo).getByRole("button", { name: "rpg" }));

    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("q=rpg"),
    );
  });
});
