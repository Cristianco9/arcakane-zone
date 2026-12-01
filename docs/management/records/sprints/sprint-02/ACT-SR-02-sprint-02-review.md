# Acta de Revisión del Sprint 2

**Código:** ACT-SR-002  
**Proyecto:** Arcakane Zone  
**Sprint:** 2  
**Periodo:** 2026-11-16 al 2026-11-30  
**Fecha de revisión:** 2026-11-30  
**Scrum Master:** Cristian Camilo Cortés Ortiz  
**Project Owner:** Miguel Ángel Herrera Luján  

## 1. Participantes

| Nombre | Rol | Asistencia |
|---|---|---|
| Miguel Ángel Herrera Luján | Project Owner | Remota |
| Cristian Camilo Cortés Ortiz | Scrum Master / Developer | Remota |
| Katherine Arboleda Ocoro | Developer | Remota |
| Luisa Maria Noreña Rueda | Developer | Remota |
| Juan José Pérez Arana | Developer | no asistió |

## 2. Objetivo del Sprint (evaluado)

Consolidar la arquitectura y las funcionalidades del backend, integrar los cambios de normalización de la base de datos, fortalecer la seguridad y autorización, completar los servicios de inventario, pagos y pedidos, y avanzar en la construcción del frontend con React.

El sprint también contempló la implementación de las principales interfaces de usuario, incluyendo catálogo, inicio, autenticación, recuperación de contraseña, perfil y carrito de compras.

**Resultado general:**

El objetivo se alcanzó parcialmente, con un avance significativo en el backend y en las funcionalidades principales del frontend.

- **Backend:** Se completaron los 15 issues planificados, incluyendo las actividades compartidas entre Katherine y Cristian.
- **Frontend - Luisa:** Se completaron 6 de los 8 issues asignados. Quedaron pendientes dos actividades relacionadas con la identidad visual y el modo claro/oscuro.
- **Frontend - Juan:** Se completó únicamente 1 de los 5 issues asignados. Las otras cuatro actividades no alcanzaron los resultados esperados.

En términos de estimación, se completaron **83 de los 95 Story Points estimados**, sin incluir dos issues adicionales que no tenían estimación registrada.

## 3. Revisión de elementos del Sprint Backlog

| ID / Grupo | Elemento | Responsable(s) | Estado evaluado | SP planificados | SP completados |
|---|---|---|---|---:|---:|
| AZ-S2-BE-01 a BE-06, BE-07, BE-10, BE-14 | Normalización, API, inventario, seguridad, pagos, CI y recuperación de contraseña (#43–#51) | Katherine | Done | 36 | 36 |
| AZ-S2-BE-08, BE-09, BE-11, BE-12, BE-13, BE-15 | Gestión de usuarios, observabilidad, carrito, pasarela, pedidos y OpenAPI (#52–#57) | Katherine / Cristian | Done | 22 | 22 |
| AZ-S2-FE-00 a FE-05 | Base del frontend, Home, catálogo, detalle, registro e inicio de sesión (#58–#63) | Luisa | Done | 23 | 23 |
| AZ-S2-FE-06 a FE-10 | Recuperación de contraseña, nueva contraseña, perfil, cambio de contraseña y carrito (#64–#68) | Juan | Parcial: 1 de 5 | 14 | 2 |
| AZ-S2-FE-11 y FE-12 | Identidad visual y modo claro/oscuro (#78–#79) | Luisa | Pending | Sin estimar | 0 |
| **Total** | **28 issues** | **Equipo** | **22 completados / 6 pendientes** | **95 + 2 sin estimar** | **83** |

**Distribución del cumplimiento por integrante:**

| Integrante | Issues asignados | Issues completados | Issues pendientes |
|---|---:|---:|---:|
| Katherine Arboleda | 15 (incluye 6 compartidos) | 15 | 0 |
| Cristian Camilo Cortés | 6 compartidos | 6 | 0 |
| Luisa Maria Noreña | 8 | 6 | 2 |
| Juan José Pérez | 5 | 1 | 4 |

**Nota sobre la medición:** Los seis issues de backend compartidos entre Katherine y Cristian se contabilizan una sola vez en el total del proyecto. Los dos issues de identidad visual de Luisa no tenían Story Points registrados, por lo que no se incluyen en el denominador de 95 SP.

Asimismo, algunos issues del frontend permanecían abiertos en GitHub o fueron trasladados al milestone Sprint 3. Para esta revisión se utiliza el resultado de ejecución reportado por el equipo, no exclusivamente el estado administrativo de GitHub.

## 4. Incremento desarrollado

| ID | Funcionalidad | Evidencia |
|---|---|---|
| INC-001 | Integración de la cadena de normalización de base de datos y adaptación de los servicios de la API REST. | Issues #43 y #44 |
| INC-002 | Exposición del libro mayor de inventario mediante endpoints administrativos y mecanismos de trazabilidad. | Issue #45 |
| INC-003 | Implementación de autorización granular basada en roles y matriz de permisos por endpoint. | Issue #46 |
| INC-004 | Fortalecimiento de pagos mediante concurrencia e idempotencia. | Issue #47 |
| INC-005 | Implementación de integración continua con GitHub Actions, pruebas, cobertura y validaciones de despliegue. | Issue #48 |
| INC-006 | Protección contra fuerza bruta, throttling, expiración de tokens y recuperación de contraseñas. | Issues #49, #50 y #51 |
| INC-007 | Mejoras de configuración de producción, observabilidad, registros y healthchecks. | Issue #52 |
| INC-008 | Revalidación de precios y disponibilidad de productos en carrito y checkout. | Issue #53 |
| INC-009 | Gestión administrativa de usuarios y roles mediante la API. | Issue #54 |
| INC-010 | Abstracción del proveedor de pagos y definición del ciclo de vida de los pedidos. | Issues #55 y #56 |
| INC-011 | Documentación interactiva OpenAPI y recursos para pruebas de la API. | Issue #57 |
| INC-012 | Construcción de la base del frontend: router, layout, cliente HTTP, sesión y componentes reutilizables. | Issue #58 |
| INC-013 | Implementación de la página principal con destacados, novedades y videojuegos más vendidos. | Issue #59 |
| INC-014 | Desarrollo de interfaces de catálogo, detalle de videojuegos, registro e inicio de sesión. | Issues #60, #61, #62 y #63 |
| INC-015 | Implementación de la interfaz de nueva contraseña. | Issue #65 |

**Resultado del incremento:**

El equipo consiguió consolidar una parte importante de la arquitectura del sistema y avanzar en la integración entre frontend y backend. Se fortalecieron los mecanismos de seguridad, se ampliaron las capacidades administrativas y se construyeron las principales interfaces comerciales.

El frontend quedó con una base funcional y varias pantallas implementadas, aunque todavía requiere completar algunas funcionalidades de cuenta de usuario, carrito e identidad visual.

## 5. Validación de criterios de aceptación

| Criterio | Resultado |
|---|---|
| Integración de la normalización de la base de datos | Cumplido |
| Adaptación de la API REST al modelo normalizado | Cumplido |
| Exposición y trazabilidad del inventario | Cumplido |
| Fortalecimiento de seguridad y autorización RBAC | Cumplido |
| Concurrencia e idempotencia en pagos | Cumplido |
| Implementación de CI y validaciones automatizadas | Cumplido |
| Mejoras de observabilidad y configuración de producción | Cumplido |
| Servicios administrativos de usuarios, roles y pedidos | Cumplido |
| Documentación OpenAPI | Cumplido |
| Base arquitectónica del frontend React | Cumplido |
| Página principal, catálogo y detalle de videojuegos | Cumplido según revisión del equipo |
| Registro e inicio de sesión | Cumplido según revisión del equipo |
| Recuperación y cambio de contraseña | Parcial |
| Perfil de usuario y carrito de compras | Pendiente |
| Identidad visual y modo claro/oscuro | Pendiente |

## 6. Retroalimentación del Project Owner

No se ha proporcionado una declaración textual adicional del Project Owner para esta acta. Se registran las siguientes observaciones derivadas de la revisión del incremento:

- **Aspectos satisfactorios:** El equipo logró completar las actividades del backend, incluyendo cambios importantes en arquitectura, seguridad, inventario, pagos y documentación. También se reconoce el avance de Luisa en la construcción de las interfaces principales del frontend.
- **Observaciones sobre el frontend:** Es necesario completar las funcionalidades pendientes de perfil, carrito y experiencia visual para garantizar una experiencia de usuario integral.
- **Observaciones sobre la distribución del trabajo:** Se evidenció una diferencia importante en el nivel de cumplimiento entre los integrantes. Mientras Katherine y Cristian completaron sus responsabilidades y Luisa avanzó en la mayoría de las suyas, Juan no cumplió con cuatro de las cinco actividades asignadas.
- **Recomendación:** Mejorar el seguimiento individual de los compromisos, identificar bloqueos con anticipación y establecer mecanismos de comunicación más oportunos durante el desarrollo del Sprint 3.

## 7. Pendientes

| ID | Pendiente | Acción |
|---|---|---|
| PEND-001 | Completar refactorización de identidad visual y textos de interfaz (#78). | Trasladar al Sprint 3. |
| PEND-002 | Implementar persistencia y alternancia entre modo claro y oscuro (#79). | Trasladar al Sprint 3. |
| PEND-003 | Completar interfaz de recuperación de contraseña (#64). | Mantener como pendiente y revisar su estado real de aceptación. |
| PEND-004 | Completar interfaz de perfil de usuario (#66). | Trasladar al Sprint 3. |
| PEND-005 | Completar interfaz de cambio de contraseña (#67). | Trasladar al Sprint 3. |
| PEND-006 | Completar interfaz del carrito de compras (#68). | Trasladar al Sprint 3. |

**Observación sobre Juan Pérez:** El issue #65, correspondiente a la interfaz de nueva contraseña, se reconoce como su única actividad completada. Los otros cuatro issues no se consideran entregados, independientemente de que alguno figure administrativamente como cerrado en GitHub. En particular, el issue #64 requiere revisar sus criterios de aceptación, que aparecen sin completar.

## 8. Acuerdos

- Se reconoce como completado el trabajo de backend desarrollado por Katherine y Cristian.
- Se reconoce el cumplimiento de seis de los ocho issues asignados a Luisa.
- Los dos pendientes de Luisa se incorporan al trabajo del Sprint 3.
- Los cuatro issues no completados por Juan deben continuar identificados como trabajo pendiente y no contabilizarse como incremento terminado.
- Los issues que se consideraron completados durante esta revisión deberán reflejarse correctamente en el seguimiento administrativo del proyecto.
- El Sprint 3 se enfocará en finalizar las funcionalidades restantes, completar la integración del sistema, corregir errores y preparar la entrega final.
- No se incorporarán funcionalidades adicionales que desvíen el esfuerzo de la finalización del proyecto.

## 9. Aprobación

| Participante | Rol | Fecha |
|---|---|---|
| Miguel Ángel Herrera Luján | Project Owner | 2026-11-30 |
| Cristian Camilo Cortés Ortiz | Scrum Master | 2026-11-30 |
| Katherine Arboleda Ocoro | Developer | 2026-11-30 |
| Luisa Maria Noreña Rueda | Developer | 2026-11-30 |