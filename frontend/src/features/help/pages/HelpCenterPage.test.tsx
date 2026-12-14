import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { AnimatedRoutes } from "../../../app/AnimatedRoutes";
import { routes } from "../../../app/routes";
import { renderHome } from "../../../test/renderHome";
import { HELP_CATEGORIES } from "../content";
import { HelpCenterPage } from "./HelpCenterPage";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[routes.help]}>
      <Routes>
        <Route path={routes.help} element={<HelpCenterPage />} />
        <Route path={routes.registro} element={<p>Destino registro</p>} />
        <Route path={routes.catalog} element={<p>Destino catálogo</p>} />
        <Route path={routes.products} element={<p>Destino productos</p>} />
        <Route path={routes.cart} element={<p>Destino carrito</p>} />
        <Route path={routes.login} element={<p>Destino inicio de sesión</p>} />
        <Route path={routes.perfil} element={<p>Destino perfil</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HelpCenterPage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("muestra el centro de ayuda con todas las categorías", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { level: 1, name: "Preguntas frecuentes" }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Buscar en las preguntas frecuentes"),
    ).toBeInTheDocument();

    for (const category of HELP_CATEGORIES) {
      expect(
        screen.getByRole("heading", { level: 2, name: category.label }),
      ).toBeInTheDocument();
    }

    expect(screen.getByRole("status")).toHaveTextContent(
      /preguntas encontradas/i,
    );
  });

  it("expande y contrae una respuesta con el teclado", async () => {
    const user = userEvent.setup();
    renderPage();

    const button = screen.getByRole("button", {
      name: /¿Cómo creo una cuenta\?/i,
    });
    expect(button).toHaveAttribute("aria-expanded", "false");

    const panelId = button.getAttribute("aria-controls");
    expect(panelId).not.toBeNull();
    const panel = document.getElementById(panelId ?? "");
    expect(panel).not.toBeNull();
    expect(panel).toHaveAttribute("hidden");

    button.focus();
    await user.keyboard("{Enter}");

    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(panel).not.toHaveAttribute("hidden");
    expect(
      within(panel as HTMLElement).getByText(/al menos 8 caracteres/i),
    ).toBeVisible();

    await user.keyboard("{Enter}");

    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(panel).toHaveAttribute("hidden");
  });

  it("busca por texto sin distinguir mayúsculas ni tildes", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(
      screen.getByLabelText("Buscar en las preguntas frecuentes"),
      "contrasena",
    );

    expect(
      screen.getByRole("button", { name: /¿Cómo inicio sesión\?/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: /¿Cómo agrego un juego al carrito\?/i,
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      /preguntas encontradas/i,
    );
  });

  it("combina el filtro por categoría con la búsqueda", async () => {
    const user = userEvent.setup();
    renderPage();

    const categoryButton = screen.getByRole("button", {
      name: "Catálogo y disponibilidad",
    });
    expect(categoryButton).toHaveAttribute("aria-pressed", "false");

    await user.click(categoryButton);
    expect(categoryButton).toHaveAttribute("aria-pressed", "true");

    await user.type(
      screen.getByLabelText("Buscar en las preguntas frecuentes"),
      "agotado",
    );

    expect(
      screen.getByRole("button", {
        name: /¿Cómo sé si un juego tiene stock\?/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /¿Cómo inicio sesión\?/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Cuenta y acceso" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Catálogo y disponibilidad",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "1 pregunta encontrada",
    );
  });

  it("muestra el estado vacío y permite limpiar los filtros", async () => {
    const user = userEvent.setup();
    renderPage();

    const search = screen.getByLabelText(
      "Buscar en las preguntas frecuentes",
    );
    await user.type(search, "zzzz-no-existe");

    expect(
      screen.getByRole("heading", { name: "Sin resultados" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/No encontramos preguntas para/i)).toBeInTheDocument();

    const clearButtons = screen.getAllByRole("button", {
      name: "Limpiar filtros",
    });
    await user.click(clearButtons[0]!);

    expect(search).toHaveValue("");
    expect(
      screen.getByRole("heading", { level: 2, name: "Cuenta y acceso" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Sin resultados" }),
    ).not.toBeInTheDocument();
  });

  it("navega a una ruta interna desde los enlaces útiles", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      screen.getByRole("link", { name: /Explorar catálogo/i }),
    );

    expect(screen.getByText("Destino catálogo")).toBeInTheDocument();
  });

  it("navega a una ruta interna desde una respuesta", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      screen.getByRole("button", { name: /¿Cómo creo una cuenta\?/i }),
    );
    await user.click(screen.getByRole("link", { name: "Crear una cuenta" }));

    expect(screen.getByText("Destino registro")).toBeInTheDocument();
  });

  it("registra la ruta pública /ayuda y permite la carga directa", async () => {
    renderHome(<AnimatedRoutes />, [routes.help]);

    expect(
      await screen.findByRole(
        "heading",
        { level: 1, name: "Preguntas frecuentes" },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
  });
});
