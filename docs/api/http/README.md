# Colección `.http` de la API REST

Peticiones listas para ejecutar con **VS Code REST Client** o **IntelliJ HTTP
Client**. Cubren el mismo contrato que [`../openapi.yaml`](../openapi.yaml) y
[`../API.md`](../API.md) sin modificar la API.

| Archivo | Flujo |
|---|---|
| [`API.http`](./API.http) | Registro → login → catálogo → carrito → pedido/historial → pago e idempotencia |
| [`admin.http`](./admin.http) | Usuarios, roles, inventario, reportes, ventas y transición de pedidos |
| [`soporte.http`](./soporte.http) | Contacto público y solicitud de información |

## Cómo usarla

1. Abre el archivo en tu cliente HTTP (el separador `###` funciona en ambos).
2. Edita las variables `@` del principio. Los valores son **ejemplos**, no
   credenciales reales: cambia `PEGAR_TOKEN_AQUI` y `cambia-esto`.
3. Ejecuta primero `POST /auth/login/` y copia `data.token` de la respuesta en
   `@token` (o `@adminToken` en `admin.http`). El token también se devuelve en
   el registro.
4. Ejecuta `GET /carrito/`: su `data.id` **es el pedido** (el carrito es un
   `Pedido` pendiente). Cópialo en `@pedidoId` y `data.detalles[0].id` en
   `@itemId` para las peticiones siguientes. `@ofertaId` se toma de
   `GET /catalogo/ofertas/` (o de `data.detalles[0].oferta` del carrito).
5. Las peticiones marcadas como *opcional / destructiva* están al final: no las
   ejecutes hasta que el flujo principal esté verificado.

IntelliJ HTTP Client permite además mover estos nombres a un
`http-client.env.json` con entornos `dev`/`prod`; se ha preferido mantener las
variables `@` dentro de cada archivo para que la colección funcione también en
REST Client sin configuración adicional.

## Autenticación y firma

- Token propio: `Authorization: Token <clave>` (cabecera ya incluida en las
  peticiones protegidas). La sesión/cookie de Django también es válida.
- Webhook: no usa token; necesita `X-Firma-Pago` y `X-Firma-Timestamp` calculados
  sobre el cuerpo **exacto** que se envía. El script para generarlos está en
  [`../API.md`](../API.md#webhook-de-pagos); rellena `@firma` y `@marca` con ese
  resultado. Sin `PAGOS_WEBHOOK_SECRETO` el webhook responde `401`.

No guardes tokens ni secretos reales en estos archivos: están versionados.
