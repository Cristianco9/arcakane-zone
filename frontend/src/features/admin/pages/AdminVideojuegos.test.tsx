import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { server } from "../../../test/server";
import { AuthProvider } from "../../auth/AuthContext";
import { AdminVideojuegosPage } from "./AdminVideojuegosPage";

const categoria = { id: 1, nombre: "Acción", descripcion: "", activo: true };
const genero = { id: 2, nombre: "Metroidvania", descripcion: "", activo: true };
const plataforma = { id: 3, nombre: "PC", descripcion: "", activo: true };
const publicado = { codigo: "publicado", nombre: "Publicado", descripcion: "" };
const borrador = { codigo: "borrador", nombre: "Borrador", descripcion: "" };

const juego = {
  id: 10,
  titulo: "Hollow Knight",
  desarrollador: "Team Cherry",
  descripcion: "Metroidvania de insectos.",
  portada: "",
  imagen_url: "https://cdn.example.com/hollow-knight.jpg",
  fecha_lanzamiento: "2017-02-24",
  categorias: [1],
  generos: [2],
  categoria_nombre: "Acción",
  genero_nombre: "Metroidvania",
  activo: true,
  ofertas: [
    {
      id: 100,
      plataforma: 3,
      plataforma_nombre: "PC",
      sku: "HK-PC",
      precio_vigente: "50000.00",
      stock: 4,
      estado_publicacion: "publicado",
      disponible: true,
    },
  ],
};

const reporte = {
  resultados: [
    {
      id: 100,
      stock: 4,
      videojuego: { id: 10, titulo: "Hollow Knight", activo: true },
    },
  ],
  resumen: { filtros: {}, categorias: 1, generos: 1, plataformas: 1 },
};

const listURL = "*/api/v1/catalogo/videojuegos/";
const integralURL = "*/api/v1/catalogo/videojuegos/registro-integral/";
const detalleURL = "*/api/v1/catalogo/videojuegos/10/";
const ofertasURL = "*/api/v1/catalogo/ofertas/";
const ofertaDetalleURL = "*/api/v1/catalogo/ofertas/100/";

function pagina<T>(data: T[], page = 1, total_pages = 1) {
  return HttpResponse.json({
    success: true,
    data,
    pagination: { count: data.length, page, total_pages },
  });
}

function exito<T>(data: T, status = 200) {
  return HttpResponse.json({ success: true, data }, { status });
}

function fallo(status: number, message: string, details?: Record<string, unknown>) {
  return HttpResponse.json(
    { success: false, error: { message, details } },
    { status },
  );
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <AdminVideojuegosPage />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

async function abrirRegistro(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("heading", { name: "Hollow Knight" });
  await user.click(screen.getByRole("button", { name: "Registrar videojuego" }));
  await screen.findByRole("heading", { name: "Registrar videojuego" });
}

async function completarFicha(
  user: ReturnType<typeof userEvent.setup>,
  titulo = "Celeste",
) {
  await user.type(screen.getByLabelText("Título"), titulo);
  await user.click(screen.getByLabelText("Acción"));
  await user.click(screen.getByLabelText("Metroidvania"));
}

async function agregarOferta(
  user: ReturnType<typeof userEvent.setup>,
  { sku, precio, plataformaId = "3" }: { sku: string; precio: string; plataformaId?: string },
) {
  await user.click(screen.getByRole("button", { name: "Agregar oferta" }));
  await user.selectOptions(
    screen.getAllByLabelText("Plataforma").at(-1)!,
    plataformaId,
  );
  await user.type(screen.getAllByLabelText("SKU").at(-1)!, sku);
  await user.type(screen.getAllByLabelText("Precio vigente").at(-1)!, precio);
  const stock = screen.getAllByLabelText("Stock inicial").at(-1)!;
  await user.clear(stock);
  await user.type(stock, "5");
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    "arkanezone.auth.session",
    JSON.stringify({
      portal: "admin",
      token: "test",
      usuario: { id: 1, username: "admin", email: "admin@example.com" },
    }),
  );
  vi.spyOn(window, "confirm").mockReturnValue(true);
  server.use(
    http.get("*/api/v1/catalogo/categorias/", () => pagina([categoria])),
    http.get("*/api/v1/catalogo/generos/", () => pagina([genero])),
    http.get("*/api/v1/catalogo/plataformas/", () => pagina([plataforma])),
    http.get("*/api/v1/catalogo/estados-publicacion/", () =>
      pagina([publicado, borrador]),
    ),
    http.get("*/api/v1/reportes/videojuegos/", () => exito(reporte)),
    http.get(listURL, () => pagina([juego])),
  );
});

it("lista fichas y ofertas diferenciadas, y filtra por texto y catálogos", async () => {
  const consultas: URLSearchParams[] = [];
  server.use(
    http.get(listURL, ({ request }) => {
      consultas.push(new URL(request.url).searchParams);
      return pagina([juego]);
    }),
  );
  const user = renderPage();

  const card = (await screen.findByRole("heading", { name: "Hollow Knight" }))
    .closest("li")!;
  expect(
    within(card).getByText("Team Cherry · Lanzamiento 2017-02-24"),
  ).toBeVisible();
  expect(within(card).getByText("Acción")).toBeVisible();
  expect(within(card).getByText("Metroidvania")).toBeVisible();
  expect(within(card).getByText("HK-PC")).toBeVisible();
  expect(within(card).getByText(/50\.000/)).toBeVisible();
  expect(within(card).getByText("Ofertas por plataforma")).toBeVisible();

  await user.type(screen.getByLabelText(/Buscar videojuego/), "hollow");
  await user.click(screen.getByRole("button", { name: "Buscar" }));
  await user.selectOptions(screen.getByLabelText("Filtrar por categoría"), "1");
  await user.selectOptions(screen.getByLabelText("Filtrar por género"), "2");
  await user.selectOptions(screen.getByLabelText("Filtrar por estado"), "false");

  await waitFor(() => {
    expect(Object.fromEntries(consultas.at(-1)!)).toMatchObject({
      q: "hollow",
      categoria: "1",
      genero: "2",
      activo: "false",
      page: "1",
    });
  });
});

it("muestra el estado vacío cuando no hay videojuegos", async () => {
  server.use(http.get(listURL, () => pagina([])));
  renderPage();
  expect(await screen.findByText("No se encontraron videojuegos.")).toBeVisible();
});

it("registra la ficha y sus ofertas en una sola operación atómica", async () => {
  let enviado = false;
  let cuerpo: unknown;
  const creado = { ...juego, id: 11, titulo: "Celeste", ofertas: [] };
  server.use(
    http.post(integralURL, async ({ request }) => {
      enviado = true;
      cuerpo = await request.json();
      return exito(creado, 201);
    }),
    http.get(listURL, () => pagina([juego, creado])),
  );
  const user = renderPage();
  await abrirRegistro(user);

  await completarFicha(user);
  await agregarOferta(user, { sku: "CEL-PC", precio: "45000" });
  await user.click(screen.getByRole("button", { name: "Registrar videojuego" }));

  expect(await screen.findByText(/guardado correctamente/)).toBeVisible();
  expect(enviado).toBe(true);
  expect(cuerpo).toMatchObject({
    titulo: "Celeste",
    categorias: [1],
    generos: [2],
    activo: true,
    ofertas: [
      {
        plataforma: 3,
        sku: "CEL-PC",
        precio_vigente: "45000",
        stock: 5,
        estado_publicacion: "publicado",
      },
    ],
  });
});

it("omite las ofertas al registrar solo la ficha", async () => {
  let cuerpo: unknown;
  server.use(
    http.post(integralURL, async ({ request }) => {
      cuerpo = await request.json();
      return exito({ ...juego, id: 11, ofertas: [] }, 201);
    }),
  );
  const user = renderPage();
  await abrirRegistro(user);
  await completarFicha(user);
  await user.click(screen.getByRole("button", { name: "Registrar videojuego" }));

  expect(await screen.findByText(/guardado correctamente/)).toBeVisible();
  expect(cuerpo).toMatchObject({ titulo: "Celeste", categorias: [1], generos: [2] });
  expect(cuerpo).not.toHaveProperty("ofertas");
});

it("valida campos obligatorios y evita enviar el formulario incompleto", async () => {
  let enviado = false;
  server.use(
    http.post(integralURL, () => {
      enviado = true;
      return exito(juego, 201);
    }),
  );
  const user = renderPage();
  await abrirRegistro(user);

  await user.click(screen.getByRole("button", { name: "Registrar videojuego" }));

  expect(await screen.findByText("El título es obligatorio.")).toBeVisible();
  expect(
    screen.getByText("Selecciona al menos una categoría."),
  ).toBeVisible();
  expect(screen.getByText("Selecciona al menos un género.")).toBeVisible();
  expect(enviado).toBe(false);
});

it("agrega y quita ofertas dinámicas e impide repetir plataforma", async () => {
  let enviado = false;
  server.use(
    http.post(integralURL, async () => {
      enviado = true;
      return exito({ ...juego, id: 11, ofertas: [] }, 201);
    }),
  );
  const user = renderPage();
  await abrirRegistro(user);
  await completarFicha(user);

  await agregarOferta(user, { sku: "CEL-PC", precio: "45000" });
  await agregarOferta(user, { sku: "CEL-ALT", precio: "47000" });
  await user.click(screen.getByRole("button", { name: "Registrar videojuego" }));

  expect(
    await screen.findByText("No repitas la misma plataforma en dos ofertas."),
  ).toBeVisible();
  expect(enviado).toBe(false);

  await user.click(screen.getAllByRole("button", { name: "Quitar" })[0]);
  await user.click(screen.getByRole("button", { name: "Registrar videojuego" }));

  expect(await screen.findByText(/guardado correctamente/)).toBeVisible();
  expect(enviado).toBe(true);
});

it("muestra los errores de campo anidados devueltos por la API", async () => {
  server.use(
    http.post(integralURL, () =>
      fallo(400, "Datos de entrada inválidos.", {
        ofertas: [{ sku: ["Ya existe una oferta con ese SKU."] }],
      }),
    ),
  );
  const user = renderPage();
  await abrirRegistro(user);
  await completarFicha(user);
  await agregarOferta(user, { sku: "DUP-001", precio: "10000" });
  await user.click(screen.getByRole("button", { name: "Registrar videojuego" }));

  expect(
    await screen.findByText("Ya existe una oferta con ese SKU."),
  ).toBeVisible();
  expect(screen.getByLabelText("SKU")).toHaveAttribute("aria-invalid", "true");
});

it("informa cuando la sesión no puede registrar videojuegos", async () => {
  server.use(
    http.post(integralURL, () =>
      fallo(403, "Se requiere rol de administrador."),
    ),
  );
  const user = renderPage();
  await abrirRegistro(user);
  await completarFicha(user);
  await user.click(screen.getByRole("button", { name: "Registrar videojuego" }));

  expect(
    await screen.findByText("Se requiere rol de administrador."),
  ).toBeVisible();
});

it("edita la ficha del videojuego y confirma el resumen antes de guardar", async () => {
  let cuerpo: unknown;
  server.use(
    http.patch(detalleURL, async ({ request }) => {
      cuerpo = await request.json();
      return exito({ ...juego, titulo: "Hollow Knight: Voidheart" });
    }),
  );
  const user = renderPage();
  await screen.findByRole("heading", { name: "Hollow Knight" });
  await user.click(screen.getByRole("button", { name: "Editar videojuego" }));

  const titulo = await screen.findByLabelText("Título");
  expect(titulo).toHaveValue("Hollow Knight");
  await user.clear(titulo);
  await user.type(titulo, "Hollow Knight: Voidheart");
  await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

  expect(await screen.findByText(/guardado correctamente/)).toBeVisible();
  expect(window.confirm).toHaveBeenCalled();
  expect(cuerpo).toMatchObject({
    titulo: "Hollow Knight: Voidheart",
    categorias: [1],
    generos: [2],
  });
});

it("agrega una oferta a un título existente y la envía al endpoint de ofertas", async () => {
  let cuerpo: unknown;
  server.use(
    http.post(ofertasURL, async ({ request }) => {
      cuerpo = await request.json();
      return exito(
        { ...juego.ofertas[0], id: 101, plataforma: 3, sku: "HK-SWITCH" },
        201,
      );
    }),
  );
  const user = renderPage();
  await screen.findByRole("heading", { name: "Hollow Knight" });
  await user.click(screen.getByRole("button", { name: "Agregar oferta" }));

  await screen.findByRole("heading", { name: "Agregar oferta a Hollow Knight" });
  await user.selectOptions(screen.getByLabelText("Plataforma"), "3");
  await user.type(screen.getByLabelText("SKU"), "HK-SWITCH");
  await user.type(screen.getByLabelText("Precio vigente"), "60000");
  await user.click(screen.getByRole("button", { name: "Agregar oferta" }));

  expect(await screen.findByText("Oferta guardada correctamente.")).toBeVisible();
  expect(cuerpo).toMatchObject({
    videojuego: 10,
    plataforma: 3,
    sku: "HK-SWITCH",
    precio_vigente: "60000",
    stock: 0,
    estado_publicacion: "publicado",
  });
});

it("edita una oferta desde la ficha del título", async () => {
  let cuerpo: unknown;
  server.use(
    http.patch(ofertaDetalleURL, async ({ request }) => {
      cuerpo = await request.json();
      return exito({ ...juego.ofertas[0], stock: 9 });
    }),
  );
  const user = renderPage();
  await screen.findByRole("heading", { name: "Hollow Knight" });
  await user.click(screen.getByRole("button", { name: "Editar oferta" }));

  await screen.findByRole("heading", { name: "Editar oferta" });
  const stock = screen.getByLabelText("Stock inicial");
  expect(stock).toHaveValue(4);
  await user.clear(stock);
  await user.type(stock, "9");
  await user.click(screen.getByRole("button", { name: "Guardar oferta" }));

  expect(await screen.findByText("Oferta guardada correctamente.")).toBeVisible();
  expect(cuerpo).toMatchObject({ plataforma: 3, sku: "HK-PC", stock: 9 });
});
