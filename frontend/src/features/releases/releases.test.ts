import { describe, expect, it } from "vitest";
import type { Product } from "../catalog/types";
import {
  classifyReleases,
  formatReleaseDate,
  isUpcoming,
  parseReleaseDate,
  tieneDetalle,
} from "./releases";

function producto(
  id: string,
  releaseDate: string,
  title = `Juego ${id}`,
): Product {
  return {
    id,
    title,
    description: "",
    longDescription: "",
    cover: "",
    gallery: [],
    releaseDate,
    category: { id: "1", name: "Acción", description: "" },
    genre: { id: "1", name: "RPG" },
    developer: "Estudio",
    featured: false,
    tags: [],
    features: [],
    offers: [],
  };
}

const HOY = new Date(2026, 4, 10); // 10 de mayo de 2026, hora local

describe("parseReleaseDate", () => {
  it("acepta fechas ISO y fechas con hora", () => {
    const esperada = Date.UTC(2026, 4, 10);
    expect(parseReleaseDate("2026-05-10")?.getTime()).toBe(esperada);
    expect(parseReleaseDate("2026-05-10T15:30:00Z")?.getTime()).toBe(esperada);
    expect(parseReleaseDate(" 2026-05-10 15:30:00 ")?.getTime()).toBe(esperada);
  });

  it("rechaza fechas inválidas, vacías o ambiguas", () => {
    for (const valor of [
      "",
      "   ",
      null,
      undefined,
      "no-es-fecha",
      "2026-13-01",
      "2026-02-30",
      "10/05/2026",
    ]) {
      expect(parseReleaseDate(valor)).toBeNull();
    }
  });
});

describe("isUpcoming", () => {
  it("solo considera próximo lo estrictamente posterior a hoy", () => {
    expect(isUpcoming(parseReleaseDate("2026-05-11")!, HOY)).toBe(true);
    expect(isUpcoming(parseReleaseDate("2026-05-10")!, HOY)).toBe(false);
    expect(isUpcoming(parseReleaseDate("2026-05-09")!, HOY)).toBe(false);
  });
});

describe("classifyReleases", () => {
  it("separa próximos y lanzados, ordena y cuenta los sin fecha", () => {
    const grupos = classifyReleases(
      [
        producto("1", "2026-06-01", "Futuro lejano"),
        producto("2", "2026-05-09", "Pasado"),
        producto("3", "2026-05-20", "Futuro cercano"),
        producto("4", ""),
        producto("5", "2026-02-30"),
        producto("6", "2026-05-10", "Hoy"),
      ],
      HOY,
    );

    expect(grupos.proximos.map((r) => r.product.title)).toEqual([
      "Futuro cercano",
      "Futuro lejano",
    ]);
    expect(grupos.proximos.every((r) => r.kind === "proximo")).toBe(true);
    expect(grupos.lanzados.map((r) => r.product.title)).toEqual(["Hoy", "Pasado"]);
    expect(grupos.lanzados.every((r) => r.kind === "lanzado")).toBe(true);
    expect(grupos.sinFecha).toBe(2);
  });

  it("desempata por título cuando la fecha coincide", () => {
    const grupos = classifyReleases(
      [
        producto("1", "2026-06-01", "Zeta"),
        producto("2", "2026-06-01", "Alfa"),
      ],
      HOY,
    );
    expect(grupos.proximos.map((r) => r.product.title)).toEqual(["Alfa", "Zeta"]);
  });

  it("no asume que un producto sin fecha sea un lanzamiento futuro", () => {
    const grupos = classifyReleases([producto("1", ""), producto("2", "x")], HOY);
    expect(grupos.proximos).toEqual([]);
    expect(grupos.lanzados).toEqual([]);
    expect(grupos.sinFecha).toBe(2);
  });
});

describe("utilidades", () => {
  it("formatea la fecha en español", () => {
    expect(formatReleaseDate(parseReleaseDate("2026-05-10")!)).toBe(
      "10 de mayo de 2026",
    );
  });

  it("solo hay detalle con un id utilizable", () => {
    expect(tieneDetalle(producto("1", "2026-05-10"))).toBe(true);
    expect(tieneDetalle(producto("  ", "2026-05-10"))).toBe(false);
  });
});
