# Hoja de ruta de Gestor Green Time

Las fases organizan los [requerimientos](REQUERIMIENTOS.md) y pueden dividirse en actividades pequeñas. El orden y el alcance podrán evolucionar mediante decisiones aprobadas. Los estados indican avance de fase. Los entregables previstos se limitan al alcance que Green Time valide en cada incremento.

## Fases

### 00 · Infraestructura — Completada

- **Objetivo** — Disponer de una base técnica para el desarrollo.
- **Alcance** — Next.js con App Router, TypeScript, Tailwind CSS, PostgreSQL y Drizzle.
- **Dependencias** — Entorno local y repositorio.
- **Entregables** — Aplicación inicial en src/app/, conexión validada, scripts de verificación y documentación técnica.
- **Aceptación** — La base compila, supera las verificaciones de código y permite comprobar la conexión local.
- **Decisiones pendientes** — Ninguna para cerrar la infraestructura inicial. El seguimiento de dependencias figura en [Decisiones](DECISIONES.md).

### 01 · Diseño funcional — En curso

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

#### Plantilla empresarial · Completada

[Gestor Base v1.0.0](DECISIONES.md#plantilla-empresarial-reutilizable) se completó y publicó como proyecto independiente.

<a id="fase-03"></a>

### 03 · Catálogos y productos — Completada

- **Objetivo** — Establecer referencias comunes para los procesos.
- **Alcance** — RF-CAT y RF-PRD.
- **Dependencias** — Fase 02 cerrada. Usar ejemplos sintéticos en DEV y TEST.
- **Entregables** — Catálogos administrables, referencias, propiedades y composiciones.
- **Aceptación** — Una misma referencia participa en varios procesos y conserva su identidad al cambiar de código.
- **Aceptación complementaria** — Catálogos utilizables, permisos efectivos por operación, archivos privados recuperables y composiciones trazables sin ciclos vigentes.

| Actividad | Resultado esperado | Estado |
| --- | --- | --- |
| 3.1 | Diseño funcional y decisiones de negocio · [Reglas](REGLAS_NEGOCIO.md#fase-03) | Completada |
| 3.2 | Modelo de datos y diseño técnico · [Modelo](MODELO_DATOS.md#fase-03) y [arquitectura](ARQUITECTURA.md#fase-03) | Completada en diseño |
| 3.3 | Administración de catálogos | Completada y validada funcionalmente por Oscar |
| 3.4 | Administración de productos, capacidades, códigos y CSV | Completada y validada funcionalmente por Oscar |
| 3.5 | Información técnica, comercial y documental | Completada y validada por Oscar |
| 3.6 | Composición de productos | Completada y validada por Oscar |
| 3.7 | Sistema de ayuda integrado | Completada y validada por Oscar |
| 3.8 | Validación integral y cierre | Completada en entorno aislado |

**Evidencia de 3.3.** Se verificaron las dos migraciones en DEV y TEST, las 17 tablas y el aislamiento de datos. DEV recibió cuatro permisos, diez unidades y tres monedas. TEST quedó vacío tras comprobar autorización, auditoría, cambios de código y estado, ciclos, ubicación General, moneda base e idempotencia. Pasaron los controles selectivos de tipos, lint, navegación y permisos. Oscar aprobó sin observaciones la navegación y presentación, las unidades, las categorías jerárquicas, las bodegas y ubicaciones, y las monedas y permisos.

**Evidencia de 3.4.** Tres migraciones y 19 tablas verificadas en DEV y TEST. SYSTEM_ADMIN tiene 22 permisos en DEV. En TEST se comprobaron altas simultáneas, colisiones, identidad y búsqueda histórica, permisos especializados, auditoría, serialización y CSV filtrado. TEST quedó sin filas sintéticas. Oscar aprobó los cinco bloques sin observaciones ni pendientes.

**Evidencia de 3.5.** Cuatro migraciones verificadas en DEV y TEST, 21 tablas y 24 permisos de SYSTEM_ADMIN en DEV. Se conservaron las referencias anteriores. Prueba selectiva en TEST con datos sintéticos de especificaciones, cantidades, precios, permisos, archivos, imagen principal y limpieza ante fallo de persistencia. Oscar aprobó los cinco bloques sin observaciones ni pendientes funcionales.

**Evidencia de 3.6.** Cinco migraciones verificadas y 23 tablas en DEV y TEST. SYSTEM_ADMIN tiene 26 permisos en DEV. Se conservaron las referencias y las asignaciones de los demás roles. En TEST se verificaron cantidades, edición, copia, historial, permisos, concurrencia de borradores y publicaciones, ciclos indirectos y reversión de la publicación ante fallo de auditoría. La validación funcional se completó junto con 3.7.

#### 3.7 · Sistema de ayuda integrado

Implementados los tres niveles con [contenido común versionado](ARQUITECTURA.md#ayuda-integrada), búsqueda local, navegación relacionada y acceso para sesiones normales. Incluye la guía de carga inicial y el ejemplo ficticio de extracción de aceites esenciales. Se verificaron integridad, búsqueda, política de acceso, conservación de los formularios y retorno de foco en paneles.

**Cierre funcional de 3.6 y 3.7.** Oscar aprobó los diez criterios sin observaciones ni pendientes funcionales. Registró de forma autónoma referencias y composiciones ficticias coherentes utilizando la ayuda del aplicativo.

Como evolución futura, prever un asistente inteligente de consulta basado en ese conocimiento, inicialmente sin capacidad de modificar datos ni ejecutar operaciones. Su diseño e implementación quedan fuera de esta actividad.

#### 3.8 · Validación integral y cierre

**Cierre técnico de fase 03.** Se cumplen los criterios de aceptación. Las pruebas de productos verificaron capacidades combinables, conservación de la referencia al cambiar el código, búsqueda histórica y rechazo de reutilización. Los recorridos de catálogos, permisos, composición y archivos complementan la aprobación funcional de Oscar.

- Instalación aislada con Node.js 24.24.0 y npm 11.21.3. `npm ci` instaló 402 paquetes con versiones coincidentes con el bloqueo, incluido sharp 0.35.6 directo, sin ajustes. Las dos auditorías npm mantienen cuatro avisos moderados por [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99), sin hallazgos nuevos. Revisar antes del despliegue la cadena de Drizzle Kit, los avisos de compatibilidad de complementos de ESLint y los scripts de esbuild.
- 379 comprobaciones aprobadas según los recuentos de Node, incluidas pruebas agrupadoras. Se ejecutaron 217 unitarias, 137 de integración, 12 de rutas, 4 recorridos HTTP de fase 03, 8 de autenticación HTTPS y 1 de persistencia. TypeScript y ESLint sin errores.
- Una compilación de producción con Next.js 16.5.2, `cacheComponents` y prerenderizado parcial habilitados. Se corrigió la selección de almacenamiento TEST para el proceso HTTPS independiente. El servidor comprobó identidad TEST y sirvió las rutas privadas y los archivos sin servidor de desarrollo.
- Tras compilar se crearon dos referencias, especificación, precio, imagen y PDF. Se seleccionó la principal, se recuperó la miniatura desde el listado, se modificó el producto y se publicó su composición. Se comprobó el rechazo anónimo y la revocación y restitución de lectura en la misma sesión sintética. Se consultaron ficha, navegación, índice y artículo de ayuda. Sin recompilar y tras reiniciar con el mismo BUILD_ID persistieron los cambios, la versión vigente, la miniatura y ambos originales idénticos byte por byte. No se observó información obsoleta en estos recorridos.
- DEV conservó su huella de datos persistentes. TEST volvió a quedar vacío y se retiraron los archivos sintéticos. Ambos entornos mantienen cinco migraciones y 23 tablas. No se modificaron migraciones ni dependencias.

### Primer despliegue operativo

Hito intermedio posterior a la publicación de fase 03 (`fase-03-completada`, `50dfa94`). Seguir [DESPLIEGUE.md](DESPLIEGUE.md). El despliegue y la operación son transversales. Sus pendientes no bloquean el desarrollo local. El cierre integral corresponde a 11.

| Actividad | Alcance | Estado |
| --- | --- | --- |
| D.1 | Preparación de infraestructura | Infraestructura básica preparada por Oscar. Confirmar red e identidad en servidor |
| D.2 | Adecuación del aplicativo | Implementada y verificada selectivamente en desarrollo |
| D.3 | Inicialización de la base de datos | En curso en PostgreSQL 18.7. Migraciones, check y datos iniciales confirmados. Pendiente [reanudar el alta del administrador](DESPLIEGUE.md#reanudar-d3-tras-el-rechazo-previo-al-alta) |
| D.4 | Instalación del aplicativo | Pendiente |
| D.5 | Servicios y acceso desde la red | Pendiente |
| D.6 | Respaldos y recuperación | Pendiente de ensayo coordinado |
| D.7 | Validación y puesta en funcionamiento | Pendiente de aprobación expresa de Oscar |

El uso de datos reales requiere autorización expresa. Ver [continuidad](CONTINUIDAD.md).

<a id="fase-04"></a>

### 04 · Inventarios — En curso

Depende de 02 y 03. Controlar existencias propias, custodia, trazabilidad y valoración operativa conforme al [diseño aprobado](../DISENO_FUNCIONAL_INVENTARIOS.md) y a [RF-INV](REQUERIMIENTOS.md#rf-inv--inventario). Cada entrega incluye autorización, ayuda aplicable y pruebas de riesgo.

| Actividad | Entrega y estado |
| --- | --- |
| 4.1. Diseño funcional y reglas de negocio | Cerrada documentalmente. Seis bloques aprobados, 104 decisiones, cinco criterios transversales y 15 criterios de aceptación. |
| 4.2. Diseño técnico y modelo de datos | Cerrada. Oscar aprobó el [diseño y DT-INV-01 a DT-INV-18](PROPUESTA_TECNICA_INVENTARIOS.md#decisiones-técnicas-aprobadas). |
| 4.3. Núcleo de movimientos y existencias | Cerrado. Oscar aprobó A, B y C. |
| 4.4. Inventario inicial | Cerrada. Oscar aprobó doce escenarios y se atendieron las nueve observaciones de interfaz. Borradores mixtos, conteo progresivo incluido cero, series manuales, costos opcionales y confirmación independiente. |
| 4.5. Consultas de existencias y Kardex | Cerrada por aprobación definitiva de Oscar. Dos rondas de validación y cinco comprobaciones finales satisfactorias. Ver [evidencia de cierre](CONTINUIDAD.md#45--consultas-de-existencias-y-kardex). |
| 4.6. Ajustes y transferencias | 4.6.A Ajustes cerrada por Oscar tras aprobar la presentación y aceptar las seis pruebas selectivas y controles técnicos como evidencia. Oscar decidió no repetir manualmente transacciones ni filtros. 4.6.B Transferencias cerrada tras la aprobación gráfica de Oscar y las pruebas HTTP en TEST, sin repetición manual de transacciones ni filtros por decisión de Oscar. 4.6.C consolidó la evidencia integrada. Actividad cerrada. |
| 4.7. Centro de ayuda | Cerrada por aprobación de Oscar. Diez artículos en los [cinco grupos y ayudas contextuales](DISENO_VISUAL.md#inventarios). |
| 4.8. Validación y cierre | Validación técnica ejecutada. CA-INV-11 dispone de gestión operativa con verificación selectiva. Cierre pendiente de aprobación final de Oscar. Ver [resultado consolidado](REQUERIMIENTOS.md#resultado-del-cierre-técnico-de-inventarios). |

**Evolución futura.** Aplicativo móvil complementario para consultas rápidas, indicadores, alertas, notificaciones y recordatorios por rol, especialmente para gerencia. La gestión operativa web se orienta a escritorio y laptop.

#### Entregas internas de 4.3

- **4.3.A**. [Modelo físico](MODELO_DATOS.md#persistencia-de-inventarios), migración incremental, catálogo de 36 permisos y protección de maestros. Cerrado por aprobación de Oscar. Aplicado en TEST y posteriormente en DEV durante 4.4. Ver [evidencia y continuidad](CONTINUIDAD.md).
- **4.3.B**. Servicios transaccionales de documentos, movimientos, existencias y serialización. Cerrado por aprobación de Oscar. La confirmación física se integró con la valoración en C.
- **4.3.C**. Valoración global e individual, costos pendientes, conciliación y validación del núcleo. Cerrado por aprobación de Oscar. [Evidencia y continuidad](CONTINUIDAD.md).

### 05 · Gestión de terceros — Pendiente

- **Objetivo** — Identificar a las partes de compras, custodia y ventas.
- **Alcance** — RF-ABA-001 a RF-ABA-004 y RF-COM-001.
- **Dependencias** — 03 y controles de acceso de 02.
- **Entregables** — [Terceros y perfiles](DECISIONES.md#terceros-y-operaciones-posteriores), contactos, custodios y oferta por proveedor.
- **Aceptación** — Se consultan contactos, productos ofrecidos, precios históricos y tiempos de entrega.
- **Decisiones pendientes** — Validar datos requeridos de los contactos y fuentes de precios de referencia.

### 06 · Compras y abastecimiento — Pendiente

- **Objetivo y alcance** — RF-ABA-005 a RF-ABA-010 sobre terceros de 05 e inventarios de 04.
- **Entregables y aceptación** — Compras y recepciones. Cada recepción parcial confirmada incorpora solo lo recibido sujeto a control, con sus series y costos de adquisición trazables.
- **Pendiente** — Detallar condiciones de recepción, conversión monetaria cuando proceda y necesidades de abastecimiento.

### 07 · Producción y fabricación — Pendiente

- **Objetivo** — Seguir transformaciones internas y externas.
- **Alcance** — RF-FAB con fabricación para inventario y bajo pedido.
- **Dependencias** — 03 a 06. La vinculación comercial se completa en 08.
- **Entregables** — Órdenes, prioridades, avance, consumos, resultados y costos directos.
- **Aceptación** — Un corte externo permite rastrear materiales, varias piezas resultantes y costo del servicio. Los registros parciales mantienen coherencia con el inventario.
- **Decisiones pendientes** — Estados y transiciones, desperdicios, distribución de costos y series.

### 08 · Ventas y logística — Pendiente

- **Objetivo** — Seguir el compromiso comercial hasta la entrega.
- **Alcance** — RF-COM-002 a RF-COM-009 y RF-LOG.
- **Dependencias** — 04 a 07.
- **Entregables** — Pedidos, ventas, anticipos, pagos, remisiones, despachos y seguimiento de entregas.
- **Aceptación** — Se distingue el pago de la salida física. Un despacho parcial confirmado descuenta solo lo enviado y permite identificar lo pendiente.
- **Decisiones pendientes** — Condiciones de anticipos, pagos y despachos, reservas, series y etiquetas.

### 09 · Gestión financiera — Pendiente

- **Objetivo** — Entender costos y rentabilidad operativa.
- **Alcance** — RF-FIN con los costos trazados desde 04, 06, 07 y 08.
- **Dependencias** — 04 a 08 y categorías de 03.
- **Entregables** — Gastos con soportes y consultas de costos, ingresos y rentabilidad.
- **Aceptación** — Se diferencian compras, gastos, pagos, ingresos y costos de productos vendidos. Las consultas identifican datos insuficientes.
- **Decisiones pendientes** — Asignación de costos indirectos y suficiencia de datos para cada análisis.

### 10 · Indicadores — Pendiente

- **Objetivo** — Facilitar decisiones de seguimiento.
- **Alcance** — RF-IND según necesidades validadas.
- **Dependencias** — 04 a 09 según la fuente de cada indicador.
- **Entregables** — Resúmenes de existencias, pendientes, compromisos, avance y resultados.
- **Aceptación** — El propietario puede contrastar cada indicador con sus registros de origen y explicar qué decisión apoya.
- **Decisiones pendientes** — Priorizar indicadores y validar sus criterios de cálculo.

### 11 · Validación integral — Pendiente

- **Objetivo** — Verificar el conjunto y validar la continuidad operativa.
- **Alcance** — Flujos integrados, requisitos no funcionales, recuperación y separación de ambientes.
- **Dependencias** — Incrementos aprobados de 02 a 10.
- **Entregables** — Evidencias de pruebas, procedimiento de despliegue y recuperación, y revisión del entorno operativo autorizado.
- **Aceptación** — Green Time valida los recorridos acordados, se comprueba la recuperación y se verifica el entorno de producción autorizado.
- **Decisiones pendientes** — Validar permisos, respaldos y autorizaciones en cada entorno de destino.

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
