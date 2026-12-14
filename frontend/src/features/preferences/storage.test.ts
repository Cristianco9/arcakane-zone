import { beforeEach, describe, expect, it } from "vitest";
import {
  PREFERENCES_STORAGE_KEY,
  agregarBusqueda,
  agregarVisita,
  contextoVacio,
  parseContext,
  readContext,
  writeContext,
} from "./storage";

describe("preferences storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("usa una clave versionada y hace roundtrip", () => {
    const contexto = {
      ...contextoVacio(),
      ultimaRuta: "/catalogo",
      busquedas: ["rpg"],
      recientes: ["3"],
    };
    expect(writeContext(contexto)).toBe(true);
    expect(localStorage.getItem(PREFERENCES_STORAGE_KEY)).toContain(
      '"version":1',
    );
    expect(readContext()).toEqual(contexto);
  });

  it("descarta JSON corrupto o de versión desconocida", () => {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, "{no-es-json");
    expect(readContext()).toEqual(contextoVacio());

    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ version: 99, ultimaRuta: "/catalogo" }),
    );
    expect(readContext()).toEqual(contextoVacio());
  });

  it("solo acepta rutas internas", () => {
    for (const ruta of ["https://evil.example", "//evil.example", "catalogo", 42]) {
      expect(
        parseContext(JSON.stringify({ version: 1, ultimaRuta: ruta })).ultimaRuta,
      ).toBeNull();
    }
    expect(
      parseContext(JSON.stringify({ version: 1, ultimaRuta: "/productos/7" }))
        .ultimaRuta,
    ).toBe("/productos/7");
  });

  it("limpia listas: tipos inesperados, vacíos y duplicados", () => {
    const contexto = parseContext(
      JSON.stringify({
        version: 1,
        busquedas: ["RPG", "rpg", " ", 7, null, "Acción"],
        recientes: ["3", 3, "x", "-1", "12"],
      }),
    );
    expect(contexto.busquedas).toEqual(["RPG", "Acción"]);
    expect(contexto.recientes).toEqual(["3", "12"]);
  });

  it("valida los filtros guardados", () => {
    expect(
      parseContext(
        JSON.stringify({
          version: 1,
          filtros: {
            q: "rpg",
            categoria: "1",
            genero: "todas",
            plataforma: "todas",
            ordering: "-id",
          },
        }),
      ).filtros,
    ).toEqual({
      q: "rpg",
      categoria: "1",
      genero: "todas",
      plataforma: "todas",
      ordering: "-id",
    });

    expect(
      parseContext(JSON.stringify({ version: 1, filtros: { q: 5 } })).filtros,
    ).toBeNull();
  });

  it("agrega búsquedas e ids al inicio, sin duplicados y con límite", () => {
    let busquedas: string[] = [];
    for (const termino of ["a", "b", "c", "d", "e", "f"]) {
      busquedas = agregarBusqueda(busquedas, termino);
    }
    expect(busquedas).toHaveLength(5);
    expect(busquedas[0]).toBe("f");

    const movida = agregarBusqueda(busquedas, "C");
    expect(movida[0]).toBe("C");
    expect(movida).toHaveLength(5);
    expect(movida.filter((t) => t.toLowerCase() === "c")).toHaveLength(1);

    expect(agregarVisita(["1"], "1")).toEqual(["1"]);
    expect(agregarVisita(["1"], "2")).toEqual(["2", "1"]);
    expect(agregarVisita(["1"], "no-es-id")).toEqual(["1"]);
  });

  it("no rompe si el almacenamiento no está disponible", () => {
    const bloqueado = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    } as unknown as Storage;

    expect(readContext(bloqueado)).toEqual(contextoVacio());
    expect(writeContext(contextoVacio(), bloqueado)).toBe(false);
  });
});
