import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { handlers } from "../test/handlers";
import { escaparateHandler } from "../test/homeHandlers";
import { renderHome } from "../test/renderHome";
import { server } from "../test/server";
import { AnimatedRoutes } from "./AnimatedRoutes";

describe("AnimatedRoutes", () => {
  beforeEach(() => {
    server.resetHandlers(escaparateHandler(), ...handlers);
  });

  it("renderiza la home en '/' sin romper <Routes>", async () => {
    renderHome(<AnimatedRoutes />);

    // Regresión: si los hijos de <Routes> no son <Route> ni fragmentos,
    // React Router lanza un error en render y la app queda en blanco.
    const headings = await screen.findAllByRole(
      "heading",
      { level: 2 },
      { timeout: 5000 },
    );
    expect(headings.length).toBeGreaterThan(0);
  });
});
