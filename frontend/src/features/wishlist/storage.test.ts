import { beforeEach, describe, expect, it } from "vitest";
import {
  WISHLIST_STORAGE_KEY,
  parseWishlist,
  readWishlist,
  writeWishlist,
} from "./storage";

describe("wishlist storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("usa una clave propia y guarda solo identificadores", () => {
    expect(WISHLIST_STORAGE_KEY).toBe("arkanezone.wishlist");
    expect(writeWishlist(["1", "7"])).toBe(true);
    expect(localStorage.getItem(WISHLIST_STORAGE_KEY)).toBe('["1","7"]');
    expect(readWishlist()).toEqual(["1", "7"]);
  });

  it("evita duplicados al guardar", () => {
    writeWishlist(["1", "1", "2", "2"]);
    expect(readWishlist()).toEqual(["1", "2"]);
  });

  it("devuelve una lista vacía con JSON corrupto", () => {
    expect(parseWishlist("{no-es-json")).toEqual([]);
    localStorage.setItem(WISHLIST_STORAGE_KEY, "no-es-json");
    expect(readWishlist()).toEqual([]);
  });

  it("descarta valores inesperados, vacíos y duplicados", () => {
    expect(
      parseWishlist(JSON.stringify(["1", 2, null, { id: 3 }, "1", "  ", "4"])),
    ).toEqual(["1", "4"]);
    expect(parseWishlist(JSON.stringify({ id: "1" }))).toEqual([]);
    expect(parseWishlist(null)).toEqual([]);
  });

  it("no bloquea la aplicación si el almacenamiento no está disponible", () => {
    const bloqueado = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    } as unknown as Storage;

    expect(readWishlist(bloqueado)).toEqual([]);
    expect(writeWishlist(["1"], bloqueado)).toBe(false);
    expect(readWishlist(null)).toEqual([]);
  });
});
