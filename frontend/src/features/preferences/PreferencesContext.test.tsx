import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANON_COOKIE_NAME, METRICS_CONSENT_KEY, readAnonId } from "./consent";
import { PreferencesProvider, usePreferences } from "./PreferencesContext";
import { PREFERENCES_STORAGE_KEY } from "./storage";

function Probe() {
  const {
    context,
    consent,
    registrarRuta,
    registrarBusqueda,
    guardarFiltros,
    registrarVisita,
    limpiarContexto,
    decidirConsentimiento,
  } = usePreferences();

  return (
    <div>
      <span data-testid="ruta">{context.ultimaRuta ?? ""}</span>
      <span data-testid="busquedas">{context.busquedas.join(",")}</span>
      <span data-testid="recientes">{context.recientes.join(",")}</span>
      <span data-testid="consent">{consent ?? ""}</span>
      <button type="button" onClick={() => registrarRuta("/catalogo")}>
        ruta
      </button>
      <button type="button" onClick={() => registrarBusqueda("RPG")}>
        buscar
      </button>
      <button type="button" onClick={() => registrarVisita(7)}>
        visita
      </button>
      <button
        type="button"
        onClick={() =>
          guardarFiltros({
            q: "rpg",
            categoria: "todas",
            genero: "todas",
            plataforma: "todas",
            ordering: "-id",
          })
        }
      >
        filtros
      </button>
      <button type="button" onClick={() => decidirConsentimiento("granted")}>
        aceptar
      </button>
      <button type="button" onClick={() => decidirConsentimiento("denied")}>
        rechazar
      </button>
      <button type="button" onClick={limpiarContexto}>
        limpiar
      </button>
    </div>
  );
}

function renderProbe() {
  return render(
    <PreferencesProvider>
      <Probe />
    </PreferencesProvider>,
  );
}

function limpiarCookies() {
  for (const parte of document.cookie.split(";")) {
    const nombre = parte.split("=")[0]?.trim();
    if (nombre) document.cookie = `${nombre}=; path=/; max-age=0`;
  }
}

function guardados(): Record<string, unknown> {
  return JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? "{}") as Record<
    string,
    unknown
  >;
}

describe("PreferencesProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    limpiarCookies();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("restaura el contexto guardado", () => {
    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        ultimaRuta: "/productos",
        busquedas: ["rpg"],
        recientes: ["2"],
        filtros: null,
      }),
    );
    renderProbe();

    expect(screen.getByTestId("ruta")).toHaveTextContent("/productos");
    expect(screen.getByTestId("busquedas")).toHaveTextContent("rpg");
    expect(screen.getByTestId("recientes")).toHaveTextContent("2");
  });

  it("registra ruta, búsqueda, visita y filtros y los persiste", async () => {
    const user = userEvent.setup();
    renderProbe();

    await user.click(screen.getByRole("button", { name: "ruta" }));
    await user.click(screen.getByRole("button", { name: "buscar" }));
    await user.click(screen.getByRole("button", { name: "visita" }));
    await user.click(screen.getByRole("button", { name: "filtros" }));

    expect(screen.getByTestId("ruta")).toHaveTextContent("/catalogo");
    expect(screen.getByTestId("busquedas")).toHaveTextContent("RPG");
    expect(screen.getByTestId("recientes")).toHaveTextContent("7");

    await waitFor(() => {
      const persistido = guardados();
      expect(persistido.ultimaRuta).toBe("/catalogo");
      expect(persistido.busquedas).toEqual(["RPG"]);
      expect(persistido.recientes).toEqual(["7"]);
      expect(persistido.filtros).toMatchObject({ q: "rpg", ordering: "-id" });
    });
  });

  it("aceptar crea la cookie anónima y rechazar la elimina", async () => {
    const user = userEvent.setup();
    renderProbe();

    expect(readAnonId()).toBeNull();

    await user.click(screen.getByRole("button", { name: "aceptar" }));

    expect(localStorage.getItem(METRICS_CONSENT_KEY)).toBe("granted");
    expect(readAnonId()).toMatch(/^[a-f0-9]{32}$/);

    await user.click(screen.getByRole("button", { name: "rechazar" }));

    expect(localStorage.getItem(METRICS_CONSENT_KEY)).toBe("denied");
    expect(readAnonId()).toBeNull();
  });

  it("conserva la cookie anónima existente si ya dio su consentimiento", () => {
    const existente = "a".repeat(32);
    localStorage.setItem(METRICS_CONSENT_KEY, "granted");
    document.cookie = `${ANON_COOKIE_NAME}=${existente}; path=/`;
    renderProbe();

    expect(readAnonId()).toBe(existente);
  });

  it("limpia el contexto guardado", async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ version: 1, ultimaRuta: "/catalogo", recientes: ["1"] }),
    );
    renderProbe();

    await user.click(screen.getByRole("button", { name: "limpiar" }));

    expect(screen.getByTestId("ruta")).toBeEmptyDOMElement();
    await waitFor(() => expect(guardados().ultimaRuta).toBeNull());
  });

  it("sigue funcionando con el almacenamiento bloqueado", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    const user = userEvent.setup();
    renderProbe();

    expect(screen.getByTestId("ruta")).toBeEmptyDOMElement();

    await user.click(screen.getByRole("button", { name: "ruta" }));

    expect(screen.getByTestId("ruta")).toHaveTextContent("/catalogo");
  });
});
