import { fireEvent, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it } from "vitest";
import { COVER_FALLBACK } from "@/features/catalog/cover";
import { renderHome } from "@/test/renderHome";
import { server } from "@/test/server";
import { PedidosPage } from "./PedidosPage";

it("shows game covers in each order and falls back when the cover is missing or fails", async () => {
  const line = { plataforma_snapshot: "PC", cantidad: 2, precio_unitario: "2000.00", subtotal: "4000.00" };
  localStorage.setItem("arkanezone.auth.session", JSON.stringify({
    token: "customer-token",
    usuario: { id: 3, username: "customer", email: "customer@example.com" },
  }));
  server.use(http.get("*/api/v1/pedidos/", () => HttpResponse.json({
    success: true,
    data: [{
      id: 36, estado: "pagado", total: "12000.00", creado_en: "2026-12-11T14:00:00Z",
      detalles: [
        { ...line, id: 1, titulo_snapshot: "Aventura", oferta_detalle: { videojuego: { imagen_url: "/covers/aventura.jpg" } } },
        { ...line, id: 2, titulo_snapshot: "Exploración", oferta_detalle: { videojuego: { imagen_url: "", portada: "/media/portadas/exploracion.jpg" } } },
        { ...line, id: 3, titulo_snapshot: "Clásico" },
      ],
    }],
  })));
  renderHome(<PedidosPage />);

  const games = await screen.findByRole("list", { name: "Juegos del pedido #36" });
  const [first, second, third] = within(games).getAllByRole("listitem");
  const cover = within(first).getByRole("img", { name: "Portada de Aventura" });
  expect(cover).toHaveAttribute("src", "/covers/aventura.jpg");
  expect(within(first).getByText("PC")).toBeVisible();
  expect(within(first).getByText(/2 ×/)).toBeVisible();
  fireEvent.error(cover);
  expect(cover).toHaveAttribute("src", COVER_FALLBACK);
  expect(within(second).getByRole("img", { name: "Portada de Exploración" }))
    .toHaveAttribute("src", "/media/portadas/exploracion.jpg");
  expect(third.querySelector("img")).toHaveAttribute("src", COVER_FALLBACK);
  expect(screen.getByLabelText("Consultar factura del pedido #36")).toBeVisible();
});
