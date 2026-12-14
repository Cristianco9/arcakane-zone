import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { AnimatedRoutes } from "../../../app/AnimatedRoutes";
import { routes } from "../../../app/routes";
import { server } from "../../../test/server";
import { renderHome } from "../../../test/renderHome";
import { WishlistPage } from "./WishlistPage";
import { WISHLIST_STORAGE_KEY } from "../storage";

function guardarFavoritos(ids: readonly string[]) {
  localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(ids));
}

function leerFavoritos(): unknown {
  return JSON.parse(localStorage.getItem(WISHLIST_STORAGE_KEY) ?? "[]");
}

describe("WishlistPage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("muestra los datos reales del catálogo solo para los favoritos guardados", async () => {
    guardarFavoritos(["1", "3"]);
    renderHome(<WishlistPage />);

    expect(await screen.findByText("Neon Drift")).toBeInTheDocument();
    expect(screen.getByText("Chrono Forge")).toBeInTheDocument();
    expect(screen.queryByText("Guardians of Aurora")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("2 juegos guardados");
  });

  it("ignora identificadores que ya no existen sin borrarlos del almacenamiento", async () => {
    guardarFavoritos(["1", "999"]);
    renderHome(<WishlistPage />);

    expect(await screen.findByText("Neon Drift")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 juego guardado");
    expect(leerFavoritos()).toEqual(["1", "999"]);
  });

  it("quitar un favorito actualiza la interfaz y el almacenamiento al instante", async () => {
    const user = userEvent.setup();
    guardarFavoritos(["1", "3"]);
    renderHome(<WishlistPage />);

    await screen.findByText("Neon Drift");
    await user.click(
      screen.getByRole("button", { name: "Quitar Neon Drift de favoritos" }),
    );

    expect(screen.queryByText("Neon Drift")).not.toBeInTheDocument();
    expect(screen.getByText("Chrono Forge")).toBeInTheDocument();
    await waitFor(() => expect(leerFavoritos()).toEqual(["3"]));
  });

  it("muestra la vista vacía con acceso al catálogo", () => {
    renderHome(<WishlistPage />);

    expect(
      screen.getByRole("heading", { name: "Tu lista de deseos está vacía" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explorar el catálogo" })).toHaveAttribute(
      "href",
      routes.catalog,
    );
  });

  it("trata el almacenamiento corrupto como una lista vacía", () => {
    localStorage.setItem(WISHLIST_STORAGE_KEY, "{corrupto");
    renderHome(<WishlistPage />);

    expect(
      screen.getByRole("heading", { name: "Tu lista de deseos está vacía" }),
    ).toBeInTheDocument();
  });

  it("muestra un error recuperable si falla el catálogo", async () => {
    guardarFavoritos(["1"]);
    server.use(
      http.get("*/api/v1/catalogo/videojuegos/", () =>
        HttpResponse.json({ success: false }, { status: 500 }),
      ),
    );
    renderHome(<WishlistPage />);

    expect(
      await screen.findByRole("heading", {
        name: "No se pudieron cargar tus favoritos",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("muestra el error aunque fallen las categorías, no una carga infinita", async () => {
    guardarFavoritos(["1"]);
    server.use(
      http.get("*/api/v1/catalogo/categorias/", () =>
        HttpResponse.json({ success: false }, { status: 500 }),
      ),
    );
    renderHome(<WishlistPage />);

    expect(
      await screen.findByRole("heading", {
        name: "No se pudieron cargar tus favoritos",
      }),
    ).toBeInTheDocument();
  });

  it("registra la ruta pública /favoritos", async () => {
    renderHome(<AnimatedRoutes />, [routes.wishlist]);

    expect(
      await screen.findByRole(
        "heading",
        { level: 1, name: "Favoritos" },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
  });
});
