# Hoja de ruta de Gestor Green Time

Las fases organizan los [requerimientos](REQUERIMIENTOS.md) y pueden dividirse en actividades pequeñas. El orden y el alcance podrán evolucionar mediante decisiones aprobadas. Los estados indican avance de fase. Los entregables previstos se limitan al alcance que Green Time valide en cada incremento.

## Fases

### 00 · Infraestructura tecnológica — Completada

- **Objetivo** — Disponer de una base técnica para el desarrollo.
- **Alcance** — Next.js con App Router, TypeScript, Tailwind CSS, PostgreSQL y Drizzle.
- **Dependencias** — Entorno local y repositorio.
- **Entregables** — Aplicación inicial en src/app/, conexión validada, scripts de verificación y documentación técnica.
- **Aceptación** — La base compila, supera las verificaciones de código y permite comprobar la conexión local.
- **Decisiones pendientes** — Ninguna para cerrar la infraestructura inicial. El seguimiento de dependencias figura en [Decisiones](DECISIONES.md).

### 01 · Diseño funcional inicial — En curso

- **Objetivo** — Acordar el alcance y ordenar los incrementos.
- **Alcance** — Contexto operativo, requerimientos, decisiones abiertas y fases.
- **Dependencias** — 00 y consultas con el propietario.
- **Entregables** — Catálogo inicial de requerimientos y hoja de ruta.
- **Aceptación** — Green Time revisa y aprueba ambos documentos. Su elaboración por sí sola no cierra la fase.
- **Decisiones pendientes** — Validar la clasificación inicial y las prioridades de desarrollo.

### 02 · Administración y seguridad — Completada

- **Objetivo** — Controlar el acceso e identificar responsables.
- **Alcance** — RF-ADM y protección de operaciones en el servidor.
- **Dependencias** — 01 y validación de responsabilidades.
- **Entregables** — Gestión de cuentas, autenticación y autorización.
- **Aceptación** — Una cuenta activa realiza las acciones permitidas, las restricciones se aplican en el servidor y se identifica al responsable.
- **Seguimiento funcional** — La matriz de roles por función operativa (RF-ADM-004) sigue pendiente de validación con Oscar al definir los procesos.

| Actividad | Alcance | Estado |
| --- | --- | --- |
| 2.1 | Diseño funcional de usuarios y roles | Completada |
| 2.2.1 | Evaluación técnica de Better Auth | Completada |
| 2.2.2 | Consolidación del modelo y reglas de negocio | Completada |
| 2.3.1 | Instalación de Better Auth y configuración inicial | Completada |
| 2.3.2 | Generación y revisión del esquema | Completada |
| 2.3.3 | Primera migración PostgreSQL | Completada |
| 2.3.3.A | Generación de la migración | Completada |
| 2.3.3.B | Revisión y aprobación | Completada |
| 2.3.3.C | Ejecución y verificación | Completada |
| 2.4 | Infraestructura transversal de validación y errores | Completada |
| 2.4.1 | Gestión centralizada de errores | Completada |
| 2.4.2 | Validaciones reutilizables | Completada |
| 2.4.3 | Contratos de comunicación | Completada |
| 2.4.4 | Pruebas automatizadas | Completada |
| 2.5 | Autenticación y autorización | Completada y aprobada |
| 2.5.1 | Integración funcional de Better Auth | Completada |
| 2.5.1.A | Preparación del entorno PostgreSQL TEST | Completada |
| 2.5.1.B | Infraestructura de pruebas de integración | Completada |
| 2.5.1.C | Integración funcional de Better Auth | Completada |
| 2.5.2 | Gestión de sesiones | Completada |
| 2.5.3 | Catálogo de permisos y rol administrador | Completada |
| 2.5.4 | Autorización RBAC | Completada y aprobada |
| 2.5.5 | Auditoría | Completada y aprobada |
| 2.5.6 | Creación controlada de usuarios | Completada y aprobada |
| 2.5.6.A | Aprovisionamiento transaccional y credenciales temporales | Completada y aprobada |
| 2.5.6.B | Servicio empresarial de creación de usuarios | Completada y aprobada |
| 2.5.7 | Gestión de contraseñas | Completada y aprobada |
| 2.5.7.A | Infraestructura transaccional de credenciales | Completada y aprobada |
| 2.5.7.B | Cambio obligatorio y voluntario de contraseña | Completada y aprobada |
| 2.5.7.C | Restablecimiento administrativo de contraseña | Completada y aprobada |
| 2.5.8 | Primer administrador e integración | Completada y aprobada |
| 2.5.8.A | Inicialización segura del primer administrador | Completada y aprobada |
| 2.5.8.B | Integración HTTP y controles de seguridad | Completada y aprobada |
| 2.5.8.B.1 | Infraestructura de seguridad HTTP y limitación de solicitudes | Completada y aprobada |
| 2.5.8.B.2 | Exposición controlada de endpoints e integración HTTP | Completada y aprobada |
| 2.5.8.C | Validación integral e inicialización de DEV | Completada y aprobada |
| 2.5.8.C.1 | Verificación previa a la inicialización | Completada y aprobada |
| 2.5.8.C.2 | Inicialización interactiva del primer administrador en DEV | Completada y aprobada |
| 2.5.8.C.3 | Validación funcional y cierre | Completada y aprobada |
| 2.5.8.C.3.1 | Validación persistente del primer administrador | Completada y aprobada |
| 2.5.8.C.3.2.A | Instrumento de diagnóstico | Completada y aprobada |
| 2.5.8.C.3.2.B | Ejecución funcional real | Completada y aprobada |
| 2.5.8.C.3.2.C | Verificación persistente y cierre | Completada y aprobada |
| 2.6 | Layout principal y rutas protegidas | Completada y aprobada |
| 2.6.1 | Diseño visual, identidad gráfica y experiencia de usuario. | Completada y aprobada |
| 2.6.2 | Componentes visuales y estilos transversales. | Completada y aprobada |
| 2.6.2.A | Identidad gráfica | Completada y aprobada |
| 2.6.2.B | Fundamentos visuales | Completada y aprobada |
| 2.6.2.C | Componentes básicos | Completada y aprobada |
| 2.6.3 | Inicio de sesión | Completada y aprobada |
| 2.6.3.A | Implementación visual del formulario de inicio de sesión | Completada y aprobada |
| 2.6.3.B | Integración funcional con autenticación, sesiones y gestión de errores | Completada y aprobada |
| 2.6.3.C | Validación integral en navegador, autenticación real controlada y cierre | Completada y aprobada |
| 2.6.4 | Cambio obligatorio de contraseña | Completada y aprobada |
| 2.6.4.A | Implementación visual | Completada y aprobada |
| 2.6.4.B | Integración funcional | Completada y aprobada |
| 2.6.4.C | Validación integral y cierre | Completada y aprobada |
| 2.6.5 | Layout privado, encabezado y menú de navegación. | Completada y aprobada |
| 2.6.6 | Protección de rutas y navegación basada en permisos. | Completada y aprobada |
| 2.6.7 | Página inicial del espacio de trabajo y estados de acceso. | Completada y aprobada |
| 2.6.8 | Validación funcional desde navegador y cierre. | Completada y aprobada |
| 2.7 | Gestión de usuarios y roles | Completada y aprobada funcionalmente por Oscar |
| 2.8 | Validación integral | Completada sin bloqueantes para la fase 02 |

#### Cierre de la fase 02

**2.7.** Oscar creó roles personalizados, asignó permisos y roles a usuarios nuevos y validó el acceso con contraseña temporal y cambio obligatorio. Con `users.read` pudo listar usuarios sin habilitar acciones no autorizadas. El acceso directo a `/admin/roles` estaba restringido. Al conceder `roles.read` obtuvo acceso sin reiniciar sesión y al revocarlo volvió a quedar restringido al recargar.

**2.8.** Se contrastaron los [requerimientos confirmados](REQUERIMIENTOS.md) con la validación anterior, los resultados previos de 2.5 y 2.6 y la revisión de los servicios y casos de prueba existentes. No se repitieron las suites ni se modificaron datos.

| Criterio aceptado | Evidencia |
| --- | --- |
| Cuenta activa y acciones permitidas (RF-ADM-001, 002 y 005) | Alta privada y autenticación validadas. El servicio de usuarios controla la activación y revoca sesiones al inactivar. `tests/http/users.test.ts` cubre cambios de estado y bajas concurrentes. |
| Restricciones en el servidor (RF-ADM-003) | Permisos efectivos por solicitud según roles activos. Los servicios revalidan la autoridad bajo bloqueo. Las pruebas HTTP de usuarios y roles contemplan autoescalamiento, protección de SYSTEM_ADMIN y conservación del último administrador. |
| Responsable identificado (RF-ADM-006) | Las escrituras administrativas toman el actor de la sesión y registran la evidencia en la misma transacción. `tests/integration/audit.test.ts` comprueba la identidad registrada y las pruebas administrativas cubren la reversión. |

Oscar confirmó la reconstrucción en Windows 10 con PostgreSQL 19.0 mediante migraciones y scripts existentes, las conexiones y el aislamiento de DEV y TEST, el administrador inicial y el acceso al aplicativo.

**Antes de producción** quedan los controles de infraestructura, recuperación, eventos fallidos, privilegios de auditoría y dependencias detallados en [Decisiones](DECISIONES.md). El cierre acredita el alcance funcional de la fase en desarrollo.

#### Antecedentes de implementación

La [guía oficial de diseño visual](DISENO_VISUAL.md) orienta 2.6. La división en actividades es organizativa. Toda ruta privada debe tener protección efectiva en el servidor desde que se exponga, incluso antes de 2.6.6. 2.6.2.A incorpora la marca y la portada provisional. 2.6.2.B integra los fundamentos visuales y Lucide React. 2.6.2.C aporta los cinco componentes básicos. 2.6.3.A los reúne en `/login`. 2.6.3.B habilita el inicio y cierre de sesión con estados provisionales de acceso. En 2.6.3.C Oscar validó el recorrido con su cuenta real de administrador en DEV. El dictamen final fue **VALIDACIÓN INTEGRAL CONFORME**. La portada `/` se conserva. En 2.6.5, `/home` ofrece un inicio sencillo protegido en el servidor. En 2.6.6 el servidor aplica una política común al acceso directo y al menú. La página existente satisface 2.6.7 con saludo, fecha y acceso según la sesión, sin indicadores ficticios ni enlaces a módulos futuros. Para 2.6.8 se reutilizaron los recorridos aprobados de autenticación, cambio obligatorio y navegación, y se completó la [verificación de cookies y acceso privado](ARQUITECTURA.md).

- **2.5.1.C** cubre identidades sintéticas, almacenamiento de credenciales, autenticación nativa, persistencia y recuperación de sesiones y la [política Unicode](DECISIONES.md).
- **2.5.2** aplica vigencia, revocación, validación de usuarios activos y restricciones de acceso según el estado de las credenciales.
- **2.5.3** define los permisos en código y sincroniza el catálogo y el rol administrador del sistema. La inicialización de DEV fue autorizada, ejecutada y verificada.
- **2.5.4** aporta resolución de permisos efectivos y comprobaciones RBAC por solicitud. El alta ya aplica la delegación transaccional. En 2.7 se extendieron los controles a la gestión de usuarios y roles.
- **2.5.5** aporta contratos y registro transaccional de auditoría. Los módulos futuros deberán integrarlo en sus escrituras.
- **2.5.6.A** crea identidad inactiva y credencial en una transacción inyectada. Incluye generación de claves temporales y control de duplicados.
- **2.5.6.B** coordina autorización, concurrencia administrativa, autoridad delegable, roles, vencimiento, activación y auditoría. La entrega de la temporal exige un COMMIT exitoso.
- **2.5.7.A** reutiliza la política Unicode y coordina la verificación y sustitución privada de credenciales con el inicio de sesión.
- **2.5.7.B** unifica cambio obligatorio y voluntario con revalidación, revocación y auditoría.
- **2.5.7.C** restablece credenciales con autorización, protección de disponibilidad administrativa para esta operación, emisión temporal, revocación y auditoría.
- **2.5.8.A** implementa la inicialización única desde terminal y la verifica en TEST. Incluye dos correcciones del alta ordinaria, la protección de SYSTEM_ADMIN y la autorización transaccional desde la consulta inicial hasta la comprobación final.
- **2.5.8.B.2** expone inicio, cierre y consulta de sesión y cambio personal de contraseña. La reserva de revocación se activa solo ante 429 ordinario, según DT-2.5.8.B-17. En 2.7 se conectaron el alta y el restablecimiento a la [gestión de usuarios](ARQUITECTURA.md#gestión-de-usuarios).
- **Ajuste previo a 2.5.8.C completado y aprobado.** Se declaró `better-call` 1.4.9 directamente, conservando las copias 1.4.9 y 1.4.6 y el árbol resuelto. HEAD superó la verificación HTTPS sin modificar el Route Handler. Se conservaron las 281 pruebas anteriores y se añadió una de HEAD. La línea base aprobada comprende 282 pruebas distintas (125 unitarias, 149 de integración y 8 HTTPS). DEV conservó su huella y TEST quedó vacío. Ambas auditorías de npm mantienen los cuatro hallazgos moderados de la misma cadena de `esbuild`, detallados en [Decisiones](DECISIONES.md).
- **2.5.8.C** concluyó con el recorrido real de Oscar en DEV y la comprobación persistente de la revocación. Se mantienen 290 pruebas automatizadas distintas (133 unitarias, 149 de integración y 8 HTTPS). La validación manual se registra por separado. El cierre técnico de 2.5 queda listo para revisión final y publicación por Oscar.

La primera migración se aprobó, aplicó y [verificó en desarrollo](MODELO_DATOS.md). El responsable del proyecto aprobó la actividad 2.4. En 2.5 se verificaron los controles de identidad, credenciales, roles, auditoría, recuperación de fallos y exclusión concurrente del primer administrador. Validar la recuperación extraordinaria antes de producción.

#### Siguiente actividad · Plantilla empresarial

Antes de la fase 03 se creará una [plantilla empresarial reutilizable e independiente](DECISIONES.md#plantilla-empresarial-reutilizable). La extracción queda pendiente de inicio.

### 03 · Catálogos y productos — Pendiente

- **Objetivo** — Establecer referencias comunes para los procesos.
- **Alcance** — RF-CAT y RF-PRD.
- **Dependencias** — 02 y ejemplos de referencias reales.
- **Entregables** — Catálogos administrables, referencias, propiedades y composiciones.
- **Aceptación** — Una misma referencia participa en varios procesos y conserva su identidad al cambiar de código.
- **Decisiones pendientes** — Nomenclatura, serialización y necesidad de versionar composiciones.

### 04 · Proveedores y clientes — Pendiente

- **Objetivo** — Identificar a las partes de compras y ventas.
- **Alcance** — RF-ABA-001 a RF-ABA-004 y RF-COM-001.
- **Dependencias** — 03 y controles de acceso de 02.
- **Entregables** — Directorio de proveedores y clientes, contactos y oferta por proveedor.
- **Aceptación** — Se consultan contactos, productos ofrecidos, precios históricos y tiempos de entrega.
- **Decisiones pendientes** — Validar datos requeridos de los contactos y fuentes de precios de referencia.

### 05 · Compras e inventario — Pendiente

- **Objetivo** — Conocer existencias y rastrear su costo desde el ingreso.
- **Alcance** — RF-ABA-005 a RF-ABA-010 y RF-INV. Diseñar aquí el mecanismo de valoración y trazabilidad de costos antes de los informes de 08.
- **Dependencias** — 03 y 04.
- **Entregables** — Compras, recepciones, inventario inicial, movimientos, consultas y diseño de valoración revisado.
- **Aceptación** — Una recepción parcial confirmada incorpora lo recibido. Un traslado conserva el total. Se rastrea el origen del costo y se distingue un importe desconocido de cero.
- **Decisiones pendientes** — Método de valoración, costos iniciales desconocidos, reservas y disponibilidad.

### 06 · Producción — Pendiente

- **Objetivo** — Seguir transformaciones internas y externas.
- **Alcance** — RF-FAB con fabricación para inventario y bajo pedido.
- **Dependencias** — 03 a 05. La vinculación comercial se completa en 07.
- **Entregables** — Órdenes, prioridades, avance, consumos, resultados y costos directos.
- **Aceptación** — Un corte externo permite rastrear materiales, varias piezas resultantes y costo del servicio. Los registros parciales mantienen coherencia con el inventario.
- **Decisiones pendientes** — Estados y transiciones, desperdicios, distribución de costos y series.

### 07 · Ventas y logística — Pendiente

- **Objetivo** — Seguir el compromiso comercial hasta la entrega.
- **Alcance** — RF-COM-002 a RF-COM-009 y RF-LOG.
- **Dependencias** — 04 a 06.
- **Entregables** — Pedidos, ventas, anticipos, pagos, remisiones, despachos y seguimiento de entregas.
- **Aceptación** — Se distingue el pago de la salida física. Un despacho parcial confirmado descuenta solo lo enviado y permite identificar lo pendiente.
- **Decisiones pendientes** — Condiciones de anticipos, pagos y despachos, reservas, series y etiquetas.

### 08 · Gestión financiera — Pendiente

- **Objetivo** — Entender costos y rentabilidad operativa.
- **Alcance** — RF-FIN con los costos trazados desde 05 y 06.
- **Dependencias** — 05 a 07 y categorías de 03.
- **Entregables** — Gastos con soportes y consultas de costos, ingresos y rentabilidad.
- **Aceptación** — Se diferencian compras, gastos, pagos, ingresos y costos de productos vendidos. Las consultas identifican datos insuficientes.
- **Decisiones pendientes** — Asignación de costos indirectos y suficiencia de datos para cada análisis.

### 09 · Indicadores de gestión — Pendiente

- **Objetivo** — Facilitar decisiones de seguimiento.
- **Alcance** — RF-IND según necesidades validadas.
- **Dependencias** — 05 a 08 según la fuente de cada indicador.
- **Entregables** — Resúmenes de existencias, pendientes, compromisos, avance y resultados.
- **Aceptación** — El propietario puede contrastar cada indicador con sus registros de origen y explicar qué decisión apoya.
- **Decisiones pendientes** — Priorizar indicadores y validar sus criterios de cálculo.

### 10 · Validación y despliegue — Pendiente

- **Objetivo** — Verificar el conjunto y preparar su puesta en operación.
- **Alcance** — Flujos integrados, requisitos no funcionales, recuperación y separación de ambientes.
- **Dependencias** — Incrementos aprobados de 02 a 09.
- **Entregables** — Evidencias de pruebas, procedimiento de despliegue y recuperación, y versión desplegada previa autorización.
- **Aceptación** — Green Time valida los recorridos acordados, se comprueba la recuperación y se verifica el entorno de producción autorizado.
- **Decisiones pendientes** — Ambiente de destino, permisos, respaldos y autorización de salida.

## Metodología de implementación

**Desarrollar con calidad suficiente para operar de manera confiable, aprender del uso real y mejorar progresivamente.**

Desde 2.6.4.C, el principal indicador de avance es el valor empresarial entregado. Trabajar por funcionalidades completas, sin subdivisiones innecesarias. Elegir la solución más sencilla que ofrezca una robustez proporcional a las consecuencias de un fallo.

- Definir el resultado esperado, los requisitos aplicables y los riesgos. Codex resuelve las decisiones ordinarias dentro del alcance y las convenciones. Oscar aprueba previamente las decisiones empresariales, arquitectónicas o de seguridad con consecuencias relevantes.
- Evaluar el resultado con casos de uso representativos. Documentar brevemente las decisiones significativas y ajustar las prioridades según el uso real. Registrar la deuda técnica con su impacto y revisar su prioridad en las iteraciones siguientes.
- Mantener las garantías existentes de seguridad, autorización, aislamiento de entornos e integridad de datos. Los commits y las publicaciones requieren autorización explícita.

### Selección de pruebas

1. Revisar el código y la evidencia disponible. Probar cada regla donde se implementa y reutilizar las garantías ya comprobadas. Evitar duplicar casos entre capas.
2. Cubrir comportamientos habituales, escenarios representativos y valores límite. Incluir excepciones cuando sus consecuencias sean significativas.
3. Elegir las [verificaciones técnicas](CONVENCIONES.md#verificaciones) y suites relacionadas con el alcance y el riesgo del cambio. Si la evidencia sigue siendo aplicable, completar solo las comprobaciones que falten. Reservar la verificación integral para cambios que la justifiquen, cierres de módulos o fases y despliegues.
4. Conservar las pruebas existentes y añadir regresiones para errores relevantes. No fijar cantidades mínimas de pruebas ni objetivos artificiales de incremento de cobertura.

### Tratamiento de problemas

| Impacto | Actuación |
| --- | --- |
| Crítico | Resolver antes de habilitar la funcionalidad afectada. |
| Funcional | Resolver en la actividad o en una iteración posterior según el impacto. |
| Menor | Registrar como mejora pendiente si permite operar de forma confiable. |

Las [reglas de negocio](REGLAS_NEGOCIO.md) y el [modelo de datos](MODELO_DATOS.md) se ampliarán progresivamente conforme se diseñen los módulos.
