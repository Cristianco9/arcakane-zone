import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, expect, it } from "vitest";

import { App } from "./App";
import { videojuegosApi } from "./test/handlers";
import { server } from "./test/server";

afterEach(() => window.history.replaceState(null, "", "/"));

it("abre la ficha desde la ruta pública con todos los providers de la aplicación", async () => {
  const juego = videojuegosApi[0];
  server.use(
    http.get(`*/api/v1/catalogo/videojuegos/${juego.id}/`, () =>
      HttpResponse.json({ success: true, data: juego }),
    ),
  );
  window.history.replaceState(null, "", `/#/productos/${juego.id}`);
  render(<App />);

  expect(await screen.findByRole("heading", { name: juego.titulo })).toBeVisible();
  expect(screen.getByRole("button", { name: "Comprar ahora" })).toBeEnabled();
});
