# Arcakane Zone — Frontend

Aplicación **Vite + React + TypeScript + Tailwind CSS**. El issue histórico menciona Next.js,
pero este repositorio usa Vite (issue AZ-S2-01); el stack Docker está construido sobre el
frontend real y el `Dockerfile` expone los targets `development` y `production`.

## Estructura

```text
frontend/
├── src/
│   ├── App.tsx           # Componente raíz
│   ├── main.tsx          # Punto de entrada
│   ├── index.css         # Estilos globales
│   ├── App.css
│   └── features/catalog/api.ts  # Consulta paginada y validada del catálogo
├── public/
├── Dockerfile            # targets: development y production
├── .dockerignore
├── nginx.conf.template   # Proxy /api y fallback SPA en producción
├── vite.config.ts        # Host, puerto y proxy hacia el backend
├── package.json
└── package-lock.json
```

## Docker

Desde la raíz del repositorio:

```bash
cp .env.example .env      # rellena los valores "replace-with-..."
docker compose up -d --build
```

- **Desarrollo:** Vite dev server en `FRONTEND_PORT` (por defecto `8080`), publicado en
  `FRONTEND_PUBLISHED_PORT` (por defecto `5173`). Usuario `node`, sin root.
- **Producción:** `npm run build` y Nginx en `FRONTEND_PORT`, con el prefijo `/api`
  conservado hacia el servicio `backend`.
- El proxy se construye con `BACKEND_HOST` y `BACKEND_PORT`, así que el navegador
  nunca usa `localhost:8000` para la API.

Producción:

```bash
docker compose -f compose.yaml -f compose.prod.yaml up -d --build
```

### Variables que consume

| Variable | Descripción |
|---|---|
| `FRONTEND_PORT` | Puerto interno del contenedor (Vite o Nginx). |
| `FRONTEND_PUBLISHED_PORT` | Puerto publicado en el host. |
| `VITE_API_BASE_URL` | Prefijo de la API en el navegador; por defecto `/api`. |
| `BACKEND_HOST` | Nombre del servicio backend en la red Docker (`backend`). |
| `BACKEND_PORT` | Puerto interno del backend (`8000`). |

Todas están declaradas en [`.env.example`](../.env.example). No hay valores sensibles
en el Compose ni en el Dockerfile.

## Conexión con la API

El frontend llama a rutas relativas bajo `/api/v1/...`:

```ts
const respuesta = await fetch("/api/v1/health/", { credentials: "omit" });
```

- Desarrollo: Vite reenvía `/api/v1/...` a `http://backend:8000/api/v1/...` y
  añade `X-Forwarded-Proto: https`, igual que hace Nginx en producción. Sin esa
  cabecera, un backend con `SECURE_SSL_REDIRECT=True` responde `301` hacia
  `https://backend:8000/...` y el navegador se queda cargando.
- Producción: Nginx hace lo mismo usando el nombre de servicio `backend`.
- El prefijo `/api` **no** se elimina: la API versionada vive en `/api/v1/`.
- El router de Django exige barra final: usa `/api/v1/catalogo/videojuegos/`,
  no `/api/v1/catalogo/videojuegos`.

El catálogo (inicio, catálogos, productos y detalle) ya no usa el arreglo de
demostración: `src/features/catalog/api.ts` consulta `categorias`, `plataformas` y
`videojuegos` con TanStack Query, recorre todas las páginas (`page_size=100`) y
valida cada respuesta con Zod antes de transformarla en `Product`. Por eso la
vista refleja los videojuegos sembrados en el backend y sus ofertas reales.
`mockData.ts` se conserva únicamente como fixture de los tests de selector y de
las respuestas simuladas con MSW.

Cada videojuego trae `imagen_url` y `desarrollador` desde la base de datos y se
muestra como portada y ficha en tarjetas, destacado y detalle. Las 140 portadas
reales están en `public/covers/reales` y se sirven desde `/covers/reales/`;
cada título tiene la suya. Si la URL no responde, se sustituye por
`src/assets/covers/catalog-placeholder.svg` mediante `alFallarPortada`.

Contrato completo: [`docs/api/API.md`](../docs/api/API.md).

## Frontend cookie audit

Storefront and admin API requests omit browser credentials. Protected operations
use the existing expiring opaque token in the `Authorization: Bearer` header.
Login, checkout, and invoice downloads do not read or set application cookies.

The former analytics cookie `arkane_anon_id` was host-only with path `/`. No
frontend API request consumed its value. The SPA keeps the existing metrics
preference in local storage and no longer creates an anonymous identifier.
On logout, it clears the local authentication record immediately and expires
only that obsolete cookie on the current host. The server token revocation is
attempted separately so a network failure does not leave the user signed in
locally. Django's web session, CSRF, and message cookies retain their web and
admin behavior. The [backend cookie audit](../docs/api/API.md#cookie-audit)
describes their scope and lifetime.

Cookie packages in the lockfile are transitive dependencies of React Router and
the test tooling. The application has no direct cookie library.

## Desarrollo local sin Docker

```bash
cd frontend
npm ci
FRONTEND_PORT=5173 VITE_DEV_PROXY_TARGET=http://localhost:8000 npm run dev
```

Disponible en <http://localhost:5173/>. Si omites `VITE_DEV_PROXY_TARGET`, Vite apunta a
`http://localhost:8000`, que es útil cuando el backend corre en local. En ese modo
local, arranca el backend con `SECURE_SSL_REDIRECT=False` (o detrás de un proxy que
envíe `X-Forwarded-Proto: https`); de lo contrario Django redirigirá las peticiones
`/api` y la UI se quedará en «Cargando vista…».

## Scripts

```bash
npm run dev       # Servidor de desarrollo con HMR
npm run build     # TypeScript + build de producción en dist/
npm run preview   # Sirve el build localmente
npm run lint      # ESLint
```
