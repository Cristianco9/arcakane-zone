# Acta de Retrospectiva del Sprint 2

**Código:** ACT-RET-002  
**Proyecto:** Arcakane Zone  
**Sprint:** 2  
**Fecha:** 2026-11-30  
**Scrum Master:** Cristian Camilo Cortés Ortiz  

## 1. Participantes

| Nombre | Rol | Asistencia |
|---|---|---|
| Cristian Camilo Cortés Ortiz | Scrum Master / Developer | Presente |
| Katherine Arboleda Ocoro | Developer | Presente |
| Luisa Maria Noreña Rueda | Developer | Presente |
| Juan José Pérez Arana | Developer | No asistió |

## 2. Evaluación general del Sprint

**Sprint Goal:** Consolidar el backend, fortalecer la seguridad y desarrollar las principales funcionalidades del frontend.

**Percepción general:** El equipo consiguió avances importantes en la consolidación del proyecto. El desarrollo del backend fue satisfactorio, completando las actividades relacionadas con la normalización de la base de datos, los servicios REST, la gestión de inventario, la seguridad, los pagos, los pedidos y la documentación.

En el frontend se logró establecer la arquitectura principal de React y desarrollar varias interfaces fundamentales para la aplicación. Sin embargo, el cumplimiento de las tareas fue desigual entre los integrantes. Luisa completó la mayoría de sus actividades, mientras que Juan presentó un nivel de cumplimiento considerablemente inferior al compromiso adquirido al inicio del sprint.

**Nivel de cumplimiento:** 87,4% (83 de 95 SP estimados).

*Nota: El porcentaje corresponde a los Story Points completados sobre los estimados. No incluye dos issues sin estimación. La medición refleja el balance de ejecución del equipo y no exclusivamente el estado administrativo de los issues en GitHub.*

## 3. ¿Qué funcionó bien?

| ID | Aspecto positivo | Impacto |
|---|---|---|
| POS-001 | La colaboración entre Katherine y Cristian permitió completar las actividades críticas del backend. | Alto |
| POS-002 | La integración de la normalización de la base de datos con los servicios REST permitió consolidar la arquitectura de la aplicación. | Alto |
| POS-003 | La implementación de seguridad, RBAC, protección contra fuerza bruta e idempotencia fortaleció la confiabilidad del sistema. | Alto |
| POS-004 | La implementación de GitHub Actions y las pruebas automatizadas mejoró el proceso de integración continua. | Alto |
| POS-005 | Luisa logró establecer la estructura principal del frontend y avanzar en las interfaces de catálogo, detalle, registro e inicio de sesión. | Alto |
| POS-006 | La documentación OpenAPI facilitó la comprensión y validación de los servicios disponibles en el backend. | Medio |

## 4. ¿Qué dificultades encontramos?

| ID | Dificultad | Causa | Impacto |
|---|---|---|---|
| IMP-001 | El desarrollo del frontend no avanzó de manera uniforme entre los integrantes. | Diferencias en el nivel de compromiso y cumplimiento de las tareas asignadas. | Alto |
| IMP-002 | Cuatro de los cinco issues asignados a Juan no fueron completados. | Falta de seguimiento oportuno, comunicación y cumplimiento de los compromisos adquiridos. | Alto |
| IMP-003 | Algunas interfaces del frontend quedaron pendientes de integración y finalización. | La cantidad de funcionalidades asignadas y la distribución desigual del trabajo. | Alto |
| IMP-004 | La identidad visual y la implementación del modo claro/oscuro no se completaron. | Priorización de las funcionalidades principales del frontend durante el sprint. | Medio |
| IMP-005 | Fue necesario trasladar varias actividades al siguiente sprint. | El alcance comprometido superó la capacidad efectiva de desarrollo en algunas áreas. | Medio |

## 5. ¿Qué podemos mejorar?

| ID | Oportunidad de mejora | Beneficio |
|---|---|---|
| MEJ-001 | Realizar un seguimiento individual más estricto de los issues y sus fechas de entrega. | Detectar retrasos y bloqueos oportunamente. |
| MEJ-002 | Distribuir las tareas considerando la experiencia, disponibilidad y capacidad real de cada integrante. | Mejorar la predictibilidad del sprint. |
| MEJ-003 | Establecer compromisos de comunicación cuando un integrante no pueda completar una tarea. | Evitar que los pendientes se acumulen al cierre del sprint. |
| MEJ-004 | Priorizar la finalización e integración de las funcionalidades existentes antes de incorporar nuevas características. | Garantizar un incremento funcional y coherente. |
| MEJ-005 | Realizar revisiones periódicas de los Pull Requests y de los criterios de aceptación. | Reducir problemas de integración y tareas cerradas sin validación suficiente. |

## 6. Acciones de mejora

| ID | Acción | Responsable | Fecha límite |
|---|---|---|---|
| ACT-001 | Completar las interfaces pendientes de perfil, cambio de contraseña y carrito de compras. | Juan José Pérez Arana | 2026-12-14 |
| ACT-002 | Finalizar la identidad visual y la implementación del modo claro/oscuro. | Luisa Maria Noreña Rueda | 2026-12-14 |
| ACT-003 | Realizar seguimiento periódico del avance de cada integrante mediante GitHub Projects. | Cristian Camilo Cortés Ortiz | Durante el Sprint 3 |
| ACT-004 | Verificar los criterios de aceptación y la integración de las funcionalidades antes de cerrar los issues. | Todo el equipo | Durante el Sprint 3 |
| ACT-005 | Priorizar las actividades de integración, corrección de errores y estabilización para la entrega final. | Todo el equipo | 2026-12-14 |

## 7. Acuerdos

- Las acciones de mejora se registrarán como issues en GitHub Projects y tendrán seguimiento durante el Sprint 3.
- Se mantendrá un seguimiento más frecuente del cumplimiento individual de las tareas asignadas.
- Los issues pendientes del Sprint 2 se incorporarán al backlog del Sprint 3, conservando su trazabilidad y criterios de aceptación.
- Ninguna actividad se considerará terminada únicamente por el cierre administrativo de un issue; deberá cumplir sus criterios de aceptación y contar con la validación correspondiente.
- Se priorizará la finalización de las funcionalidades existentes, la integración del frontend y backend, la corrección de errores y la preparación de la entrega final.
- El Sprint 3 será el último ciclo de desarrollo planificado para el proyecto, por lo que no se incorporarán funcionalidades adicionales que comprometan su finalización.