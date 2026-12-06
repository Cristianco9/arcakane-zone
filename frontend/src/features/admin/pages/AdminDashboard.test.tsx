<<<<<<< HEAD
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { server } from "../../../test/server";
import { AuthProvider } from "../../auth/AuthContext";
import { AdminDashboardPage } from "./AdminDashboardPage";

const dashboardURL = "*/api/v1/reportes/dashboard/";
const ventasURL = "*/api/v1/reportes/ventas/";

function oferta(id: number, titulo: string, stock: number, plataforma: string) {
  return {
    id,
    stock,
    precio_vigente: "89000.00",
    sku: `SKU-${id}`,
    disponible: stock > 0,
    videojuego_titulo: titulo,
    plataforma_nombre: plataforma,
  };
}

const baseDashboard = {
  resumen: {
    total_ventas: "125500.00",
    num_ventas_confirmadas: 9,
    total_ventas_periodo: "125500.00",
    num_ventas_periodo: 4,
    num_pedidos_pagados: 2,
    num_pedidos_confirmados: 3,
    total_pedidos: 12,
    conteo_pendiente: 5,
    conteo_pagado: 2,
    conteo_confirmado: 3,
    conteo_cancelado: 2,
    umbral_bajo_stock: 5,
    desde: "2026-11-06",
    hasta: "2026-12-05",
    zona_horaria: "America/Bogota",
  },
  usuarios: { total: 1234, activos: 1200, inactivos: 34, nuevos_periodo: 12 },
  catalogo: {
    videojuegos_activos: 87,
    ofertas_publicadas: 240,
    ofertas_disponibles: 180,
    ofertas_agotadas: 10,
    ofertas_bajo_stock: 20,
    umbral_bajo_stock: 5,
  },
  agotados: [oferta(1, "Halo Infinite", 0, "Xbox")],
  bajo_stock: [oferta(2, "Zelda", 3, "Switch")],
  actividad_reciente: [
    {
      id: 9,
      actor_id: 1,
      accion: "catalogo.videojuego.actualizado",
      tipo_recurso: "catalogo.videojuego",
      recurso_id: "42",
      fecha_hora: "2026-12-04T15:30:00-05:00",
      resultado: "exito",
    },
  ],
};

function dashboardResponse(overrides: Record<string, unknown> = {}) {
  return HttpResponse.json({
    success: true,
    data: { ...baseDashboard, ...overrides },
  });
}

const venta = {
  id: 1,
  pedido: 10,
  cliente: "cliente",
  total: "125500.00",
  registrada_en: "2026-12-01T12:00:00Z",
  detalles: [
    {
      id: 1,
      cantidad: 2,
      precio_unitario: "62750.00",
      subtotal: "125500.00",
      titulo_snapshot: "Zelda",
      plataforma_snapshot: "Switch",
      oferta_detalle: {
        videojuego: {
          id: 5,
          titulo: "Zelda",
          categorias: [{ id: 1, nombre: "Aventura" }],
        },
      },
    },
  ],
};

function ventasResponse(resultados: unknown[] = [venta]) {
  return HttpResponse.json({
    success: true,
    data: {
      resultados,
      resumen: {
        total_periodo: "125500.00",
        cantidad_ventas: resultados.length,
        desde: null,
        hasta: null,
      },
    },
    pagination: {
      count: resultados.length,
      page: 1,
      page_size: 100,
      total_pages: 1,
      next: null,
      previous: null,
    },
  });
}

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter>
          <AdminDashboardPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

function card(label: string): HTMLElement {
  const labelElement = screen
    .getAllByText(label)
    .find((element) => element.tagName === "P");
  const root = labelElement?.parentElement;
  if (!(root instanceof HTMLElement)) throw new Error(`No se encontró la tarjeta ${label}`);
  return root;
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    "arkanezone.auth.session",
    JSON.stringify({
      portal: "admin",
      token: "test",
      usuario: { id: 1, username: "admin", email: "admin@example.com", rol_nombre: "administrador" },
    }),
  );
  vi.restoreAllMocks();
});

it("presenta indicadores globales y distingue videojuegos de ofertas", async () => {
  server.use(
    http.get(dashboardURL, () => dashboardResponse()),
    http.get(ventasURL, () => ventasResponse()),
  );
  open();

  await screen.findByText("catalogo.videojuego.actualizado");

  expect(card("Usuarios totales")).toHaveTextContent("1.234");
  expect(card("Usuarios totales")).toHaveTextContent("12 nuevos en el periodo");
  expect(card("Usuarios activos")).toHaveTextContent("1.200");
  expect(card("Usuarios inactivos")).toHaveTextContent("34");

  expect(card("Videojuegos activos")).toHaveTextContent("87");
  expect(card("Ofertas publicadas")).toHaveTextContent("240");
  expect(card("Ofertas disponibles")).toHaveTextContent("180");
  expect(card("Ofertas agotadas")).toHaveTextContent("10");
  expect(card("Ofertas con bajo stock")).toHaveTextContent("20");
  expect(card("Ofertas con bajo stock")).not.toHaveTextContent("87");
  expect(
    screen.getByText(/Los videojuegos se cuentan por título único; las ofertas se cuentan por plataforma/),
  ).toBeVisible();

  expect(card("Ventas confirmadas")).toHaveTextContent("9");
  expect(card("Pedidos pendientes")).toHaveTextContent("5");
  expect(card("Pedidos pagados")).toHaveTextContent("2");
  expect(card("Pedidos confirmados")).toHaveTextContent("3");
  expect(card("Pedidos cancelados")).toHaveTextContent("2");
});

it("muestra alertas de inventario y actividad reciente con enlaces a su sección", async () => {
  server.use(
    http.get(dashboardURL, () => dashboardResponse()),
    http.get(ventasURL, () => ventasResponse()),
  );
  open();

  await screen.findByText("Halo Infinite");
  expect(screen.getByText("Zelda")).toBeVisible();
  expect(screen.getByText("Xbox")).toBeVisible();
  expect(screen.getByText("Switch")).toBeVisible();
  expect(screen.getByText("0 en stock")).toBeVisible();

  expect(screen.getByText("catalogo.videojuego.actualizado")).toBeVisible();
  expect(screen.getByText(/catalogo\.videojuego #42/)).toBeVisible();
  expect(screen.getByText("Éxito")).toBeVisible();

  expect(card("Usuarios totales")).toHaveAttribute("href", "/admin/usuarios");
  expect(card("Videojuegos activos")).toHaveAttribute("href", "/admin/videojuegos");
  expect(card("Ofertas publicadas")).toHaveAttribute("href", "/admin/inventario");
  expect(card("Ventas confirmadas")).toHaveAttribute("href", "/admin/ventas");
  expect(screen.getByRole("link", { name: "Ver toda la actividad" })).toHaveAttribute(
    "href",
    "/admin/actividad",
  );
});

it("envía el periodo a dashboard y ventas, valida fechas y permite actualizar", async () => {
  const dashboardQueries: URLSearchParams[] = [];
  const ventasQueries: URLSearchParams[] = [];
  server.use(
    http.get(dashboardURL, ({ request }) => {
      dashboardQueries.push(new URL(request.url).searchParams);
      return dashboardResponse();
    }),
    http.get(ventasURL, ({ request }) => {
      ventasQueries.push(new URL(request.url).searchParams);
      return ventasResponse();
    }),
  );
  const user = open();
  await screen.findByText("Usuarios totales");
  await waitFor(() => expect(dashboardQueries.length).toBeGreaterThan(0));

  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-11-30" } });
  await user.click(screen.getByRole("button", { name: "Aplicar periodo" }));

  await waitFor(() => expect(dashboardQueries.at(-1)?.get("desde")).toBe("2026-11-01"));
  expect(dashboardQueries.at(-1)?.get("hasta")).toBe("2026-11-30");
  expect(ventasQueries.at(-1)?.get("desde")).toBe("2026-11-01");
  expect(ventasQueries.at(-1)?.get("hasta")).toBe("2026-11-30");

  const beforeRefresh = dashboardQueries.length;
  await user.click(screen.getByRole("button", { name: "Actualizar datos" }));
  await waitFor(() => expect(dashboardQueries.length).toBeGreaterThan(beforeRefresh));

  const beforeInvalid = dashboardQueries.length;
  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-10" } });
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-01" } });
  await user.click(screen.getByRole("button", { name: "Aplicar periodo" }));

  expect(
    screen.getByText("La fecha final debe ser igual o posterior a la fecha inicial."),
  ).toBeVisible();
  expect(dashboardQueries).toHaveLength(beforeInvalid);
});

it("mantiene los indicadores globales cuando falla el reporte de ventas", async () => {
  server.use(
    http.get(dashboardURL, () => dashboardResponse()),
    http.get(ventasURL, () =>
      HttpResponse.json(
        { success: false, error: { message: "Reporte de ventas no disponible." } },
        { status: 500 },
      ),
    ),
  );
  open();

  await screen.findByText(
    "No se pudieron cargar las ventas detalladas; los indicadores globales siguen disponibles.",
  );
  expect(card("Usuarios totales")).toHaveTextContent("1.234");
  expect(card("Videojuegos activos")).toHaveTextContent("87");
  expect(screen.getByText("Sin ventas para el periodo seleccionado.")).toBeVisible();
});

it("conserva las ventas detalladas cuando falla el dashboard", async () => {
  server.use(
    http.get(dashboardURL, () =>
      HttpResponse.json(
        { success: false, error: { message: "Dashboard no disponible." } },
        { status: 500 },
      ),
    ),
    http.get(ventasURL, () => ventasResponse()),
  );
  open();

  await screen.findByText(/No se pudieron cargar los indicadores globales/);
  expect(screen.getByText("Evolución de ventas")).toBeVisible();
  expect(screen.queryByText("Sin ventas para el periodo seleccionado.")).toBeNull();
  expect(screen.getByText("Actividad no disponible.")).toBeVisible();
});
=======
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { server } from "../../../test/server";
import { AuthProvider } from "../../auth/AuthContext";
import { AdminDashboardPage } from "./AdminDashboardPage";

const dashboardURL = "*/api/v1/reportes/dashboard/";
const ventasURL = "*/api/v1/reportes/ventas/";

function oferta(id: number, titulo: string, stock: number, plataforma: string) {
  return {
    id,
    stock,
    precio_vigente: "89000.00",
    sku: `SKU-${id}`,
    disponible: stock > 0,
    videojuego_titulo: titulo,
    plataforma_nombre: plataforma,
  };
}

const baseDashboard = {
  resumen: {
    total_ventas: "125500.00",
    num_ventas_confirmadas: 9,
    total_ventas_periodo: "125500.00",
    num_ventas_periodo: 4,
    num_pedidos_pagados: 2,
    num_pedidos_confirmados: 3,
    total_pedidos: 12,
    conteo_pendiente: 5,
    conteo_pagado: 2,
    conteo_confirmado: 3,
    conteo_cancelado: 2,
    umbral_bajo_stock: 5,
    desde: "2026-11-06",
    hasta: "2026-12-05",
    zona_horaria: "America/Bogota",
  },
  usuarios: { total: 1234, activos: 1200, inactivos: 34, nuevos_periodo: 12 },
  catalogo: {
    videojuegos_activos: 87,
    ofertas_publicadas: 240,
    ofertas_disponibles: 180,
    ofertas_agotadas: 10,
    ofertas_bajo_stock: 20,
    umbral_bajo_stock: 5,
  },
  agotados: [oferta(1, "Halo Infinite", 0, "Xbox")],
  bajo_stock: [oferta(2, "Zelda", 3, "Switch")],
  actividad_reciente: [
    {
      id: 9,
      actor_id: 1,
      accion: "catalogo.videojuego.actualizado",
      tipo_recurso: "catalogo.videojuego",
      recurso_id: "42",
      fecha_hora: "2026-12-04T15:30:00-05:00",
      resultado: "exito",
    },
  ],
};

function dashboardResponse(overrides: Record<string, unknown> = {}) {
  return HttpResponse.json({
    success: true,
    data: { ...baseDashboard, ...overrides },
  });
}

const venta = {
  id: 1,
  pedido: 10,
  cliente: "cliente",
  total: "125500.00",
  registrada_en: "2026-12-01T12:00:00Z",
  detalles: [
    {
      id: 1,
      cantidad: 2,
      precio_unitario: "62750.00",
      subtotal: "125500.00",
      titulo_snapshot: "Zelda",
      plataforma_snapshot: "Switch",
      oferta_detalle: {
        videojuego: {
          id: 5,
          titulo: "Zelda",
          categorias: [{ id: 1, nombre: "Aventura" }],
        },
      },
    },
  ],
};

function ventasResponse(resultados: unknown[] = [venta]) {
  return HttpResponse.json({
    success: true,
    data: {
      resultados,
      resumen: {
        total_periodo: "125500.00",
        cantidad_ventas: resultados.length,
        desde: null,
        hasta: null,
      },
    },
    pagination: {
      count: resultados.length,
      page: 1,
      page_size: 100,
      total_pages: 1,
      next: null,
      previous: null,
    },
  });
}

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter>
          <AdminDashboardPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

function card(label: string): HTMLElement {
  const labelElement = screen
    .getAllByText(label)
    .find((element) => element.tagName === "P");
  const root = labelElement?.parentElement;
  if (!(root instanceof HTMLElement)) throw new Error(`No se encontró la tarjeta ${label}`);
  return root;
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    "arkanezone.auth.session",
    JSON.stringify({
      portal: "admin",
      token: "test",
      usuario: { id: 1, username: "admin", email: "admin@example.com", rol_nombre: "administrador" },
    }),
  );
  vi.restoreAllMocks();
});

it("presenta indicadores globales y distingue videojuegos de ofertas", async () => {
  server.use(
    http.get(dashboardURL, () => dashboardResponse()),
    http.get(ventasURL, () => ventasResponse()),
  );
  open();

  await screen.findByText("catalogo.videojuego.actualizado");

  expect(card("Usuarios totales")).toHaveTextContent("1.234");
  expect(card("Usuarios totales")).toHaveTextContent("12 nuevos en el periodo");
  expect(card("Usuarios activos")).toHaveTextContent("1.200");
  expect(card("Usuarios inactivos")).toHaveTextContent("34");

  expect(card("Videojuegos activos")).toHaveTextContent("87");
  expect(card("Ofertas publicadas")).toHaveTextContent("240");
  expect(card("Ofertas disponibles")).toHaveTextContent("180");
  expect(card("Ofertas agotadas")).toHaveTextContent("10");
  expect(card("Ofertas con bajo stock")).toHaveTextContent("20");
  expect(card("Ofertas con bajo stock")).not.toHaveTextContent("87");
  expect(
    screen.getByText(/Los videojuegos se cuentan por título único; las ofertas se cuentan por plataforma/),
  ).toBeVisible();

  expect(card("Ventas confirmadas")).toHaveTextContent("9");
  expect(card("Pedidos pendientes")).toHaveTextContent("5");
  expect(card("Pedidos pagados")).toHaveTextContent("2");
  expect(card("Pedidos confirmados")).toHaveTextContent("3");
  expect(card("Pedidos cancelados")).toHaveTextContent("2");
});

it("muestra alertas de inventario y actividad reciente con enlaces a su sección", async () => {
  server.use(
    http.get(dashboardURL, () => dashboardResponse()),
    http.get(ventasURL, () => ventasResponse()),
  );
  open();

  await screen.findByText("Halo Infinite");
  expect(screen.getByText("Zelda")).toBeVisible();
  expect(screen.getByText("Xbox")).toBeVisible();
  expect(screen.getByText("Switch")).toBeVisible();
  expect(screen.getByText("0 en stock")).toBeVisible();

  expect(screen.getByText("catalogo.videojuego.actualizado")).toBeVisible();
  expect(screen.getByText(/catalogo\.videojuego #42/)).toBeVisible();
  expect(screen.getByText("Éxito")).toBeVisible();

  expect(card("Usuarios totales")).toHaveAttribute("href", "/admin/usuarios");
  expect(card("Videojuegos activos")).toHaveAttribute("href", "/admin/videojuegos");
  expect(card("Ofertas publicadas")).toHaveAttribute("href", "/admin/inventario");
  expect(card("Ventas confirmadas")).toHaveAttribute("href", "/admin/ventas");
  expect(screen.getByRole("link", { name: "Ver toda la actividad" })).toHaveAttribute(
    "href",
    "/admin/actividad",
  );
});

it("envía el periodo a dashboard y ventas, valida fechas y permite actualizar", async () => {
  const dashboardQueries: URLSearchParams[] = [];
  const ventasQueries: URLSearchParams[] = [];
  server.use(
    http.get(dashboardURL, ({ request }) => {
      dashboardQueries.push(new URL(request.url).searchParams);
      return dashboardResponse();
    }),
    http.get(ventasURL, ({ request }) => {
      ventasQueries.push(new URL(request.url).searchParams);
      return ventasResponse();
    }),
  );
  const user = open();
  await screen.findByText("Usuarios totales");
  await waitFor(() => expect(dashboardQueries.length).toBeGreaterThan(0));

  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-11-30" } });
  await user.click(screen.getByRole("button", { name: "Aplicar periodo" }));

  await waitFor(() => expect(dashboardQueries.at(-1)?.get("desde")).toBe("2026-11-01"));
  expect(dashboardQueries.at(-1)?.get("hasta")).toBe("2026-11-30");
  expect(ventasQueries.at(-1)?.get("desde")).toBe("2026-11-01");
  expect(ventasQueries.at(-1)?.get("hasta")).toBe("2026-11-30");

  const beforeRefresh = dashboardQueries.length;
  await user.click(screen.getByRole("button", { name: "Actualizar datos" }));
  await waitFor(() => expect(dashboardQueries.length).toBeGreaterThan(beforeRefresh));

  const beforeInvalid = dashboardQueries.length;
  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-10" } });
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-01" } });
  await user.click(screen.getByRole("button", { name: "Aplicar periodo" }));

  expect(
    screen.getByText("La fecha final debe ser igual o posterior a la fecha inicial."),
  ).toBeVisible();
  expect(dashboardQueries).toHaveLength(beforeInvalid);
});

it("mantiene los indicadores globales cuando falla el reporte de ventas", async () => {
  server.use(
    http.get(dashboardURL, () => dashboardResponse()),
    http.get(ventasURL, () =>
      HttpResponse.json(
        { success: false, error: { message: "Reporte de ventas no disponible." } },
        { status: 500 },
      ),
    ),
  );
  open();

  await screen.findByText(
    "No se pudieron cargar las ventas detalladas; los indicadores globales siguen disponibles.",
  );
  expect(card("Usuarios totales")).toHaveTextContent("1.234");
  expect(card("Videojuegos activos")).toHaveTextContent("87");
  expect(screen.getByText("Sin ventas para el periodo seleccionado.")).toBeVisible();
});

it("conserva las ventas detalladas cuando falla el dashboard", async () => {
  server.use(
    http.get(dashboardURL, () =>
      HttpResponse.json(
        { success: false, error: { message: "Dashboard no disponible." } },
        { status: 500 },
      ),
    ),
    http.get(ventasURL, () => ventasResponse()),
  );
  open();

  await screen.findByText(/No se pudieron cargar los indicadores globales/);
  expect(screen.getByText("Evolución de ventas")).toBeVisible();
  expect(screen.queryByText("Sin ventas para el periodo seleccionado.")).toBeNull();
  expect(screen.getByText("Actividad no disponible.")).toBeVisible();
});
>>>>>>> AZ-S3-FE-11-ampliar-dashboard-indicadores-globales-119
