import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WISHLIST_STORAGE_KEY } from "./storage";
import { WishlistProvider, useWishlist } from "./WishlistContext";

function Consumer({ id }: { id: string }) {
  const { count, has, toggle } = useWishlist();
  return (
    <div>
      <span data-testid="count">{count}</span>
      <button type="button" aria-pressed={has(id)} onClick={() => toggle(id)}>
        {has(id) ? `Quitar ${id}` : `Agregar ${id}`}
      </button>
    </div>
  );
}

function renderConsumidores() {
  return render(
    <WishlistProvider>
      <Consumer id="1" />
      <Consumer id="1" />
      <Consumer id="2" />
    </WishlistProvider>,
  );
}

function guardados(): unknown {
  return JSON.parse(localStorage.getItem(WISHLIST_STORAGE_KEY) ?? "[]");
}

describe("WishlistProvider", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("agrega, quita y persiste sin duplicados", async () => {
    const user = userEvent.setup();
    renderConsumidores();

    await user.click(screen.getAllByRole("button", { name: "Agregar 1" })[0]!);

    expect(screen.getAllByTestId("count")[0]!).toHaveTextContent("1");
    // Los dos controles del mismo id quedan sincronizados.
    expect(screen.getAllByRole("button", { name: "Quitar 1" })).toHaveLength(2);
    await waitFor(() => expect(guardados()).toEqual(["1"]));

    await user.click(screen.getAllByRole("button", { name: "Quitar 1" })[1]!);

    expect(screen.getAllByTestId("count")[0]!).toHaveTextContent("0");
    expect(screen.getAllByRole("button", { name: "Agregar 1" })).toHaveLength(2);
    await waitFor(() => expect(guardados()).toEqual([]));
  });

  it("recupera los favoritos guardados al iniciar", () => {
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(["2", "2"]));
    renderConsumidores();

    expect(screen.getAllByTestId("count")[0]!).toHaveTextContent("1");
    expect(screen.getByRole("button", { name: "Quitar 2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("tolera JSON corrupto en el almacenamiento", () => {
    localStorage.setItem(WISHLIST_STORAGE_KEY, "{{corrupto");
    renderConsumidores();

    expect(screen.getAllByTestId("count")[0]!).toHaveTextContent("0");
    expect(screen.getAllByRole("button", { name: "Agregar 1" })).toHaveLength(2);
  });

  it("sigue funcionando si localStorage está bloqueado", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    const user = userEvent.setup();
    renderConsumidores();

    expect(screen.getAllByTestId("count")[0]!).toHaveTextContent("0");

    await user.click(screen.getAllByRole("button", { name: "Agregar 1" })[0]!);

    expect(screen.getAllByTestId("count")[0]!).toHaveTextContent("1");
    expect(screen.getAllByRole("button", { name: "Quitar 1" })).toHaveLength(2);
  });

  it("se sincroniza cuando otra pestaña cambia la lista", () => {
    renderConsumidores();

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: WISHLIST_STORAGE_KEY,
          newValue: JSON.stringify(["2"]),
        }),
      );
    });

    expect(screen.getAllByTestId("count")[0]!).toHaveTextContent("1");
    expect(screen.getByRole("button", { name: "Quitar 2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("falla con un mensaje claro fuera del proveedor", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Consumer id="1" />)).toThrow(/WishlistProvider/);
    consoleError.mockRestore();
  });
});
