import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { routes } from "../../../app/routes";
import { server } from "../../../test/server";
import { renderHome } from "../../../test/renderHome";
import { iniciarSesion } from "../../../test/session";
import { CarritoPage } from "./CarritoPage";

const API = "*/api/v1";

interface LineaApi {
  id: number;
  oferta: number;
  titulo_snapshot: string;
  plataforma_snapshot: string;
  precio_unitario: string;
  cantidad: number;
  disponible?: boolean;
  motivo_no_disponible?: string | null;
}

function lineaBase(overrides: Partial<LineaApi> = {}): LineaApi {
  return {
    id: 1,
    oferta: 10,
    titulo_snapshot: "Neon Drift",
    plataforma_snapshot: "PC",
    precio_unitario: "50000.00",
    cantidad: 2,
    disponible: true,
    motivo_no_disponible: null,
    ...overrides,
  };
}

function carritoApi(lineas: LineaApi[], overrides: Record<string, unknown> = {}) {
  const total = lineas.reduce(
    (suma, linea) => suma + Number(linea.precio_unitario) * linea.cantidad,
    0,
  );
  return {
    id: 5,
    estado: "pendiente",
    total: total.toFixed(2),
    total_items: lineas.reduce((suma, linea) => suma + linea.cantidad, 0),
    advertencias: [],
    detalles: lineas,
    ...overrides,
  };
}

function renderCarrito() {
  return renderHome(
    <Routes>
      <Route path={routes.cart} element={<CarritoPage />} />
      <Route path={`${routes.orders}/:id`} element={<p>Detalle destino</p>} />
      <Route path={routes.orders} element={<p>Listado destino</p>} />
      <Route path={routes.login} element={<p>Login destino</p>} />
    </Routes>,
    [routes.cart],
  );
}

let lineas: LineaApi[] = [];

describe("CarritoPage", () => {
  beforeEach(() => {
    localStorage.clear();
    lineas = [lineaBase()];
    server.use(
      http.get(`${API}/carrito/`, () =>
        HttpResponse.json({ success: true, data: carritoApi(lineas) }),
      ),
      http.patch(`${API}/carrito/items/:id/`, async ({ params, request }) => {
        const body = (await request.json()) as { cantidad: number };
        lineas = lineas
          .map((linea) =>
            String(linea.id) === String(params.id)
              ? { ...linea, cantidad: body.cantidad }
              : linea,
          )
          .filter((linea) => linea.cantidad > 0);
        return HttpResponse.json({ success: true, data: null });
      }),
      http.delete(`${API}/carrito/items/:id/`, ({ params }) => {
        lineas = lineas.filter((linea) => String(linea.id) !== String(params.id));
        return HttpResponse.json({ success: true, data: null });
      }),
    );
  });

  it("sin sesión invita a iniciar sesión", async () => {
    const user = userEvent.setup();
    renderCarrito();

    await user.click(screen.getByRole("link", { name: "Iniciar sesión" }));

    expect(screen.getByText("Login destino")).toBeInTheDocument();
  });

  it("muestra las líneas y el total del carrito", async () => {
    iniciarSesion();
    renderCarrito();

    expect(await screen.findByText("Neon Drift")).toBeInTheDocument();
    const grupo = screen.getByRole("group", { name: "Cantidad de Neon Drift" });
    expect(within(grupo).getByText("2")).toBeInTheDocument();
    expect(screen.getAllByText("$100.000").length).toBeGreaterThan(0);
  });

  it("aumenta la cantidad y actualiza el carrito", async () => {
    iniciarSesion();
    const user = userEvent.setup();
    renderCarrito();

    await screen.findByText("Neon Drift");
    await user.click(
      screen.getByRole("button", { name: "Agregar una unidad de Neon Drift" }),
    );

    await waitFor(() => {
      const grupo = screen.getByRole("group", { name: "Cantidad de Neon Drift" });
      expect(within(grupo).getByText("3")).toBeInTheDocument();
    });
    expect(screen.getAllByText("$150.000").length).toBeGreaterThan(0);
  });

  it("elimina una línea del carrito", async () => {
    iniciarSesion();
    const user = userEvent.setup();
    renderCarrito();

    await screen.findByText("Neon Drift");
    await user.click(
      screen.getByRole("button", { name: "Eliminar Neon Drift del carrito" }),
    );

    expect(await screen.findByText("Tu carrito está vacío.")).toBeInTheDocument();
  });

  it("confirma la compra y navega al detalle del pedido", async () => {
    iniciarSesion();
    const user = userEvent.setup();
    server.use(
      http.post(`${API}/carrito/confirmar/`, () =>
        HttpResponse.json(
          { success: true, data: { id: 42, estado: "confirmado" } },
          { status: 201 },
        ),
      ),
    );
    renderCarrito();

    await screen.findByText("Neon Drift");
    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));

    expect(await screen.findByText("Detalle destino")).toBeInTheDocument();
  });

  it("muestra el error del backend al confirmar y permite reintentar", async () => {
    iniciarSesion();
    const user = userEvent.setup();
    server.use(
      http.post(`${API}/carrito/confirmar/`, () =>
        HttpResponse.json(
          {
            success: false,
            error: {
              code: "conflicto",
              message: "Sin stock suficiente para 'Neon Drift'.",
            },
          },
          { status: 409 },
        ),
      ),
    );
    renderCarrito();

    await screen.findByText("Neon Drift");
    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Sin stock suficiente para 'Neon Drift'.",
    );
    expect(screen.getByRole("button", { name: "Confirmar compra" })).toBeEnabled();
    expect(screen.getByText("Neon Drift")).toBeInTheDocument();
  });

  it("no envía dos confirmaciones por doble clic", async () => {
    iniciarSesion();
    const user = userEvent.setup();
    let confirmaciones = 0;
    const pendiente: { resolver?: () => void } = {};
    server.use(
      http.post(`${API}/carrito/confirmar/`, async () => {
        confirmaciones += 1;
        await new Promise<void>((resolve) => {
          pendiente.resolver = resolve;
        });
        return HttpResponse.json(
          { success: true, data: { id: 42 } },
          { status: 201 },
        );
      }),
    );
    renderCarrito();

    await screen.findByText("Neon Drift");
    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));
    await waitFor(() => expect(confirmaciones).toBe(1));

    await user.click(screen.getByRole("button", { name: "Confirmando…" }));

    expect(confirmaciones).toBe(1);
    pendiente.resolver?.();
    expect(await screen.findByText("Detalle destino")).toBeInTheDocument();
  });

  it("bloquea la confirmación si hay productos no disponibles", async () => {
    iniciarSesion();
    lineas = [
      lineaBase({
        disponible: false,
        motivo_no_disponible: "La oferta fue retirada.",
      }),
    ];
    renderCarrito();

    expect(
      await screen.findByText("La oferta fue retirada."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar compra" })).toBeDisabled();
    expect(
      screen.getByText("Retira los productos no disponibles para confirmar."),
    ).toBeInTheDocument();
  });

  it("muestra las advertencias de revalidación del carrito", async () => {
    iniciarSesion();
    server.use(
      http.get(`${API}/carrito/`, () =>
        HttpResponse.json({
          success: true,
          data: carritoApi([lineaBase()], {
            advertencias: [
              { codigo: "precio", mensaje: "El precio de Neon Drift cambió." },
            ],
          }),
        }),
      ),
    );
    renderCarrito();

    expect(
      await screen.findByText("El precio de Neon Drift cambió."),
    ).toBeInTheDocument();
  });
});
