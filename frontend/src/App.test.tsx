import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";

import { App } from "./App";
import { videojuegosApi } from "./test/handlers";

afterEach(() => window.history.replaceState(null, "", "/"));

it("abre la ficha desde la ruta pública con todos los providers de la aplicación", async () => {
  const juego = videojuegosApi[0];
  window.history.replaceState(null, "", `/#/productos/${juego.id}`);
  render(<App />);

  expect(await screen.findByRole("heading", { name: juego.titulo })).toBeVisible();
  expect(screen.getByRole("button", { name: "Comprar ahora" })).toBeEnabled();

  await userEvent.click(screen.getByRole("link", { name: "Saltar al contenido" }));
  expect(document.getElementById("main-content")).toHaveFocus();
  expect(window.location.hash).toBe(`#/productos/${juego.id}`);
});
