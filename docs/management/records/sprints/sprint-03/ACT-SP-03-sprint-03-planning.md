# Acta de Planificación del Sprint 3

**Código:** ACT-SP-003\
**Proyecto:** Arcakane Zone\
**Sprint:** 3\
**Fecha prevista:** 2026-12-01\
**Duración:** 2026-12-01 al 2026-12-14\
**Scrum Master:** Cristian Camilo Cortés Ortiz\
**Project Owner:** Miguel Ángel Herrera Luján\
**Repositorio:** `https://github.com/Cristianco9/arcakane-zone`\
**GitHub Project:** `https://github.com/users/Cristianco9/projects/3/`\
**Acta de requerimientos:** ACT-MIN-003

## 1. Objetivo del Sprint

**Sprint Goal:**\
Cerrar el proyecto con un flujo comercial completo y un panel administrativo funcional. En el backend, implementar el motor de merchandising dinámico con promociones inteligentes, el endpoint de escaparate para la página principal, los reportes comerciales por videojuego, la generación de pedidos sin pasarela de pago externa y el registro anónimo de comportamiento. En el frontend, incorporar un sistema global de animaciones, el dashboard administrativo con métricas reales, la gestión administrativa de pedidos, la compra interna con confirmación de órdenes y la persistencia de preferencias del usuario. Al finalizar, el sistema debe estar validado de extremo a extremo, documentado (API.md y OpenAPI) y listo para la entrega académica final.

## 2. Elementos seleccionados del Product Backlog

Los issues usan el prefijo `AZ-S3-BE-NN` (backend) y `AZ-S3-FE-NN` (frontend). Además, se trasladan al Sprint 3 los nueve issues del Sprint 2 que quedaron sin finalizar (#60, #61, #62, #63, #66, #67, #68, #78 y #79), que no están estimados en esta acta.

### 2.1. Compromiso del Sprint (prioridad Alta)

| ID | Historia / elemento | Origen (issue) | Prioridad | SP |
| --- | --- | --- | --- | --- |
| US-301 | Como visitante, quiero una interfaz con animaciones y transiciones consistentes, para tener una experiencia de compra dinámica y moderna. | AZ-S3-FE-01 | Alta | 5 |
| US-302 | Como administrador, quiero un dashboard con indicadores y gráficos alimentados por la API, para tomar decisiones sobre ventas, inventario y rendimiento de los videojuegos. | AZ-S3-FE-02 | Alta | 8 |
| US-303 | Como administrador, quiero consultar y gestionar los pedidos de los clientes, para dar seguimiento a cada orden y cambiar su estado. | AZ-S3-FE-03 | Alta | 5 |
| US-304 | Como cliente, quiero generar una orden desde el carrito y ver su confirmación, sin ingresar datos de pago, para completar mi compra. | AZ-S3-FE-05, AZ-S3-BE-02 | Alta | 6 |
| US-305 | Como equipo, queremos un motor de merchandising que use ventas e inventario reales para definir destacados y ofertas, para mostrar los títulos más relevantes con promociones controladas. | AZ-S3-BE-01 | Alta | 5 |
| US-306 | Como visitante, quiero ver una página principal con secciones dinámicas de destacados y ofertas, para descubrir los videojuegos más relevantes. | AZ-S3-BE-04 | Alta | 3 |
| US-307 | Como administrador, quiero un reporte comercial con rankings de videojuegos más y menos vendidos, para identificar el rendimiento de cada título. | AZ-S3-BE-03 | Alta | 5 |
| US-308 | Como equipo, queremos validar y documentar el frontend y el backend antes de la entrega final, para garantizar la calidad del producto. | AZ-S3-FE-06, AZ-S3-BE-06 | Alta | 6 |

**Total comprometido:** 43 Story Points.

### 2.2. Según capacidad del equipo (prioridad Media)

| ID | Historia / elemento | Origen (issue) | Prioridad | SP |
| --- | --- | --- | --- | --- |
| US-309 | Como usuario, quiero que la aplicación recuerde mis preferencias y mi contexto de navegación, para retomar mi experiencia al volver. | AZ-S3-FE-04 | Media | 3 |
| US-310 | Como administrador, quiero métricas anónimas de comportamiento de los visitantes, para entender cómo se usa la tienda respetando la privacidad. | AZ-S3-BE-05 | Media | 3 |

**Subtotal:** 6 Story Points.

**Total del backlog del Sprint:** 49 Story Points (43 comprometidos + 6 según capacidad), sin contar los nueve issues trasladados del Sprint 2.

## 3. Descomposición de actividades

Las estimaciones y responsables son la propuesta inicial del equipo; se confirman durante la reunión de planificación.

### 3.1. Backend

| ID | Actividad | Responsable | Estimación |
| --- | --- | --- | --- |
| TASK-301 | Motor de merchandising dinámico y promociones inteligentes (AZ-S3-BE-01) | Cristian | 10 h |
| TASK-302 | Formalizar la generación de pedidos sin pasarela de pago externa (AZ-S3-BE-02) | Cristian | 6 h |
| TASK-303 | Reportes comerciales con rendimiento por videojuego (AZ-S3-BE-03) | Katherine | 10 h |
| TASK-304 | Endpoint de escaparate dinámico `GET /api/v1/catalogo/escaparate/` (AZ-S3-BE-04) | Katherine | 6 h |
| TASK-305 | Registro anónimo de comportamiento y métricas de navegación (AZ-S3-BE-05) | Katherine | 6 h |
| TASK-306 | Pruebas de integración y documentación del backend (AZ-S3-BE-06) | Katherine | 6 h |

**Subtotal backend:** 44 h.

### 3.2. Frontend

| ID | Actividad | Responsable | Estimación |
| --- | --- | --- | --- |
| TASK-307 | Sistema global de animaciones y transiciones (AZ-S3-FE-01) | Luisa | 10 h |
| TASK-308 | Dashboard administrativo y visualización de métricas (AZ-S3-FE-02) | Luisa | 16 h |
| TASK-309 | Gestión administrativa de pedidos (AZ-S3-FE-03) | Juan | 10 h |
| TASK-310 | Persistencia del contexto y preferencias del usuario (AZ-S3-FE-04) | Juan | 6 h |
| TASK-311 | Compra interna y confirmación de órdenes sin pasarela (AZ-S3-FE-05) | Juan | 6 h |
| TASK-312 | Validación final del frontend, responsive y accesibilidad (AZ-S3-FE-06) | Luisa | 6 h |

**Subtotal frontend:** 54 h.

**Total estimado:** 98 horas (86 h del compromiso y 12 h según capacidad), sin contar los issues trasladados del Sprint 2.

## 4. Criterios de aceptación

**US-301**

- [ ] Existe una estrategia global y reutilizable de animaciones y transiciones.
- [ ] Las transiciones funcionan en las rutas principales y las tarjetas e interacciones tienen feedback visual.
- [ ] Se respeta `prefers-reduced-motion` y las animaciones no bloquean las acciones del usuario.

**US-302**

- [ ] Solo los administradores acceden al dashboard; los clientes son redirigidos.
- [ ] Los indicadores y gráficos provienen de la API real (`/reportes/dashboard/`, `/ventas/`, `/inventario/`, `/videojuegos/`) y los filtros por fecha funcionan.
- [ ] La interfaz funciona en escritorio y móvil, en modo claro y oscuro.

**US-303**

- [ ] El administrador consulta todas las órdenes con filtros, búsqueda, detalle e historial de estados.
- [ ] Las transiciones se validan desde el backend y se manejan los errores de autorización y validación.
- [ ] Un cliente nunca puede consultar órdenes ajenas.

**US-304**

- [ ] El usuario genera una orden desde el carrito o con *Comprar ahora*; queda asociada a su cuenta y aparece en su historial.
- [ ] Se muestra la confirmación con el identificador y no se solicita información de pago.
- [ ] Las operaciones son transaccionales, validan inventario y no generan órdenes duplicadas (doble clic o solicitudes repetidas).
- [ ] Los reportes distinguen pedidos de ventas efectivamente confirmadas.
- [ ] Las pruebas cubren creación, repetición, cancelación y concurrencia.

**US-305**

- [ ] El algoritmo usa ventas e inventario reales, e identifica los títulos más vendidos y los de bajo rendimiento.
- [ ] Las promociones respetan el descuento máximo y el precio mínimo configurables, no son acumulativas y no alteran el precio base.
- [ ] Los productos agotados o inactivos no aparecen como ofertas comprables.
- [ ] Los pesos de la puntuación son configurables y están documentados; la lógica está separada de las vistas y cuenta con pruebas automatizadas.

**US-306**

- [ ] El endpoint devuelve secciones comerciales diferenciadas (destacados, ofertas y novedades) provenientes del algoritmo, sin productos duplicados.
- [ ] La selección puede variar entre consultas sin perder relevancia; el contrato y la estrategia de caché están documentados.
- [ ] Existen pruebas automatizadas.

**US-307**

- [ ] `GET /api/v1/reportes/comercial/` calcula rankings desde datos reales, con filtros por periodo, categoría y plataforma.
- [ ] Las ventas canceladas no se contabilizan y los videojuegos sin ventas se representan correctamente.
- [ ] El endpoint exige permisos administrativos y su contrato OpenAPI está documentado.

**US-308**

- [ ] Frontend: `npm run build`, `npm run lint` y `npm run test` finalizan correctamente, sin errores críticos en consola.
- [ ] Backend: `pytest`, `ruff check` y `makemigrations --check --dry-run` pasan; la CI finaliza correctamente y Docker Compose levanta.
- [ ] `docs/api/API.md`, `docs/api/openapi.yaml` y el README del backend reflejan los endpoints reales.

**US-309**

- [ ] El usuario recupera preferencias y contexto de navegación tras recargar o reabrir el navegador.
- [ ] No se almacenan credenciales ni tokens en Local Storage y se respeta el consentimiento de cookies.
- [ ] La aplicación funciona con el almacenamiento deshabilitado.

**US-310**

- [ ] Los eventos permitidos se registran con identificadores seudónimos y sin datos sensibles.
- [ ] Se respeta el consentimiento y existen límites de frecuencia en el endpoint.
- [ ] Se pueden consultar agregaciones administrativas y las pruebas cubren eventos válidos e inválidos.

## 5. Definición de Terminado

- [ ] Cumple criterios de aceptación.
- [ ] `pytest` (backend) y `npm test` (frontend) se ejecutan sin errores.
- [ ] El pipeline de CI pasa sin errores.
- [ ] Pull Request revisado por otro integrante.
- [ ] Probado manualmente contra el backend (Docker Compose).
- [ ] Documentación actualizada (`docs/api/API.md`, `docs/api/openapi.yaml`, README).
- [ ] Issue movido a Done en GitHub Projects.

## 6. Plan de trabajo

| Fecha | Actividad |
| --- | --- |
| 2026-11-30 | Reunión con el Project Owner (ACT-MIN-003) y planificación |
| 2026-12-01 | Creación del milestone, etiquetas e issues en GitHub; traslado de los issues pendientes del Sprint 2; asignación de responsables |
| 2026-12-01 al 2026-12-04 | Motor de merchandising (US-305), pedidos sin pasarela (US-304, backend), sistema de animaciones (US-301) y base del dashboard (US-302) |
| 2026-12-07 | Revisión de avance con el Project Owner |
| 2026-12-07 al 2026-12-11 | Escaparate (US-306), reporte comercial (US-307), integración del dashboard con el nuevo reporte (US-302), gestión de pedidos y compra interna en frontend (US-303, US-304) |
| 2026-12-08 al 2026-12-11 | Trabajo según capacidad: persistencia de preferencias y registro de comportamiento (US-309, US-310) |
| 2026-12-12 al 2026-12-13 | Validaciones finales de frontend y backend y documentación (US-308) |
| 2026-12-14 | Cierre de Pull Requests, Sprint Review, Retrospectiva y entrega final |

## 7. Riesgos

| ID | Riesgo | Impacto | Acción |
| --- | --- | --- | --- |
| RISK-301 | El compromiso (43 SP, 86 h) más los nueve issues trasladados del Sprint 2 puede superar la capacidad del equipo en un Sprint de dos semanas. | Alto | Trabajar en el orden de prioridad, revisar el avance el 7-12 y dejar fuera lo de prioridad Media con aprobación del Project Owner. |
| RISK-302 | El escaparate (AZ-S3-BE-04) depende del motor de merchandising (AZ-S3-BE-01); un retraso bloquea la página principal dinámica. | Alto | Entregar BE-01 en la primera semana y acordar el contrato de respuesta con el frontend desde el inicio. |
| RISK-303 | Quitar la pasarela de pago puede dejar flujos, reportes o pruebas que aún dependen de pagos y webhooks. | Medio | Revisar el flujo completo de carrito, pedidos y ventas, y cubrir creación, repetición, cancelación y concurrencia con pruebas. |
| RISK-304 | El dashboard depende del nuevo reporte comercial, que puede no estar listo cuando se construya la interfaz. | Medio | Integrar primero los endpoints existentes y sumar el reporte comercial cuando esté disponible, sin datos codificados. |
| RISK-305 | La validación final y la documentación quedan al cierre y pueden detectar errores sin tiempo de corregirlos. | Medio | Ejecutar pruebas de forma continua durante el Sprint y reservar el 12 y 13 de diciembre solo para validación y correcciones. |
| RISK-306 | El registro de comportamiento y las cookies requieren manejar consentimiento y privacidad de forma coherente entre frontend y backend. | Medio | Definir el contrato de consentimiento entre AZ-S3-FE-04 y AZ-S3-BE-05 antes de implementar. |

## 8. Acuerdos

- Una rama por issue (`feature/AZ-S3-BE-NN` o `feature/AZ-S3-FE-NN`).
- PR revisado por otro integrante y con CI en verde.
- Actualizar el tablero al mover cada issue.
- Consultar al Project Owner antes de agregar alcance.
- No se integra ninguna pasarela de pago externa: la compra genera directamente un pedido.
- Agregar los issues del Sprint 3 al GitHub Project #3 y asignarlos a la iteración correspondiente.

## 9. Aprobación

| Participante | Rol | Fecha |
| --- | --- | --- |
| Miguel Ángel Herrera Luján | Project Owner | 2026-12-01 |
| Cristian Camilo Cortés Ortiz | Scrum Master | 2026-12-01 |
| Kathe005 | Developer | 2026-12-01 |
| luisanorena25 | Developer | 2026-12-01 |
| juanperezarana-wq | Developer | 2026-12-01 |
