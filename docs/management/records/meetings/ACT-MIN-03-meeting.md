# ACT-MIN-003 — Acta de reunión de planeación y definición de requerimientos del Sprint 3

## 1. Información general

| Campo | Descripción |
| --- | --- |
| Código del acta | ACT-MIN-003 |
| Nombre de la reunión | Reunión de planeación y definición de requerimientos — Sprint 3 |
| Fecha de la reunión | 30 de noviembre de 2026 |
| Hora de inicio | 7:00 p. m. |
| Hora de finalización | 7:40 p. m. |
| Duración | 40 minutos |
| Proyecto | Arcakane Zone |
| Modalidad | Remota |
| Responsable de la reunión | Miguel Ángel Herrera Luján |
| Tipo de reunión | Planeación, priorización y compromiso del Sprint 3 |
| Periodo del Sprint | 1 de diciembre al 14 de diciembre de 2026 |

## 2. Participantes

| Nombre completo | Rol | Asistencia |
| --- | --- | --- |
| Miguel Ángel Herrera Luján | Project Owner | Presente |
| Cristian Camilo Cortés Ortiz | Scrum Master / Developer | Presente |

**Total de participantes:** 2 **Asistentes:** 2 **Ausentes:** 3

## 3. Objetivo de la reunión

Definir con el Project Owner el alcance del Sprint 3, que corresponde a la entrega final del proyecto. El Sprint 3 tiene tres frentes: completar la experiencia comercial de la tienda (animaciones, compra interna, persistencia de preferencias), construir el panel administrativo con métricas y gestión de pedidos, y fortalecer el backend con un motor de merchandising dinámico, reportes comerciales ampliados, registro de comportamiento, pruebas de integración y documentación.

## 4. Agenda

1. Estado del Sprint 2 y trabajo pendiente por trasladar.
2. Requerimientos del Sprint 3 definidos por el Project Owner.
3. Priorización, dependencias y asignación del equipo.
4. Acuerdos y compromisos.

## 5. Desarrollo de la reunión

### 5.1. Estado del Sprint 2 y trabajo trasladado

El Scrum Master informó que quedaron nueve issues del Sprint 2 sin finalizar (#60, #61, #62, #63, #66, #67, #68, #78 y #79). Se acordó trasladarlos al Sprint 3, retirándoles la etiqueta `sprint-2` y asignándoles el milestone «Sprint 3» y la etiqueta `sprint-3`.

### 5.2. Requerimientos definidos por el Project Owner

El Project Owner indicó que la prioridad es llegar a la entrega final con un flujo comercial completo, un panel administrativo funcional y un backend documentado y probado. Se aclaró que Arkane Zone es un proyecto académico, por lo que **no se integrará ninguna pasarela de pago externa**: la compra genera directamente un pedido asociado al cliente.

**Frontend**

| ID | Requerimiento | Prioridad | SP | Responsable |
| --- | --- | --- | --- | --- |
| AZ-S3-FE-01 | Sistema global de animaciones y transiciones (Motion para React, respeto de `prefers-reduced-motion`). | Alta | 5 | Luisa Norena (luisanorena25) |
| AZ-S3-FE-02 | Dashboard administrativo y visualización de métricas con datos reales de la API. | Alta | 8 | Luisa Norena (luisanorena25) |
| AZ-S3-FE-03 | Gestión administrativa de pedidos: listado, filtros, detalle, historial y transiciones. | Alta | 5 | Juan Pérez (juanperezarana-wq) |
| AZ-S3-FE-04 | Persistencia del contexto y preferencias del usuario (Local Storage y cookies con consentimiento). | Media | 3 | Juan Pérez (juanperezarana-wq) |
| AZ-S3-FE-05 | Compra interna y confirmación de órdenes sin pasarela. | Alta | 3 | Juan Pérez (juanperezarana-wq) |
| AZ-S3-FE-06 | Validación final del frontend: responsive, accesibilidad, pruebas, lint y build. | Alta | 3 | Luisa Norena (luisanorena25) |

**Total frontend:** 27 SP

**Backend**

| ID | Requerimiento | Prioridad | SP | Responsable |
| --- | --- | --- | --- | --- |
| AZ-S3-BE-01 | Motor de merchandising dinámico y promociones inteligentes. | Alta | 5 | Cristian Cortés (Cristianco9) |
| AZ-S3-BE-02 | Formalizar la generación de pedidos sin pasarela de pago externa. | Alta | 3 | Cristian Cortés (Cristianco9) |
| AZ-S3-BE-03 | Ampliar reportes comerciales con rendimiento por videojuego (`GET /api/v1/reportes/comercial/`). | Alta | 5 | Katherine Arboleda (Kathe005) |
| AZ-S3-BE-04 | Endpoint de escaparate dinámico para la página principal (`GET /api/v1/catalogo/escaparate/`). | Alta | 3 | Katherine Arboleda (Kathe005) |
| AZ-S3-BE-05 | Registro anónimo de comportamiento y métricas de navegación. | Media | 3 | Katherine Arboleda (Kathe005) |
| AZ-S3-BE-06 | Pruebas de integración y documentación del backend (API.md, OpenAPI, README). | Alta | 3 | Katherine Arboleda (Kathe005) |

**Total backend:** 22 SP

**Total de issues nuevos del Sprint 3:** 12 issues, 49 SP (sin contar los nueve issues trasladados del Sprint 2).

### 5.3. Decisiones del Project Owner

- No se implementarán Stripe, PayPal, pasarelas bancarias ni formularios de tarjeta. La compra genera un pedido; los reportes deben distinguir pedidos de ventas efectivamente confirmadas.
- El dashboard administrativo debe estar restringido a administradores y consumir datos reales de la API, sin valores codificados.
- Las promociones automáticas no deben modificar el precio original, deben respetar un descuento máximo y un precio mínimo configurables, y no pueden ser acumulativas.
- Los pesos del algoritmo de puntuación comercial deben ser configurables y estar documentados.
- El registro de comportamiento requiere consentimiento, identificadores seudónimos y política de retención; no se almacenan datos sensibles ni credenciales.
- Los issues del Sprint 3 usan el prefijo `AZ-S3-BE-NN` para backend y `AZ-S3-FE-NN` para frontend, con las etiquetas `enhancement`, `sprint-3`, el área correspondiente y la prioridad.

### 5.4. Capacidad y dependencias

- El Sprint 3 es la entrega final, por lo que se compromete primero el trabajo de prioridad Alta y se toma el de prioridad Media (AZ-S3-FE-04 y AZ-S3-BE-05) según el avance.
- Dependencias principales:
  - AZ-S3-BE-04 depende de AZ-S3-BE-01 (el escaparate expone la selección del motor de merchandising).
  - AZ-S3-FE-02 integrará el nuevo reporte comercial de AZ-S3-BE-03 cuando esté disponible.
  - AZ-S3-FE-05 depende de la formalización del pedido sin pasarela en AZ-S3-BE-02.
  - AZ-S3-FE-04 y AZ-S3-BE-05 comparten el manejo de consentimiento y del identificador anónimo de sesión.
  - AZ-S3-FE-06 y AZ-S3-BE-06 son las validaciones finales y se ejecutan al cierre del Sprint.

### 5.5. Acuerdos y compromisos

| N.º | Acuerdo | Responsable | Fecha límite |
| --- | --- | --- | --- |
| 1 | Crear el milestone «Sprint 3», las etiquetas necesarias y los 12 issues del backlog en GitHub; trasladar los 9 issues pendientes del Sprint 2. | Cristian Camilo Cortés Ortiz | 2026-12-01 |
| 2 | Agregar los issues del Sprint 3 a GitHub Projects (Project #3) y asignarlos a la iteración correspondiente. | Cristian Camilo Cortés Ortiz | 2026-12-01 |
| 3 | Mantener una rama por issue y Pull Requests revisados por otro integrante, con CI en verde. | Todo el equipo | Durante el Sprint |
| 4 | Entregar el motor de merchandising (AZ-S3-BE-01) para habilitar el endpoint de escaparate. | Cristian Camilo Cortés Ortiz | Primera semana del Sprint |
| 5 | Revisión de avance con el Project Owner a mitad del Sprint. | Cristian Camilo Cortés Ortiz | 2026-12-07 |
| 6 | Ejecutar las validaciones finales de frontend y backend (AZ-S3-FE-06 y AZ-S3-BE-06). | Luisa Norena / Katherine Arboleda Ocoro | 2026-12-13 |
| 7 | Realizar la Sprint Review, la Retrospectiva y la entrega final del proyecto. | Todo el equipo | 2026-12-14 |

## 6. Evidencias y recursos

| Recurso | Ubicación |
| --- | --- |
| Repositorio | `https://github.com/Cristianco9/arcakane-zone` |
| GitHub Projects | `https://github.com/users/Cristianco9/projects/3/` |
| Script de creación del Sprint 3 | `create-sprint-3.sh` |
| Contrato de la API | `docs/api/API.md` |
| OpenAPI | `docs/api/openapi.yaml` |
| Acta anterior | `ACT-MIN-002` |

## 7. Aprobación

| Rol | Nombre completo | Asistencia |
| --- | --- | --- |
| Project Owner | Miguel Ángel Herrera Luján | Presente |
| Scrum Master | Cristian Camilo Cortés Ortiz | Presente |
