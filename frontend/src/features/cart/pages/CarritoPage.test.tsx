import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { SiteHeader } from "../../../components/layout/SiteHeader";
import { server } from "../../../test/server";
import { AuthProvider } from "../../auth/AuthContext";
import { ThemeProvider } from "../../theme/ThemeContext";
import { CartProvider } from "../index";
import { CarritoPage } from "./CarritoPage";

const API = "*/api/v1";
const SESSION_KEY = "arkanezone.auth.session";

interface LineaOptions {
  id: number;
  title: string;
  platform: string;
  sku: string;
  price: string;
  quantity: number;
  stock?: number;
  available?: boolean;
  reason?: string | null;
  cover?: string | null;
}

function linea({
  id,
  title,
  platform,
  sku,
  price,
  quantity,
  stock = 10,
  available = true,
  reason = null,
  cover = null,
}: LineaOptions) {
  const subtotal = (Number(price) * quantity).toFixed(2);
  return {
    id,
    oferta: id + 100,
    oferta_detalle: {
      id: id + 100,
      videojuego: { id: String(id), titulo: title, imagen_url: cover },
      plataforma_nombre: platform,
      sku,
      precio_vigente: price,
      stock,
      estado_publicacion: "publicada",
    },
    cantidad: quantity,
    precio_unitario: price,
    titulo_snapshot: title,
    plataforma_snapshot: platform,
    subtotal,
    disponible: available,
    motivo_no_disponible: reason,
  };
}

type LineaApi = ReturnType<typeof linea>;
type AdvertenciaApi = Record<string, unknown>;

function respuestaCarrito(
  lineas: LineaApi[],
  advertencias: AdvertenciaApi[] = [],
) {
  const total = lineas.reduce(
    (suma, item) => suma + Number(item.precio_unitario) * item.cantidad,
    0,
  );
  const totalItems = lineas.reduce((suma, item) => suma + item.cantidad, 0);

  return {
    success: true,
    data: {
      id: lineas.length > 0 ? 1 : null,
      estado: "pendiente",
      total: total.toFixed(2),
      total_items: totalItems,
      detalles: lineas,
      advertencias,
    },
  };
}

function guardarSesion(): void {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      token: "token-de-prueba",
      usuario: {
        id: 1,
        username: "ana",
        email: "ana@arcakane.test",
        first_name: "Ana",
        last_name: "Pérez",
      },
    }),
  );
}

function renderCarrito() {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={["/carrito"]}>
            <SiteHeader />
            <Routes>
              <Route path="/carrito" element={<CarritoPage />} />
              <Route path="/checkout" element={<p>Checkout de prueba</p>} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe("CarritoPage", () => {
  beforeEach(() => {
    localStorage.clear();
    guardarSesion();
    document.documentElement.dataset.theme = "dark";
  });

  it("muestra las líneas, los totales y las advertencias de la API", async () => {
    const lineas = [
      linea({
        id: 1,
        title: "Neon Drift",
        platform: "PC",
        sku: "NEON-PC",
        price: "89000.00",
        quantity: 1,
        stock: 5,
        cover: "/covers/neon.jpg",
      }),
      linea({
        id: 2,
        title: "Aether Run",
        platform: "PS5",
        sku: "AETHER-PS5",
        price: "89000.00",
        quantity: 1,
        stock: 3,
      }),
    ];
    const advertencias = [
      {
        codigo: "sin_stock",
        detalle_id: 2,
        titulo: "Aether Run",
        plataforma: "PS5",
        cantidad: 1,
        stock: 0,
        mensaje: "Aether Run: stock insuficiente (quedan 0).",
      },
    ];

    server.use(
      http.get(`${API}/carrito/`, () =>
        HttpResponse.json(respuestaCarrito(lineas, advertencias)),
      ),
    );

    renderCarrito();

    expect(
      await screen.findByRole("heading", { name: /Mi carrito/ }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Neon Drift")).toBeInTheDocument();
    expect(screen.getByText("Aether Run")).toBeInTheDocument();
    expect(screen.getByText(/SKU: NEON-PC/)).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Portada de Neon Drift" }),
    ).toHaveAttribute("src", "/covers/neon.jpg");
    expect(screen.getByText("Subtotal")).toBeInTheDocument();
    expect(screen.getByText("Impuestos")).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getAllByText("$178.000,00")).toHaveLength(2);
    expect(screen.getByText("$0,00")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Revisa tu carrito antes de pagar" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Aether Run: stock insuficiente/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Ver carrito \(2 artículos\)/i }),
    ).toBeInTheDocument();
  });

  it("actualiza la cantidad con PATCH y sincroniza el contador", async () => {
    const user = userEvent.setup();
    let cantidad = 1;
    let cuerpo: unknown;

    const construirLinea = () =>
      linea({
        id: 1,
        title: "Neon Drift",
        platform: "PC",
        sku: "NEON-PC",
        price: "89000.00",
        quantity: cantidad,
        stock: 5,
      });

    server.use(
      http.get(`${API}/carrito/`, () =>
        HttpResponse.json(respuestaCarrito([construirLinea()])),
      ),
      http.patch(`${API}/carrito/items/1/`, async ({ request }) => {
        cuerpo = await request.json();
        const datos = cuerpo as { cantidad?: number };
        cantidad = datos.cantidad ?? cantidad;
        return HttpResponse.json({
          success: true,
          data: construirLinea(),
        });
      }),
    );

    renderCarrito();

    const grupo = await screen.findByRole("group", {
      name: "Cantidad de Neon Drift",
    });
    expect(within(grupo).getByText("1")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Ver carrito \(1 artículo\)/i }),
    ).toBeInTheDocument();

    await user.click(
      within(grupo).getByRole("button", {
        name: "Añadir una unidad de Neon Drift",
      }),
    );

    expect(cuerpo).toEqual({ cantidad: 2 });
    await waitFor(() => {
      const actualizado = screen.getByRole("group", {
        name: "Cantidad de Neon Drift",
      });
      expect(within(actualizado).getByText("2")).toBeInTheDocument();
    });
    expect(
      screen.getByRole("link", { name: /Ver carrito \(2 artículos\)/i }),
    ).toBeInTheDocument();
    const resumen = screen.getByRole("complementary", {
      name: "Resumen del pedido",
    });
    expect(within(resumen).getAllByText("$178.000,00")).toHaveLength(2);
  });

  it("revierte la cantidad y muestra el mensaje de conflicto del backend", async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API}/carrito/`, () =>
        HttpResponse.json(
          respuestaCarrito([
            linea({
              id: 1,
              title: "Neon Drift",
              platform: "PC",
              sku: "NEON-PC",
              price: "89000.00",
              quantity: 1,
              stock: 5,
            }),
          ]),
        ),
      ),
      http.patch(`${API}/carrito/items/1/`, () =>
        HttpResponse.json(
          {
            success: false,
            error: {
              code: "conflicto",
              message: "Stock insuficiente. Máximo disponible: 1.",
            },
          },
          { status: 409 },
        ),
      ),
    );

    renderCarrito();

    const grupo = await screen.findByRole("group", {
      name: "Cantidad de Neon Drift",
    });
    await user.click(
      within(grupo).getByRole("button", {
        name: "Añadir una unidad de Neon Drift",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Stock insuficiente. Máximo disponible: 1.",
    );
    await waitFor(() => {
      const restaurado = screen.getByRole("group", {
        name: "Cantidad de Neon Drift",
      });
      expect(within(restaurado).getByText("1")).toBeInTheDocument();
    });
    expect(
      screen.getByRole("link", { name: /Ver carrito \(1 artículo\)/i }),
    ).toBeInTheDocument();
  });

  it("respeta el stock máximo y deshabilita el incremento", async () => {
    server.use(
      http.get(`${API}/carrito/`, () =>
        HttpResponse.json(
          respuestaCarrito([
            linea({
              id: 1,
              title: "Neon Drift",
              platform: "PC",
              sku: "NEON-PC",
              price: "89000.00",
              quantity: 2,
              stock: 2,
            }),
          ]),
        ),
      ),
    );

    renderCarrito();

    const grupo = await screen.findByRole("group", {
      name: "Cantidad de Neon Drift",
    });
    expect(
      within(grupo).getByRole("button", {
        name: "Añadir una unidad de Neon Drift",
      }),
    ).toBeDisabled();
    expect(screen.getByText(/Máximo en el carrito/i)).toBeInTheDocument();
  });

  it("quita una línea con DELETE y actualiza el resumen", async () => {
    const user = userEvent.setup();
    let lineas = [
      linea({
        id: 1,
        title: "Neon Drift",
        platform: "PC",
        sku: "NEON-PC",
        price: "89000.00",
        quantity: 1,
      }),
      linea({
        id: 2,
        title: "Aether Run",
        platform: "PS5",
        sku: "AETHER-PS5",
        price: "89000.00",
        quantity: 1,
      }),
    ];

    server.use(
      http.get(`${API}/carrito/`, () =>
        HttpResponse.json(respuestaCarrito(lineas)),
      ),
      http.delete(`${API}/carrito/items/1/`, () => {
        lineas = lineas.filter((item) => item.id !== 1);
        return HttpResponse.json({
          success: true,
          data: null,
          message: "Ítem eliminado.",
        });
      }),
    );

    renderCarrito();

    await screen.findByText("Neon Drift");
    await user.click(
      screen.getByRole("button", { name: "Quitar Neon Drift del carrito" }),
    );

    await waitFor(() => {
      expect(screen.queryByText("Neon Drift")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Aether Run")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Ver carrito \(1 artículo\)/i }),
    ).toBeInTheDocument();
    const resumen = screen.getByRole("complementary", {
      name: "Resumen del pedido",
    });
    expect(within(resumen).getAllByText("$89.000,00")).toHaveLength(2);
  });

  it("muestra el estado vacío y deshabilita la creación del pedido", async () => {
    server.use(
      http.get(`${API}/carrito/`, () =>
        HttpResponse.json(respuestaCarrito([])),
      ),
    );

    renderCarrito();

    expect(
      await screen.findByText("Tu carrito está vacío"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Crear pedido y pagar" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("link", { name: /Ver carrito \(0 artículos\)/i }),
    ).toBeInTheDocument();
  });

  it("navega al checkout cuando el carrito tiene productos", async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API}/carrito/`, () =>
        HttpResponse.json(
          respuestaCarrito([
            linea({
              id: 1,
              title: "Neon Drift",
              platform: "PC",
              sku: "NEON-PC",
              price: "89000.00",
              quantity: 1,
            }),
          ]),
        ),
      ),
    );

    renderCarrito();

    await screen.findByText("Neon Drift");
    const pagar = screen.getByRole("button", {
      name: "Crear pedido y pagar",
    });
    expect(pagar).toBeEnabled();

    await user.click(pagar);

    expect(await screen.findByText("Checkout de prueba")).toBeInTheDocument();
  });

  it("muestra el error de carga y permite reintentar", async () => {
    const user = userEvent.setup();
    let falla = true;

    server.use(
      http.get(`${API}/carrito/`, () => {
        if (falla) {
          return HttpResponse.json(
            {
              success: false,
              error: {
                code: "error_interno",
                message: "No se pudo cargar el carrito.",
              },
            },
            { status: 500 },
          );
        }
        return HttpResponse.json(
          respuestaCarrito([
            linea({
              id: 1,
              title: "Neon Drift",
              platform: "PC",
              sku: "NEON-PC",
              price: "89000.00",
              quantity: 1,
            }),
          ]),
        );
      }),
    );

    renderCarrito();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo cargar el carrito.",
    );

    falla = false;
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Neon Drift")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
