# API REST de Arcakane Zone

API JSON versionada que expone los recursos del sistema sin reemplazar la
interfaz HTML existente. El sitio con Django Templates + HTMX sigue disponible
en sus rutas de siempre.

- **Base:** `/api/v1/`
- **Raíz navegable:** `GET /api/v1/` (devuelve las URLs de todos los recursos)
- **Salud:** `GET /api/v1/health/` (*liveness*) y `GET /api/v1/health/ready/` (*readiness*)
- **Formato:** JSON con UTF-8 y barra final obligatoria en las rutas.
- **Postman:** [`Arcakane_Zone.postman_collection.json`](./Arcakane_Zone.postman_collection.json)
  incluye endpoints y variables vacías para configurar cuentas locales propias.

`/api/` redirige a `/api/v1/` y `/api/catalogo/` redirige a
`/api/v1/catalogo/videojuegos/` por compatibilidad.

El contrato v1 es aditivo: tras la normalización del modelo se añadieron campos
y se conservaron todos los existentes. Los campos históricos marcados como
*deprecated* siguen devolviendo un único valor determinista; las listas nuevas
son la forma preferida. El sobre de respuesta y los códigos HTTP de esta guía
no cambian.

## Documentación interactiva (OpenAPI)

El contrato también se publica como esquema OpenAPI 3.0.3 y Swagger UI. Son
herramientas que leen las mismas vistas y serializers: no añaden endpoints ni
cambian el comportamiento de la API.

| Herramienta | Ruta | Uso |
|---|---|---|
| Esquema | `GET /api/v1/schema/` | YAML por defecto; `?format=json` para JSON |
| Swagger UI | `GET /api/v1/docs/` | Pruebas interactivas desde el navegador |

Ambas son públicas con `DEBUG=True`. Con `DEBUG=False` exigen un usuario
administrador, y `API_DOCS_HABILITADA=False` las cierra con `403` en cualquier
entorno (el valor por defecto sigue a `DEBUG`). `/schema/` y `/docs/` no se
incluyen en el esquema generado porque son herramientas, no recursos de negocio.
La interfaz usa el CDN de `swagger-ui-dist`; no se añade otra dependencia.

El archivo versionado es [`openapi.yaml`](./openapi.yaml): cubre las 92
operaciones de los 54 recursos de `/api/v1/`, con el sobre `{success, data,
error}`, la paginación real y ejemplos de petición/respuesta. Los endpoints de
pagos y webhook estan deshabilitados. **No se edita a mano**; se regenera desde
`backend/`:

```bash
python scripts/generar_openapi.py          # reescribe docs/api/openapi.yaml
python scripts/generar_openapi.py --check  # solo comprueba que esté al día
```

La generación fuerza `DJANGO_SETTINGS_MODULE=arkane_zone.settings_test` (nunca
lee `backend/.env`), fija los servidores `http://localhost:8000` y
`https://arkanezone.co`, y falla si drf-spectacular emite errores o advertencias,
si el esquema no valida o si el YAML desactualizado. Dos generaciones
consecutivas producen el mismo hash. En CI, `.github/workflows/backend.yml`
ejecuta `--check` y pide regenerar el archivo si hay diferencias.

- **Postman:** File → Import → selecciona `docs/api/openapi.yaml` (o arrástralo).
  Se crea una colección con operaciones y ejemplos; define la variable `token` y
  usa `Authorization: Bearer {{token}}`. La colección histórica
  [`Arcakane_Zone.postman_collection.json`](./Arcakane_Zone.postman_collection.json)
  sigue disponible.
- **Insomnia:** Create → Import file → `docs/api/openapi.yaml`.
- **REST Client / IntelliJ HTTP Client:** la colección [`http/`](./http/README.md)
  incluye un flujo con variables y valores de ejemplo, sin credenciales reales.

## Salud y trazabilidad

| Ruta | Uso | Respuesta correcta | Respuesta con fallo |
|---|---|---|---|
| `GET /api/v1/health/` | *Liveness*: el proceso responde | `200 {"status":"ok","version":"v1"}` | — |
| `GET /api/v1/health/ready/` | *Readiness*: la base de datos responde | `200 {"status":"ready","database":"ok","version":"v1"}` | `503 bd_no_disponible` |

`health/ready/` ejecuta `SELECT 1` contra la conexión real de Django. Es pública
y no usa autenticación ni *throttling*: si la base de datos cae, esos mecanismos
no deben convertir el healthcheck en un `500` y ocultar la causa. Docker Compose
y Render la usan como healthcheck; cuando la BD no responde, el servicio se
marca no saludable y no recibe tráfico.

Todas las respuestas bajo `/api/` incluyen la cabecera `X-Request-ID`. Si el
cliente envía un `X-Request-ID` válido, se reutiliza; si no, se genera un UUID.
Ese mismo valor se registra en los logs de la petición, junto con método, ruta,
código de estado, duración, IP y usuario autenticado. Los errores `500` se
registran con ese contexto para poder correlacionar el log con la petición. En
producción (`DEBUG=False`) los logs son JSON en `stdout`; en desarrollo son texto.
El nivel se controla con `LOG_LEVEL` (`INFO` por defecto).

## Autenticación y autorización

Protected application endpoints require an expiring opaque API token.

```http
Authorization: Bearer <token>
```

Login and registration return the token and `expires_at`. The default lifetime
is seven days and is configurable with `API_TOKEN_TTL_DAYS`. Invalid or expired
tokens return `401 no_autenticado`. The legacy `Authorization: Token <token>`
scheme is still accepted for the same tokens.

### Cookie audit

API login, registration, refresh, logout, and profile endpoints use the
existing hashed token store. They do not create a Django session. Cart,
checkout, order, and invoice endpoints use the same header authentication.
None of these flows writes a cookie or stores checkout or payment data in one.
The former `GET /api/v1/auth/csrf/` endpoint was removed. API logout revokes
API tokens, while the Django web logout closes the separate browser session.

Django's account pages, HTML checkout and admin still need their existing
session and CSRF middleware. When enabled, the read-only Swagger UI and its schema
also accept an administrator's Django session so they can be opened directly
in a browser. That session cannot authorize business API requests.

| Cookie | Why it remains | Scope and lifetime |
|---|---|---|
| `sessionid` | Django web login and admin, including enabled administrative API documentation. | Host-only, path `/`, HttpOnly, 14 days by default, Secure outside DEBUG. |
| `csrftoken` | Django checks the CSRF token on unsafe requests from web and admin forms. | Host-only, path `/`, 52 weeks by default, Secure outside DEBUG. |
| `messages` | Django's message middleware can carry short-lived status messages across web redirects. | Host-only, path `/`, browser-session lifetime, consumed by the next page that displays messages. |

`SESSION_COOKIE_SAMESITE` and `CSRF_COOKIE_SAMESITE` default to `Lax`.

| Recurso | Acceso |
|---|---|
| Catálogo (categorías, plataformas, géneros, videojuegos, ofertas) | Lectura pública; escritura administrador o `gestor_inventario` |
| Inventario (movimientos y ajustes) | administrador o `gestor_inventario` |
| Carrito, pedidos, pagos | Usuario autenticado; dueño del recurso o administrador |
| Ventas, usuarios y roles | Solo administrador |
| Reportes | Solo administrador, salvo `/reportes/inventario/`, que también admite `gestor_inventario` |
| Contacto | Creación pública; lectura de los propios mensajes, o de todos para `administrador` y `soporte`; gestión administrador o `soporte` |
| Solicitud de información | Pública |

Los roles de negocio se identifican por `Rol.codigo`: `administrador`,
`gestor_inventario`, `soporte` y `cliente`. Se asignan a cada usuario mediante
la tabla puente `UsuarioRol` (`usuario.roles.add(rol)`); un usuario puede tener
varios roles y basta cualquiera de los permitidos para pasar. Los roles
`gestor_inventario` y `soporte` los crean la migración de datos
`cuentas/0008_roles_rbac.py`, el comando `seed_catalogo` y las fixtures de
pruebas, todos de forma idempotente.

Se considera administrador al usuario con `is_staff=True`, `is_superuser=True`
o con el rol de negocio `administrador`: los tres son equivalentes a efectos de
esta API (el acceso al admin de Django no cambia). Una petición anónima a una
ruta protegida responde `401 no_autenticado`; una autenticada sin el rol
necesario responde `403 permiso_denegado`, con el sobre de error descrito más
abajo. Las reglas efectivas por ruta y método son:

<!-- INICIO MATRIZ RBAC -->
| Ruta | GET | POST | PUT/PATCH | DELETE | Nota |
|---|---|---|---|---|---|
| `/api/v1/` | público | público | público | público |  |
| `/api/v1/schema/` | administrador | administrador | administrador | administrador | Público con DEBUG=True; OpenAPI YAML/JSON; API_DOCS_HABILITADA |
| `/api/v1/docs/` | administrador | administrador | administrador | administrador | Público con DEBUG=True; Swagger UI; API_DOCS_HABILITADA |
| `/api/v1/health/` | público | público | público | público |  |
| `/api/v1/health/ready/` | público | público | público | público |  |
| `/api/v1/{ruta}` | público | público | público | público | JSON 404 |
| `/api/v1/auth/registro/` | público | público | público | público |  |
| `/api/v1/auth/login/` | público | público | público | público |  |
| `/api/v1/auth/admin/login/` | público | público | público | público | solo administradores activos |
| `/api/v1/auditoria/administrativa/` | administrador | administrador | administrador | administrador | solo lectura y paginada |
| `/api/v1/auth/logout/` | autenticado | autenticado | autenticado | autenticado |  |
| `/api/v1/auth/token/refresh/` | autenticado | autenticado | autenticado | autenticado |  |
| `/api/v1/auth/logout-all/` | autenticado | autenticado | autenticado | autenticado |  |
| `/api/v1/auth/me/` | autenticado | autenticado | autenticado | autenticado |  |
| `/api/v1/auth/me/password/` | autenticado | autenticado | autenticado | autenticado |  |
| `/api/v1/carrito/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/carrito/items/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/carrito/items/{pk}/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/carrito/confirmar/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/checkout/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/checkout/ubicaciones/` | autenticado | autenticado | autenticado | autenticado |  |
| `/api/v1/inventario/ajustes/` | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/reportes/dashboard/` | administrador | administrador | administrador | administrador |  |
| `/api/v1/reportes/ventas/` | administrador | administrador | administrador | administrador |  |
| `/api/v1/reportes/inventario/` | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/reportes/videojuegos/` | administrador | administrador | administrador | administrador |  |
| `/api/v1/reportes/comercial/` | administrador | administrador | administrador | administrador |  |
| `/api/v1/reportes/comportamiento/` | administrador | administrador | administrador | administrador | metricas anonimas de navegacion |
| `/api/v1/soporte/mayor-informacion/` | público | público | público | público |  |
| `/api/v1/catalogo/categorias/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/categorias/{pk}/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/plataformas/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/plataformas/{pk}/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/generos/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/generos/{pk}/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/estados-publicacion/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario | catálogo de estados editoriales, solo lectura |
| `/api/v1/catalogo/estados-publicacion/{pk}/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario | catálogo de estados editoriales, solo lectura |
| `/api/v1/catalogo/videojuegos/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/videojuegos/{pk}/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/videojuegos/{pk}/ofertas/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario | acción `ofertas` (GET público) |
| `/api/v1/catalogo/videojuegos/registro-integral/` | administrador | administrador | administrador | administrador | acción `registro_integral` (solo POST); alta atómica de ficha y ofertas (AZ-S3-BE-10) |
| `/api/v1/catalogo/ofertas/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/ofertas/{pk}/` | público | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/catalogo/ofertas/{pk}/movimientos/` | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario | acción `movimientos` |
| `/api/v1/catalogo/merchandising/` | público | público | público | público | motor comercial calculado con ventas e inventario |
| `/api/v1/catalogo/escaparate/` | público | público | público | público | escaparate dinamico de portada (destacados/ofertas/novedades) |
| `/api/v1/analitica/eventos/` | público | público | público | público | ingesta anonima de eventos con consentimiento |
| `/api/v1/inventario/movimientos/` | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/inventario/movimientos/{pk}/` | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario | administrador, gestor_inventario |  |
| `/api/v1/pedidos/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/pedidos/{pk}/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/pedidos/{id}/invoice/` | autenticado | autenticado | autenticado | autenticado | owner or administrator |
| `/api/v1/pedidos/{id}/invoice/metadata/` | autenticado | autenticado | autenticado | autenticado | owner or administrator |
| `/api/v1/pedidos/{pk}/cancelar/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/pedidos/{pk}/transicion/` | administrador | administrador | administrador | administrador | acción `transicion` |
| `/api/v1/pedidos/{pk}/historial/` | autenticado | autenticado | autenticado | autenticado | acción `historial`; admin/soporte o propietario |
| `/api/v1/pagos/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/pagos/{pk}/` | autenticado | autenticado | autenticado | autenticado | propietario |
| `/api/v1/pagos/webhook/` | público | público | público | público | firma HMAC; sin usuario |
| `/api/v1/ventas/` | administrador | administrador | administrador | administrador |  |
| `/api/v1/ventas/{pk}/` | administrador | administrador | administrador | administrador |  |
| `/api/v1/soporte/contactos/` | administrador, soporte, cliente | público | administrador, soporte | administrador, soporte | propietario |
| `/api/v1/soporte/contactos/{pk}/` | administrador, soporte, cliente | público | administrador, soporte | administrador, soporte | propietario |
| `/api/v1/usuarios/` | administrador | administrador | administrador | administrador |  |
| `/api/v1/usuarios/{pk}/` | administrador | administrador | administrador | administrador |  |
| `/api/v1/usuarios/{pk}/activar/` | administrador | administrador | administrador | administrador | acción `activar` |
| `/api/v1/usuarios/{pk}/desactivar/` | administrador | administrador | administrador | administrador | acción `desactivar` |
| `/api/v1/usuarios/{pk}/auditoria/` | administrador | administrador | administrador | administrador | acción `auditoria` |
| `/api/v1/roles/` | administrador | administrador | administrador | administrador |  |
| `/api/v1/roles/{pk}/` | administrador | administrador | administrador | administrador |  |
<!-- FIN MATRIZ RBAC -->

La tabla se genera desde `api/rbac.py` con `generar_tabla_markdown()`;
`tests/test_api_rbac.py` comprueba que coincide con esta sección y que todas las
rutas tienen política explícita. Las celdas `propietario` indican que, además
del rol, el usuario solo puede actuar sobre sus propios recursos (o cualquiera
si es administrador); las acciones `ofertas` y `movimientos` se detallan en su
nota.

## Sobre de respuesta

### Éxito

```json
{
  "success": true,
  "data": {},
  "message": "Texto opcional",
  "pagination": {
    "count": 15,
    "page": 1,
    "page_size": 20,
    "total_pages": 1,
    "next": null,
    "previous": null
  }
}
```

`message` y `pagination` solo aparecen cuando aplican.

### Error

```json
{
  "success": false,
  "error": {
    "code": "datos_invalidos",
    "message": "Datos de entrada inválidos.",
    "details": {
      "email": ["Este campo es obligatorio."]
    }
  }
}
```

`details` es opcional y contiene los errores por campo o información adicional.

## Límites de solicitudes y bloqueo de login

Las respuestas `429` usan el sobre estándar con
`error.code = demasiadas_solicitudes` e incluyen **siempre** la cabecera
`Retry-After` con los segundos que faltan para reintentar.

| Scope | Aplica a | Tasa por defecto | Clave |
|---|---|---|---|
| `anon` | Peticiones de visitantes | `100/min` | IP |
| `user` | Peticiones autenticadas | `1000/hour` | Usuario |
| `login` | `POST /auth/login/`, `POST /auth/admin/login/` | `10/min` | IP |
| `registro` | `POST /auth/registro/` | `5/hour` | IP |
| `contacto` | Creación de contactos y solicitudes de información | `5/hour` | IP |

Ejemplo de respuesta `429`:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 37
Content-Type: application/json
```

```json
{
  "success": false,
  "error": {
    "code": "demasiadas_solicitudes",
    "message": "Se superó el límite de solicitudes. Intenta más tarde."
  }
}
```

Además, `POST /auth/login/` y `POST /auth/admin/login/` bloquean temporalmente tras
`LOGIN_MAX_FAILED_ATTEMPTS` (5) credenciales incorrectas (`401`) en
`LOGIN_FAILURE_WINDOW_SECONDS` (900 s). El intento siguiente devuelve `429`
con `Retry-After` hasta que pasa `LOGIN_LOCKOUT_SECONDS` (900 s). Durante el
bloqueo **no se verifica la contraseña**. La clave es un hash de
`usuario en minúsculas + IP`: ni la contraseña ni los datos del usuario se
guardan en caché. Un login correcto reinicia el contador; los errores de
validación (`400`) no cuentan como intentos fallidos.

La IP se toma de `REMOTE_ADDR` por defecto. `X-Forwarded-For` solo se usa
cuando `THROTTLE_NUM_PROXIES > 0` (número de proxies propios delante de
Django); con `0`, una cabecera falsificada no puede cambiar la clave.

| HTTP | `code` habitual | Cuándo ocurre |
|---|---|---|
| `400` | `datos_invalidos` | Validación de entrada |
| `401` | `no_autenticado` / `credenciales_invalidas` | Falta autenticación o login incorrecto |
| `403` | `permiso_denegado` | El usuario no tiene el rol requerido |
| `404` | `no_encontrado` | El recurso no existe o no pertenece al usuario |
| `405` | `metodo_no_permitido` | Método HTTP no soportado |
| `409` | `conflicto` | Regla de negocio o restricción de integridad |
| `410` | `pago_no_disponible` | La API no procesa pagos externos |
| `429` | `demasiadas_solicitudes` | Límite de solicitudes superado o login bloqueado |
| `500` | `error_interno` | Error no controlado (siempre en JSON) |

## Listados: paginación, búsqueda y orden

- Paginación por páginas: `?page=2&page_size=50` (máximo `100`, por defecto `20`).
- Búsqueda de texto: `?q=zelda` (catálogo y usuarios).
- Orden: `?ordering=titulo` o `?ordering=-precio_vigente` según los campos
  permitidos de cada recurso.

## Endpoints

### Autenticación y perfil

| Método | Ruta | Cuerpo / notas |
|---|---|---|
| `POST` | `/api/v1/auth/registro/` | `username`, `email`, `password`, `password_confirm` y datos opcionales |
| `POST` | `/api/v1/auth/login/` | `username`, `password` |
| `POST` | `/api/v1/auth/admin/login/` | `username`, `password` (solo cuentas admin activas) |
| `POST` | `/api/v1/auth/logout/` | Revokes the API token used for the request |
| `POST` | `/api/v1/auth/token/refresh/` | Rota el token vigente; devuelve `token` y `expires_at` |
| `POST` | `/api/v1/auth/logout-all/` | Revokes all API tokens issued to the user |
| `GET` | `/api/v1/auth/me/` | Perfil del usuario autenticado |
| `PATCH`/`PUT` | `/api/v1/auth/me/` | Actualiza el perfil |
| `POST` | `/api/v1/auth/me/password/` | `old_password`, `new_password`, `new_password_confirm` |

Respuesta de login y registro:

```json
{
  "success": true,
  "data": {
    "usuario": { "id": 1, "username": "cliente", "...": "..." },
    "token": "KiJ8mRb4K9tnGY1_3YKw8HFZqA9Ydx3v4OgbXwrH8sc",
    "expires_at": "2026-11-29T18:30:00Z"
  },
  "message": "Sesión iniciada correctamente."
}
```

### Vencimiento, renovación y cierre global

- Cada login o registro emite una clave nueva; varias sesiones pueden coexistir.
- `expires_at` indica el vencimiento en ISO 8601. La vigencia la define
  `API_TOKEN_TTL_DAYS` (días, defecto `7`, mínimo `1`).
- `POST /api/v1/auth/token/refresh/` exige un token vigente en la cabecera,
  revoca esa clave y devuelve una nueva con su `expires_at`. La clave anterior
  pasa a dar `401 no_autenticado`.
- `POST /api/v1/auth/logout-all/` revoca todos los tokens del usuario;
  `POST /api/v1/auth/logout/` solo revoca el usado en esa petición.
- Cambiar la contraseña por cualquier vía (API, formulario web, reseteo o
  admin) revoca todos los tokens del usuario. Si Django vuelve a hashear la
  contraseña al iniciar sesión por un cambio de algoritmo, también se revocan
  los tokens anteriores; la clave emitida en ese mismo login sigue válida porque
  se genera después de autenticar.

### Catálogo

| Método | Ruta | Notas |
|---|---|---|
| `GET` | `/api/v1/catalogo/categorias/` | `q`, `ordering`, `activo` (admin) |
| `GET` | `/api/v1/catalogo/plataformas/` | Igual que categorías |
| `GET` | `/api/v1/catalogo/generos/` | Igual que categorías |
| `GET` | `/api/v1/catalogo/videojuegos/` | `q`, `categoria`, `genero`, `plataforma`, `disponible`, `activo`, `ordering` |
| `GET` | `/api/v1/catalogo/videojuegos/{id}/` | Detalle con ofertas |
| `GET` | `/api/v1/catalogo/videojuegos/{id}/ofertas/` | Ofertas publicadas del título |
| `GET` | `/api/v1/catalogo/ofertas/` | `q`, `videojuego`, `plataforma`, `categoria`, `genero`, `disponible`, `estado_publicacion` (admin), `ordering` |
| `POST`/`PUT`/`PATCH`/`DELETE` | `/api/v1/catalogo/...` | Solo administrador |

Los filtros `categoria`, `genero` y `plataforma` conservan su nombre y
semántica. Los dos primeros consultan ahora relaciones muchos-a-muchos y se
aplica `distinct()` para no duplicar resultados ni romper la paginación.

Tras `python manage.py seed_catalogo` el catálogo contiene 140 videojuegos
reales, 20 por cada categoría base. `GET /api/v1/catalogo/videojuegos/`
devuelve ese total en `pagination.count`, y `?categoria=<id>` permite verificar
la distribución de una categoría concreta.

Ejemplo de videojuego con los campos aditivos:

```json
{
  "id": 1,
  "titulo": "ELDEN RING",
  "desarrollador": "FromSoftware, Inc.",
  "portada": null,
  "imagen_url": "/covers/reales/1245620.jpg",
  "categoria": 3,
  "categoria_nombre": "Acción",
  "categorias": [3, 7],
  "genero": 5,
  "genero_nombre": "RPG",
  "generos": [5, 9],
  "activo": true,
  "disponible": true
}
```

`categoria`, `categoria_nombre`, `genero` y `genero_nombre` están *deprecated*:
se conservan por compatibilidad y exponen el primero por nombre de las listas
`categorias`/`generos`, cuyos IDs también se ordenan por nombre. La escritura
acepta la forma histórica (`categoria` o `genero`) y las listas nuevas; si se
envían ambas, prevalecen las listas.

`imagen_url` guarda en la base de datos la URL de la portada de cada videojuego.
Las 140 portadas reales están en `frontend/public/covers/reales` y se sirven
desde `/covers/reales/`: cada título del fixture tiene su propia imagen.
`desarrollador` expone la compañía real del juego. Las migraciones
`catalogo.0015_videojuego_imagen_url`, `catalogo.0016_portadas_reales` y
`catalogo.0017_portadas_catalogo_real` rellenan y actualizan las URLs de los
títulos ya existentes; `catalogo.0018_videojuego_desarrollador` añade y
rellena el desarrollador, y `catalogo.0019_fichas_catalogo_real` actualiza las
descripciones en español y los géneros del fixture. El frontend
usa `imagen_url` como `cover` y cae a una portada local si la URL no responde.

### Registro integral de videojuegos

`POST /api/v1/catalogo/videojuegos/registro-integral/` exige un administrador.
La ficha, sus relaciones, las ofertas y los movimientos iniciales se guardan
en una transacción. Si falla una oferta, la operación se revierte completa.

Se requiere al menos una categoría y un género activos, referenciados por ID.
Para crear solo la ficha, omite `ofertas`. Cuando se envía, cada oferta requiere
una plataforma activa por ID, un SKU único y un precio vigente mayor o igual
a cero. `stock` es un entero no negativo con valor predeterminado 0. El stock
positivo genera una entrada con motivo `CARGA_INICIAL` y el administrador
autenticado como responsable. `estado_publicacion` admite los códigos del
catálogo editorial y por defecto es `publicado`.

Envía `imagen_url` en JSON para usar una URL pública. Para subir una imagen
usa `multipart/form-data` con el archivo en `portada`. Envía cada lista
(`categorias`, `generos` y, si aplica, `ofertas`) como una sola parte que
contenga la lista codificada en JSON. Por ejemplo, la parte `categorias`
contiene `[3]`. El archivo se guarda en el almacenamiento de medios configurado.

El alta responde `201` con `{ "success": true, "data": { ... } }` e incluye
los IDs del juego y las ofertas. Envía una cabecera opcional `Idempotency-Key`
de 1 a 128 caracteres ASCII visibles para proteger los reenvíos. Con la misma
clave y contenido, el mismo administrador recibe `200`,
`Idempotent-Replayed: true` y los datos actuales del registro existente.
Reusar la clave con otros datos o con un videojuego ya eliminado devuelve
`409 conflicto`. Las validaciones devuelven `400 datos_invalidos`, una petición
anónima devuelve `401 no_autenticado` y otros roles reciben `403 permiso_denegado`.

Solicitud JSON para crear solo la ficha

```json
{
  "titulo": "Órbita de cristal",
  "categorias": [3],
  "generos": [5],
  "activo": false
}
```

Respuesta `201` abreviada

```json
{
  "success": true,
  "data": {
    "id": 141,
    "titulo": "Órbita de cristal",
    "categorias": [3],
    "generos": [5],
    "activo": false,
    "disponible": false,
    "ofertas": []
  }
}
```

Solicitud JSON con ofertas para PC y PlayStation 5

```json
{
  "titulo": "Jardines de neón",
  "desarrollador": "Estudio Delta",
  "descripcion": "Aventura de exploración.",
  "imagen_url": "https://cdn.example.com/jardines.jpg",
  "fecha_lanzamiento": "2026-08-14",
  "categorias": [3],
  "generos": [5],
  "activo": true,
  "ofertas": [
    { "plataforma": 1, "sku": "JARDIN-PC", "precio_vigente": "45000.00", "stock": 5 },
    {
      "plataforma": 2,
      "sku": "JARDIN-PS5",
      "precio_vigente": "52000.00",
      "stock": 0,
      "estado_publicacion": "borrador"
    }
  ]
}
```

Respuesta `201` abreviada

```json
{
  "success": true,
  "data": {
    "id": 142,
    "titulo": "Jardines de neón",
    "categorias": [3],
    "generos": [5],
    "activo": true,
    "disponible": true,
    "ofertas": [
      {
        "id": 301,
        "plataforma": 1,
        "plataforma_nombre": "PC",
        "sku": "JARDIN-PC",
        "precio_vigente": "45000.00",
        "stock": 5,
        "estado_publicacion": "publicado",
        "disponible": true
      },
      {
        "id": 302,
        "plataforma": 2,
        "plataforma_nombre": "PlayStation 5",
        "sku": "JARDIN-PS5",
        "precio_vigente": "52000.00",
        "stock": 0,
        "estado_publicacion": "borrador",
        "disponible": false
      }
    ]
  }
}
```

### Merchandising dinámico

#### Escaparate para la portada

`GET /api/v1/catalogo/escaparate/` es público. Dentro de `data` devuelve tres
listas de videojuegos sin duplicados entre ellas y el objeto `meta`. Los
destacados se seleccionan con ventas e inventario. Las ofertas incluyen el
motivo comercial y, cuando hay descuento, `promocion.precio_base`,
`promocion.descuento_porcentaje` y `promocion.precio_promocional`. Las novedades
se ordenan por creación, lanzamiento e identificador descendentes. Las tres
secciones pueden estar vacías.

La portada React solicita cinco destacados y cinco novedades, con
`limite_ofertas=0`. Un consumidor puede solicitar las tres secciones, por ejemplo
con `?rotacion=7&limite_destacados=2&limite_ofertas=2&limite_novedades=2`.
`limite_novedades` admite de 0 a 20. Repetir los mismos parámetros reutiliza la
selección durante el TTL indicado en `data.meta.cache.ttl_segundos`.

#### Métricas del motor

`GET /api/v1/catalogo/merchandising/` devuelve dos secciones calculadas con
ventas consolidadas e inventario real: `destacados` (mejor rendimiento) y
`ofertas` (bajo movimiento, con una promoción calculada). Es público y admite
`rotacion` (semilla para reproducir una selección), `periodo_dias` y
`limite_destacados`/`limite_ofertas`; los topes efectivos los fija el servidor.

La selección es ponderada dentro de un *pool* acotado: rota entre peticiones sin
perder relevancia comercial y un mismo título nunca aparece en ambas secciones.
Solo se consideran ofertas publicadas, con stock y de títulos activos. La
promoción parte siempre de `precio_vigente` y respeta el descuento máximo y el
precio mínimo configurados; **nunca modifica el precio base ni se acumula**.
Cada decisión queda auditada en `DecisionMerchandising` (visible en el admin
como bitácora de solo lectura) con la puntuación, sus componentes y el periodo.

Ejemplo abreviado de respuesta:

```json
{
  "success": true,
  "data": {
    "periodo": { "dias": 30, "desde": "2026-11-03", "hasta": "2026-12-03" },
    "pesos": {
      "unidades": 0.35,
      "ingresos": 0.3,
      "disponibilidad": 0.15,
      "rendimiento": 0.2
    },
    "rotacion": { "semilla": 1, "ventana_segundos": 300 },
    "total_candidatos": 42,
    "destacados": [
      {
        "tipo": "destacado",
        "videojuego": { "id": 1, "titulo": "ELDEN RING" },
        "puntuacion": 0.9123,
        "componentes": {
          "unidades": 1.0,
          "ingresos": 0.87,
          "disponibilidad": 0.4,
          "rendimiento": 0.95
        },
        "promocion": null
      }
    ],
    "ofertas": [
      {
        "tipo": "oferta",
        "videojuego": { "id": 7, "titulo": "Juego de bajo movimiento" },
        "oferta": { "id": 9, "precio_base": "100000.00", "stock": 12 },
        "puntuacion": 0.0412,
        "promocion": {
          "precio_base": "100000.00",
          "descuento_porcentaje": "35.00",
          "precio_promocional": "65000.00"
        }
      }
    ]
  }
}
```

La configuración se define con `MERCHANDISING_PERIODO_DIAS`,
`MERCHANDISING_PESOS` (o una variable por peso), `MERCHANDISING_MAX_DESTACADOS`,
`MERCHANDISING_MAX_OFERTAS`, `MERCHANDISING_DESCUENTO_BASE`,
`MERCHANDISING_DESCUENTO_MAXIMO`, `MERCHANDISING_PRECIO_MINIMO`,
`MERCHANDISING_PRECIO_MINIMO_PORCENTAJE`, `MERCHANDISING_FACTOR_POOL`,
`MERCHANDISING_ROTACION_SEGUNDOS` y `MERCHANDISING_REGISTRAR_DECISIONES`.

### Checkout with delivery in Colombia

- `GET /api/v1/checkout/` returns the authenticated customer's cart, current prices and availability, an opaque `revision`, and the supported `payment_methods` with instructions.
- `GET /api/v1/checkout/ubicaciones/` returns the DIVIPOLA codes and names of Colombian departments and their municipalities.
- `POST /api/v1/checkout/` accepts the reviewed `cart_id` and `revision`, shipping and contact fields, and one listed `payment_method`. The server computes the total. The current checkout has no separate shipping charge.
- Use `Colombia` for `country`, and values from the locations endpoint for `region` and `city`. The city must belong to the selected department.
- For `card_simulated`, send `card_brand` with `visa` or `mastercard`. The browser checks the card number format and Luhn checksum, expiry, and CVV length locally. It submits only the brand. The simulator does not verify the account with the issuer.
- `201` returns the order reference, total, selected method, and payment status. Offline orders start as `pending`. An approved test card payment returns `paid`. Retrying the same confirmed cart returns `200` and the existing order.
- `400` returns validation errors under `error.details`. On `409`, request a new review and show the updated items and total before submitting again. Stock and price conflicts include line adjustments under `error.details.ajustes`.
- `402` indicates that the simulator declined the card. The customer can retry or choose another payment method.

- `GET /api/v1/pedidos/{id}/` returns each confirmed checkout line with its product title, SKU, unit price, quantity, and subtotal as captured on the order. These values are independent of later catalog edits. `sku_snapshot` can be `null` on carts and historical orders whose SKU was never captured.

See [the checkout requests](./http/checkout.http) for the exact payload.

### Download an order invoice

`GET /api/v1/pedidos/{id}/invoice/` returns a PDF attachment. The authenticated order owner and administrators can download it. Unknown orders, orders belonging to another customer, and orders without an eligible invoice return `404`. Authentication and other API errors remain JSON.

- Confirming an order with items issues one invoice in the same database transaction. The database sequence assigns an `AZ-` invoice number. Numbers are unique and may contain gaps after rollbacks.
- Previously confirmed orders with items receive their invoice on the first authorized invoice request. Orders created before shipping details were introduced use the available account name and email. An issued invoice remains available after cancellation and shows payment status at issuance.
- PDF generation uses the saved business, delivery, payment, and order-line data. The total uses the stored prices and quantities. Shipping charges, taxes, and discounts have no separate amounts in the current checkout. The invoice shows whether payment was pending or a test payment was approved at issuance.
- Configure `INVOICE_SELLER_NAME`, `INVOICE_SELLER_TAX_ID`, `INVOICE_SELLER_ADDRESS`, `INVOICE_SELLER_EMAIL`, and `INVOICE_SELLER_PHONE` to include available business details on newly issued invoices.

`GET /api/v1/pedidos/{id}/invoice/metadata/` returns JSON with `number`,
`issued_on` (ISO calendar date), `order_id`, and `payment_status` at issuance
(`pending` or `paid`). It applies the same permissions and `404` behavior and can
be used to check availability without rendering a PDF.

See [the checkout and invoice requests](./http/checkout.http) for an authenticated example.

### Carrito

| Método | Ruta | Cuerpo |
|---|---|---|
| `GET` | `/api/v1/carrito/` | Carrito pendiente del usuario (vacío si no existe) |
| `DELETE` | `/api/v1/carrito/` | Vacía el carrito |
| `POST` | `/api/v1/carrito/items/` | `{ "oferta": 1, "cantidad": 2 }` |
| `GET` | `/api/v1/carrito/items/{id}/` | Detalle de una línea |
| `PATCH` | `/api/v1/carrito/items/{id}/` | `{ "cantidad": 3 }` replaces the line quantity |
| `DELETE` | `/api/v1/carrito/items/{id}/` | Elimina la línea |
| `POST` | `/api/v1/carrito/confirmar/` | Sin campos obligatorios. Devuelve `201` con el pedido confirmado. |

POST adds units (default 1). PATCH requires the new line total. Both accept
positive integers and return the saved line in `data`. Invalid quantities,
including zero, return 400 with field errors under `error.details.cantidad`.
For insufficient stock, 409 includes current stock in `error.message`. On
POST this also includes how many more units fit. Use DELETE to remove a line.
Cart edits do not reserve units. Confirmation rechecks all lines under lock
and deducts each line once. Stock conflicts at confirmation include the
current stock in `error.details.ajustes[].stock`.

El botón **Confirmar pedido** de React envía el token del cliente. La API
revalida el carrito y ejecuta el descuento de inventario, el registro interno
de confirmación y la creación de la venta en una transacción. Si devuelve
`409`, la interfaz muestra el mensaje del backend y vuelve a consultar las
líneas y los importes vigentes. Al recibir `201`, muestra el identificador y
el total del pedido y actualiza el carrito.

`GET /carrito/` revalida el carrito: sincroniza `precio_unitario` con
`OfertaVideojuego.precio_vigente` y devuelve `advertencias` además del sobre
habitual. Cada aviso incluye `codigo`, `detalle_id`, `titulo`, `plataforma`,
`cantidad` y `mensaje`; `precio_cambiado` añade `precio_anterior` y
`precio_nuevo`, `sin_stock` añade `stock` y `no_disponible` añade `motivo`
(`titulo_inactivo` u `oferta_retirada`). Las líneas también exponen
`disponible` y `motivo_no_disponible`. Consultar el carrito es la forma en que
el cliente acepta los precios vigentes: tras la sincronización el aviso de
precio desaparece y el total se recalcula.

No se puede agregar una oferta retirada, sin stock o cuyo `videojuego.activo`
sea `False`. La cantidad por línea está limitada por
`CARRITO_MAX_CANTIDAD_POR_LINEA` (20 por defecto, mínimo 1); superarla da `400`
en la API y un `409` de regla de negocio en el servicio compartido con las
vistas HTML.

### Pedidos

| Método | Ruta | Notas |
|---|---|---|
| `GET` | `/api/v1/pedidos/` | Pedidos del usuario; admin ve todos |
| `GET` | `/api/v1/pedidos/{id}/` | Detalle con líneas, pago y venta |
| `PATCH` | `/api/v1/pedidos/{id}/` | `{ "estado": "cancelado" }` |
| `POST` | `/api/v1/pedidos/{id}/cancelar/` | Alias explícito de cancelación |

El listado admite `estado`, `fecha` (día de creación en Bogotá, YYYY-MM-DD)
y `q` (identificador exacto, con o sin #, o coincidencia parcial del nombre
de usuario del cliente). Los filtros se combinan antes de paginar y respetan
el alcance del usuario autenticado.

Las rutas de cancelación del cliente requieren un pedido `pendiente`; en otro
estado devuelven `409 Conflict`. El detalle incluye `pago` —el intento aprobado, o `null` si no lo
hay— y la lista aditiva `intentos_pago` con todos los intentos.

#### Ciclo de vida y transiciones administrativas (AZ-S2-BE-13)

Matriz única (`backend/pedidos/transiciones.py`, espejo del ADR AZ-S1-17):

| Desde | Hacia | Quién | Efecto |
|---|---|---|---|
| `pendiente` | `confirmado` | cliente, al confirmar la compra interna | descuenta stock y crea `Venta` |
| `pendiente` | `pagado` | sistema | pago aprobado del flujo legado |
| `pendiente` | `cancelado` | manual (`PATCH`/`cancelar/`) | sin efectos de stock |
| `confirmado` | `cancelado` | administrador | ajuste simulado y reposición |
| `pagado` | `cancelado` | administrador | reembolso + reposición; `cancelado` es terminal |

| Método | Ruta | Permiso |
|---|---|---|
| `POST` | `/api/v1/pedidos/{id}/transicion/` | solo `administrador` |
| `GET` | `/api/v1/pedidos/{id}/historial/` | admin/soporte (cualquiera) o cliente propietario |

Cuerpo de la transición: `{ "estado": "cancelado", "observacion": "Devolución" }`.
Responde `200` con el mismo `PedidoSerializer` de `GET /pedidos/{id}/`.
Errores: `400 datos_invalidos` si falta el estado o no está en el catálogo;
`401`/`403` por RBAC; `404 no_encontrado` si el pedido no existe; y `409
transicion_no_permitida` si la fila no está en la matriz o es reservada al
sistema (por ejemplo intentar `pendiente → pagado` desde esta ruta). En ese
`409`, `error.details` incluye `estado_actual`, `estado_solicitado`,
`transiciones_permitidas` (destinos del estado actual) y `matriz` (matriz
completa). Cancelar dos veces —o en carrera— devuelve `409` sin repetir efectos.

Cancelar un pedido `pagado` repone el stock con una `ENTRADA` del libro mayor por
cada detalle, con motivo `DEVOLUCION`, usuario responsable y clave
`devolucion-detalle-<id>`; la entrada referencia la `SALIDA` original mediante
`movimiento_compensado` y no apunta al detalle (el ledger solo admite un
movimiento por detalle). El reembolso simulado crea un `IntentoPago` NUEVO con
estado `reembolsado`, referencia `RMB-<pedido>` y el mismo importe que la venta;
el intento `aprobado` y la `Venta` se conservan. Dashboard y reportes de ventas
excluyen los pedidos cancelados.

El historial se ordena por `fecha` y expone `desde` (`null` en la fila inicial),
`hacia`, `fecha`, `observacion` y `actor` (`{tipo, id, usuario}`). Administrador
y soporte ven el usuario; el cliente propietario solo ve `{tipo, usuario: null}`
con `tipo` en `cliente`, `sistema` o `administracion`. Otro cliente recibe `404`.

El correo es opcional: con `PEDIDOS_NOTIFICAR_CAMBIOS=True` se envía texto y
HTML en español en cada transición usando la configuración `EMAIL_*`; se agenda
con `on_commit` y un fallo de envío solo se registra en el log, sin revertir la
transición. Las plantillas no incluyen datos sensibles de pago.

### Pagos y ventas

| Método | Ruta | Notas |
|---|---|---|
| `GET` | `/api/v1/pagos/` | Pagos propios; admin ve todos |
| `GET` | `/api/v1/pagos/{id}/` | Detalle |
| `POST` | `/api/v1/pagos/` | Responde `410 pago_no_disponible`; sin cobros externos |
| `GET` | `/api/v1/ventas/` | Solo administrador; filtros `desde`, `hasta`, `cliente` |

`POST /pagos/` está deshabilitado y responde `410 Gone` con
`error.code = pago_no_disponible`. No crea intentos, no descuenta inventario y
no cambia el estado del pedido. Para finalizar una compra se debe usar
`POST /api/v1/carrito/confirmar/`, que confirma el pedido y registra el
inventario y la venta dentro de la transaccion de negocio. Las operaciones de
lectura de pagos y ventas continuan disponibles segun sus permisos.

#### Pasarela y webhook de pagos

La API no procesa cobros externos y el webhook tambien esta deshabilitado.
`POST /api/v1/pagos/` y `POST /api/v1/pagos/webhook/` responden `410 Gone`
con `error.code = pago_no_disponible`, sin crear intentos, procesar eventos
ni alterar pedidos o inventario. La configuracion de pasarela no habilita estas
rutas. Para finalizar una compra se usa `POST /api/v1/carrito/confirmar/`.

### Inventario (solo administrador)

| Método | Ruta | Notas |
|---|---|---|
| `GET` | `/api/v1/inventario/movimientos/` | Libro mayor completo; filtros y paginación |
| `GET` | `/api/v1/inventario/movimientos/{id}/` | Detalle de un movimiento |
| `POST` | `/api/v1/inventario/ajustes/` | Ajuste manual de stock |
| `GET` | `/api/v1/catalogo/ofertas/{id}/movimientos/` | Trazabilidad de una oferta; `404` si no existe |

Los movimientos son de solo lectura: `PUT`/`PATCH`/`DELETE` responden `405`
con `error.code = metodo_no_permitido`. Los filtros comunes de la lista y de la
trazabilidad son `oferta`, `tipo`, `motivo`, `pedido`, `usuario`, `desde` y
`hasta`. `oferta`, `pedido` y `usuario` son IDs; `tipo` y `motivo` aceptan su
`codigo` (`ENTRADA`, `SALIDA`, `VENTA`, `AJUSTE_FISICO`, …) o su ID. `desde` y
`hasta` aceptan ISO 8601 con o sin hora (`2026-11-22T10:30:00Z`); si solo se da
la fecha, `desde` es medianoche y `hasta` es el final del día. Un rango
invertido o un filtro inválido responde `400` (`datos_invalidos`). El orden es
siempre determinista: más reciente primero (`-fecha_hora`, `-pk`), con la misma
paginación (`page`, `page_size`) del resto de la API.

Ejemplo de elemento del historial:

```json
{
  "id": 12,
  "oferta": 3,
  "oferta_sku": "AZ-0001-001",
  "tipo": "ENTRADA",
  "motivo": "AJUSTE_FISICO",
  "cantidad": 3,
  "unidad": "unidad",
  "saldo_anterior": 10,
  "saldo_posterior": 13,
  "fecha_hora": "2026-11-22T15:30:00Z",
  "usuario": "admin",
  "usuario_responsable": 1,
  "detalle_pedido": null,
  "pedido": null,
  "observacion": "Conteo de caja",
  "clave_idempotencia": "clave-abc"
}
```

El cuerpo del ajuste es `{ "oferta": 3, "cantidad": -2, "motivo": "AJUSTE_FISICO",
"nota": "Merma" }`. `cantidad` es un entero distinto de cero: positivo suma
(`ENTRADA`) y negativo resta (`SALIDA`); `nota` es opcional y se guarda como
`observacion`. El usuario autenticado queda registrado como responsable. El
encabezado opcional `Idempotency-Key` evita aplicar dos veces el mismo ajuste:
repetir la clave devuelve el movimiento original sin volver a cambiar el stock.

Un ajuste que dejaría el stock negativo responde `409` con
`error.code = stock_insuficiente` y un mensaje claro; no se cambia el stock ni
se crea el movimiento. Las validaciones de entrada responden `400` con
`error.code = datos_invalidos` y el detalle por campo.

Cada compra confirmada genera una `SALIDA` por línea con motivo `VENTA`, el detalle
de pedido y el cliente como responsable; los cambios de stock desde el admin
usan `AJUSTE_FISICO` (o `CARGA_INICIAL` al dar de alta una oferta). La
cancelación de pedidos pendientes no modifica el stock y, por ello, no añade
movimientos.

### Reportes (solo administrador)

| Método | Ruta | Filtros |
|---|---|---|
| `GET` | `/api/v1/reportes/dashboard/` | `desde`, `hasta` (YYYY-MM-DD, máximo 366 días), `limite_actividad` (0–20) |
| `GET` | `/api/v1/reportes/ventas/` | `desde`, `hasta`, `cliente`, paginación |
| `GET` | `/api/v1/reportes/inventario/` | `filtro=todos\|agotados\|bajo_stock\|disponibles\|inactivas` |
| `GET` | `/api/v1/reportes/videojuegos/` | `categoria`, `genero`, `plataforma`, `estado`, `disponibilidad` |

Los reportes paginados devuelven `data.resultados` junto con `resumen`. Los
filtros `categoria`/`genero` usan las relaciones muchos-a-muchos con
`distinct()`, de modo que un videojuego con varias categorías no duplica
ofertas paginadas. El dashboard y `seed_catalogo` emplean las mismas tablas
normalizadas sin alterar sus respuestas.

El dashboard mantiene sus campos anteriores y agrega `usuarios`, `catalogo` y
`actividad_reciente`. `desde`/`hasta` son inclusivas y usan la zona
`America/Bogota`; si se omiten, el periodo abarca los últimos 30 días. El rango
no puede superar 366 días. Estas fechas filtran las altas de usuarios y las
ventas del periodo; `resumen.total_ventas` y los conteos de pedidos siguen
siendo acumulados actuales.

`resumen.total_ventas` suma ventas asociadas a pedidos `pagado` o `confirmado`;
los pedidos `pendiente` y `cancelado` no se contabilizan como ventas. El total
del periodo se devuelve como `resumen.total_ventas_periodo`. `usuarios` contiene
solo agregados de cuentas (`total`, `activos`, `inactivos`, `nuevos_periodo`),
sin datos personales. `catalogo.videojuegos_activos` cuenta videojuegos únicos,
independientemente de sus plataformas. `ofertas_publicadas` cuenta ofertas
publicadas aunque su videojuego esté inactivo; `ofertas_disponibles` requiere
videojuego activo, publicación vigente y stock positivo. Las agotadas requieren
stock cero y las de bajo stock usan el umbral publicado en el propio objeto;
disponibles incluye también las ofertas de bajo stock.

`actividad_reciente` consulta la bitácora administrativa transversal y devuelve
como máximo 20 eventos (10 por defecto). `limite_actividad=0` omite la muestra.
Incluye identificador del actor, acción, recurso, fecha y resultado; no devuelve
metadatos ni nombres de usuario.

### Soporte

| Método | Ruta | Notas |
|---|---|---|
| `GET` | `/api/v1/soporte/contactos/` | Propios; admin ve todos |
| `POST` | `/api/v1/soporte/contactos/` | Público. Usuarios autenticados pueden omitir `nombre` y `email` |
| `GET`/`PATCH`/`DELETE` | `/api/v1/soporte/contactos/{id}/` | Dueño (lectura) o administrador |
| `POST` | `/api/v1/soporte/mayor-informacion/` | `nombre`, `email`, `telefono` opcional |

### Usuarios y roles (solo administrador)

| Método | Ruta | Cuerpo / efecto |
|---|---|---|
| `GET` | `/api/v1/usuarios/` | Filtros `q`, `rol`, `activo`, `ordering` |
| `POST` | `/api/v1/usuarios/` | Crea usuario interno con contraseña y roles |
| `GET` | `/api/v1/usuarios/{id}/` | Detalle |
| `PUT`/`PATCH` | `/api/v1/usuarios/{id}/` | Datos, `roles`/`rol` e `is_active` |
| `POST` | `/api/v1/usuarios/{id}/activar/` | Activa la cuenta |
| `POST` | `/api/v1/usuarios/{id}/desactivar/` | Desactiva la cuenta |
| `GET` | `/api/v1/usuarios/{id}/auditoria/` | Historial de cambios de esa cuenta |
| `GET` | `/api/v1/roles/` | Listado completo |
| `POST` | `/api/v1/roles/` | Crea un rol (`codigo`, `nombre`, `descripcion`, `activo`) |
| `PUT`/`PATCH` | `/api/v1/roles/{id}/` | Edita etiqueta, descripción o estado |
| `DELETE` | `/api/v1/roles/{id}/` | Elimina un rol sin uso (no base) |

`POST /usuarios/` acepta `username`, `email`, `first_name`, `last_name`,
`telefono`, `direccion`, `password`, `password_confirm` y la lista `roles` de
IDs (o el campo histórico `rol` con un solo ID, pero no ambos). La contraseña se
valida con las reglas de Django y nunca se devuelve ni se audita. En las
actualizaciones, `roles` sustituye todas las asignaciones; `is_active` permite
activar o desactivar sin borrar el usuario. No se exponen bajas de usuarios
para conservar el historial.

Reglas de protección (mensaje explícito en el sobre de error):

- No se puede desactivar la propia cuenta (`409`).
- No se puede desactivar ni quitar el rol al último administrador activo (`409`).
- No se puede asignar un rol por encima del propio (`403`); jerarquía:
  `cliente` < `soporte`/`gestor_inventario` < `administrador`. Staff y
  superuser equivalen a administrador según BE-07.
- No se eliminan roles con usuarios asignados ni los roles base `cliente` y
  `administrador` (`409`).

Todos los cambios crean un `AuditoriaCuenta` con actor, cuenta afectada, acción,
detalles (antes/después), IP y fecha/hora, y se envían al log
`api.cuentas_service`. El endpoint `/auditoria/` y el admin de Django permiten
consultarlos.

`rol` y `rol_nombre` se conservan: `rol` es el primer ID por nombre de
`Usuario.roles` y `rol_nombre` es el `codigo` estable (`cliente`,
`administrador`), que mantiene el texto histórico de la API. La lista aditiva
`roles` expone todos los IDs ordenados por nombre; `/roles/` añade el campo
`codigo` y su `nombre` devuelve ese mismo código. Las propiedades de negocio
`es_administrador`/`es_cliente` siguen intactas y gobiernan los permisos.

### Auditoría administrativa transversal

`GET /api/v1/auditoria/administrativa/` ofrece una bitácora paginada de lectura
exclusiva para administradores. Acepta `fecha_inicio` y `fecha_fin` (inclusive,
`YYYY-MM-DD`), `actor`, `accion`, `tipo_recurso`, `recurso_id` y `resultado`
(`exito` o `fallo`), además de `page` y `page_size` (máximo 100). La respuesta
usa el sobre paginado estándar.

La bitácora relaciona los eventos con `AuditoriaCuenta`,
`HistorialEstadoPedido` y `MovimientoInventarioOfertaVideojuego` cuando existen;
esos historiales especializados se conservan como fuente de detalle. Registra
además escrituras administrativas de catálogo y cambios de contactos por
administración o soporte. Los metadatos solo guardan identificadores, estados y
cantidades operativas; no copian contraseñas, mensajes de contacto, tokens ni
datos financieros. Los eventos se insertan en la misma transacción que dispara
el registro especializado o la escritura observada. El modelo y el recurso API
son append-only/read-only. No hay borrado automático configurado: la retención
queda sujeta a una política institucional acordada.

## Ejemplos

### Login con token y consulta del catálogo

```bash
curl -s -X POST http://localhost:8000/api/v1/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"cliente","password":"secreto"}'

curl -s http://localhost:8000/api/v1/catalogo/videojuegos/?q=zelda
```

### Confirmar compra con token

```bash
curl -s -X POST http://localhost:8000/api/v1/carrito/confirmar/ \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json"
```

### Uso desde el frontend

El cliente TypeScript está en
[`frontend/src/api/client.ts`](../../frontend/src/api/client.ts).

```ts
import { auth, catalogo, setAuthToken } from "./api/client";

const { token } = await auth.login("cliente", "secreto");
setAuthToken(token);

const { data, pagination } = await catalogo.videojuegos({ q: "zelda", page: 1 });
console.log(data, pagination?.count);
```

## Pruebas

```bash
cd backend
SECRET_KEY=test-key DATABASE_URL=sqlite:///db.sqlite3 DEBUG=True \
  .venv/bin/python -m pytest -q
```

Las pruebas específicas de la API están en:

- `tests/test_api_catalogo.py`
- `tests/test_api_auth.py`
- `tests/test_api_carrito_pedidos_pagos.py`
- `tests/test_api_reportes_soporte.py`
- `tests/test_api_usuarios_ventas.py`
- `tests/test_api_contrato_modelo_normalizado.py`
- `tests/test_api_openapi.py` (esquema, YAML versionado, acceso a `/docs/` y sobre)

## Compatibilidad con el sitio HTML

Las rutas HTML (`/catalogo/`, `/pedidos/`, `/pagos/`, `/soporte/`, `/admin/`,
etc.) no cambian. La API reutiliza los mismos modelos, servicios y reglas de
negocio; no existe una segunda implementación de la lógica.
