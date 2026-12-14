import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CatalogFiltersSidebar } from "./CatalogFiltersSidebar";
import { ALL_FILTER } from "../catalog";

const categories = [
  { id: "1", name: "Acción", description: "" },
  { id: "2", name: "Aventura", description: "" },
];
const genres = [{ id: "1", name: "Acción" }];
const platforms = ["PC", "PlayStation 5"];

describe("CatalogFiltersSidebar", () => {
  it("aplica solo los filtros seleccionados al pulsar Aplicar", async () => {
    const onApply = vi.fn();
    const user = userEvent.setup();
    render(
      <CatalogFiltersSidebar
        categories={categories}
        genres={genres}
        platforms={platforms}
        current={{ categoria: ALL_FILTER, genero: ALL_FILTER, plataforma: ALL_FILTER }}
        onApply={onApply}
        onClear={() => {}}
      />,
    );

    await user.click(screen.getByRole("radio", { name: /^Aventura$/i }));
    await user.click(screen.getByRole("button", { name: /aplicar filtros/i }));

    expect(onApply).toHaveBeenCalledWith({
      categoria: "2",
      genero: ALL_FILTER,
      plataforma: ALL_FILTER,
    });
  });

  it("limpiar dispara onClear", async () => {
    const onClear = vi.fn();
    const user = userEvent.setup();
    render(
      <CatalogFiltersSidebar
        categories={categories}
        genres={genres}
        platforms={platforms}
        current={{ categoria: "1", genero: ALL_FILTER, plataforma: ALL_FILTER }}
        onApply={() => {}}
        onClear={onClear}
      />,
    );
    await user.click(screen.getByRole("button", { name: /limpiar/i }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});