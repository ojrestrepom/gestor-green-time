# Continuidad de Gestor Green Time

Centralizar la operación de Green Time desde abastecimiento y fabricación hasta venta, entrega y costos, reduciendo la dependencia del conocimiento individual del propietario.

## Evidencia del repositorio

Base de esta revisión documental en main, `69e56f1`. La [hoja de ruta](ROADMAP.md) conserva la evidencia histórica. 00 está completa. 01 continúa por decisiones funcionales de cada proceso. 02 y 03 están cerradas. Existen autenticación, sesiones, usuarios, roles, permisos dinámicos, auditoría, catálogos, productos con códigos históricos, especificaciones, precios, archivos privados, composiciones versionadas, exportación y ayuda integrada. El catálogo de fase 03 tenía 26 permisos. La revisión local de 4.3.A contiene 36. El repositorio contiene procedimientos de despliegue y la corrección del alta inicial de D.3. Su presencia no acredita ejecución física.

## Antecedentes comunicados por Oscar

En Green Time se preparó Windows 11 Pro con Node 24.24.0 y PostgreSQL 18.7. Con `423e4d2` se completaron migraciones, comprobación e inicialización. Al rechazo del alta antes de pedir datos había 26 permisos asignados a SYSTEM_ADMIN, 13 eventos de catálogos y ningún usuario. No consta aquí confirmación posterior del alta ni de apertura operativa. No se consultó el servidor en esta revisión.

Seguir [D.3 a D.7](DESPLIEGUE.md#reanudar-d3-tras-el-rechazo-previo-al-alta) según el estado físico confirmado. Evitar repetir la inicialización. Quedan por acreditar alta, instalación, servicios, HTTPS y acceso de red, revisión de riesgos de apertura, respaldo coordinado de base y archivos, copia externa verificada, ensayo de restauración aislada, validación funcional y autorización expresa de Oscar antes del uso real. El despliegue es transversal e independiente del avance local.

## Punto de reanudación

04 en curso. 4.1 cerrada según el [original normativo](../DISENO_FUNCIONAL_INVENTARIOS.md). Conservar este archivo junto con los documentos que lo enlazan. Conteo progresivo incluido cero, custodia interna y externa, documentos atómicos, compensaciones, series, promedio global o costo individual, consultas, CSV, ayuda y diez permisos adicionales definidos. Consultar [reglas](REGLAS_NEGOCIO.md#inventarios), [aceptación](REQUERIMIENTOS.md#aceptación-de-inventarios) y [modelo conceptual](MODELO_DATOS.md#inventarios).

4.2 cerrada. Oscar aprobó [DT-INV-01 a DT-INV-18](PROPUESTA_TECNICA_INVENTARIOS.md#decisiones-técnicas-aprobadas). Oscar aprobó 4.3.C y cerró 4.3. **4.3.A cerrado por aprobación de Oscar**. Se añadieron trece tablas, secuencias, restricciones, protección histórica y de saldos, descripciones de almacenamiento, permisos y controles de despliegue.

### Evidencia local de 4.3.A

- TEST verificado en PostgreSQL 19.0. Se aplicó [0005_inventory](../drizzle/0005_inventory.sql) únicamente en TEST. Las huellas de seis migraciones, columnas, restricciones, índices, secuencias y disparadores pasaron la verificación. No se modificaron DEV ni PROD.
- [Pruebas de esquema](../tests/integration/inventory-schema.test.ts) con esquemas desechables en TEST y reversión transaccional. Instalación limpia y actualización desde cinco migraciones con productos, catálogos y permisos sintéticos. Se comprobó la sincronización de 26 a 36 en SYSTEM_ADMIN y la preservación del rol personalizado. No se dejaron altas o asignaciones de prueba.
- Se comprobaron integridad, precisión, cero histórico, protección de maestros y documentos, series, matriz de privilegios y concesiones sobre objetos aislados. No se validaron cuentas físicas de producción. Pasaron las pruebas selectivas de permisos, TypeScript y lint. No se ejecutó compilación ni navegador.
- Antes de usar esta revisión en PROD se requieren migración y sincronización autorizadas por separado. Consultar [compatibilidad de despliegue](DESPLIEGUE.md#compatibilidad-con-43a).

### Evidencia local de 4.3.B

El [núcleo físico](../src/server/services/inventory.service.ts) de 4.3.B fue aprobado por Oscar y queda cerrado. Incluye documentos, confirmación idempotente, conteo, ajustes, traslados, consulta de saldo, series, autorización y auditoría. Sin rutas ni interfaz. Se reutilizó 0005 sin cambios. DEV y PROD quedaron fuera de la intervención.

En PostgreSQL 19.0, las [pruebas de integración](../tests/integration/inventory.test.ts) usaron dos conexiones verificadas, sesión real, datos sintéticos y un esquema desechable cuya eliminación se comprobó. Pasaron las carreras sobre un mismo documento, inicialización en cero, retiros incompatibles, traslado de una misma unidad y cambio bloqueante de producto. Se comprobó la reversión tras fallar la auditoría final, la conciliación del libro con saldos y unidades, la revocación en sesión y la protección de costos. Pasaron también contratos unitarios, TypeScript y lint selectivo.

### Evidencia local de 4.3.C

El [servicio económico](../src/server/services/inventory-cost.service.ts) quedó integrado en la [confirmación transaccional](ARQUITECTURA.md#valoración-transaccional). Se retiró el bloqueo temporal de B. No se habilitaron interfaz ni rutas. Se conservaron las seis migraciones. DEV y PROD permanecieron fuera del alcance.

En TEST verificado se ensayaron instalación en esquema sintético, captura, costos pendientes y cero justificado, promedio global de 80.000 COP para 150 unidades, valoración por bodega virtual, salidas proporcionales, redondeo a doce decimales, agotamiento y reinicio. También se verificaron consolidación parcial, conciliación, conservación de fotografías y calidad, costo individual, traslado, retiro, tres formas de reincorporación y corrección individual.

Dos conexiones independientes compitieron por el mismo documento, por entradas en bodegas distintas, por una conciliación frente a una entrada y por la misma corrección. Se forzó un fallo económico después de la escritura física y se cotejó el estado completo tras la reversión. Pasaron la regresión física, la separación de permisos en sesión, TypeScript y ESLint selectivo. Se comprobó la eliminación del esquema sintético.

### 4.4 · Inventario inicial

Cerrada tras la aprobación de doce escenarios por Oscar y la implementación de las nueve correcciones solicitadas. DEV y TEST se verificaron por identidad y esquema. Se comprobó el índice del respaldo local previo de DEV en `%LOCALAPPDATA%\GreenTime\Backups\green_time_dev-1798830484175.dump`. Se aplicó solo 0005 y se cotejaron los datos de las 23 tablas anteriores contra el respaldo. Tras un fallo al encadenar la sincronización a la migración ya confirmada, se verificó de nuevo el historial y se ejecutó únicamente la sincronización en una transacción independiente. Seis migraciones, 36 tablas, esquema verificado, 36 permisos en SYSTEM_ADMIN y ocho asignaciones personalizadas conservadas. Sin altas sintéticas en DEV ni intervención en PROD.

Las [pruebas HTTP](../tests/http/initial-inventory.test.ts) en TEST cubren borradores, series, cantidades positivas y cero, costos, revocación, conflictos, descarte y confirmación idempotente. Next.js en desarrollo respondió en las tres páginas con sesión de TEST y rechazó un origen ajeno. Pasaron TypeScript y ESLint selectivo.

### 4.5 · Consultas de existencias y Kardex

El listado consolidado es la entrada de Inventarios. Incluye saldos internos, externos y totales, consulta geográfica, mínimo operativo, búsqueda por código o nombre y estado de inicialización. Kardex enlaza los documentos de inventario inicial. Las consultas de series e historial individual reutilizan las unidades definitivas. La ficha muestra existencias y ubicaciones. La valoración por producto y alcance usa el servicio de 4.3.C y requiere permiso económico. Los CSV aplican los filtros y autorizaciones con un máximo de 10.000 filas por descarga.

Cotejo de solo lectura en DEV. Coinciden los tres documentos confirmados y la ausencia de INI-00003. Coinciden los saldos de las seis referencias, incluido el conteo en cero de TAP-20L, y los importes conocidos por referencia. El importe conocido suma 7.812.000 COP. TAN-20 tiene cuatro unidades pendientes de valorar y el promedio global de TOR-M8 es 529,411764705882 COP. Los datos de Oscar se conservaron.

Oscar completó la primera ronda de doce escenarios de 4.5. Los resultados físicos y económicos coincidieron. Se revisaron el layout, las consultas, la ficha y los CSV, y se incorporó Valoración como vista independiente. El cotejo posterior de solo lectura confirmó el mínimo de LM-001 y la ubicación de las tres series de EXT-20L, además de los saldos y valores ya registrados.

Oscar completó la segunda ronda de ocho escenarios. Aprobó los resultados físicos y económicos, el layout privado en escritorio y móvil y los seis escenarios de seguridad económica. Las correcciones finales aplican el patrón de Productos, sincronizan los filtros con la consulta y conservan la unidad al limpiarlos. En el alcance geográfico se muestra cantidad pendiente cuando abarca todo el saldo del producto o cuando todas las unidades están pendientes, siempre que la valoración no requiera conciliación. Los campos indeterminables se mantienen vacíos en CSV. Se prepararon estilos de impresión de navegador. Pasaron las pruebas selectivas de historial por bodega, saldos cero y pendientes en CSV, valoración geográfica determinada e indeterminada y acceso económico. El cotejo de solo lectura confirmó 7.812.000 COP globales, 2.248.470,59 COP en Almacén y 5.563.529,41 COP en Taller de fabricación. **4.5 cerrada por aprobación definitiva de Oscar.** Las cinco comprobaciones finales fueron satisfactorias: coherencia gráfica con Productos, filtros del historial de GT-INI-0001, saldo pendiente de conteo en Existencias y CSV, cantidad pendiente de TAN-20 en Valoración y CSV e impresión de una página extensa. El cierre reutiliza las verificaciones técnicas y funcionales acumuladas.

### 4.6 · Ajustes y transferencias

**4.6.A — Ajustes de inventario** queda cerrada por aprobación de Oscar. Inventarios → Ajustes permite listar, preparar, descartar, revisar y confirmar entradas y salidas directas o por conteo. El documento tiene un solo sentido. Una diferencia cero se excluye del ajuste. Para registrar diferencias de ambos signos se preparan documentos separados. El conteo conserva saldo y versión revisados para detectar cambios. Las series requieren unidades explícitas. Los ingresos pueden registrar costos pendientes, conocidos o reutilizar el costo de salida de una unidad retirada. Las compensaciones se vinculan mediante el consecutivo confirmado.

La aplicación reutiliza el núcleo de movimientos y valoración de 4.3, los controles HTTP y permisos existentes y los patrones visuales de Inventarios. Kardex enlaza a cada ajuste confirmado. Existencias, series y valoración consumen las proyecciones existentes. No se agregaron tablas, permisos ni dependencias.

En TEST aislado se comprobaron entrada, salida, conteos positivo, negativo y cero, conteo obsoleto, saldo insuficiente, confirmación idempotente, permisos separados, ausencia de cambios parciales, alta, retiro y reincorporación de series, compensación y correspondencia con existencias, Kardex, series y valoración. Se retiró el esquema sintético. DEV y PROD permanecieron fuera de las pruebas de escritura.

Oscar aprobó la presentación gráfica del listado y el editor de Ajustes. Aceptó como evidencia la reutilización de 4.3, las seis pruebas selectivas, TypeScript, ESLint y la revisión del diff. Decidió no repetir manualmente las pruebas de transacciones y filtros. Esas pruebas manuales no se realizaron.

**4.6.B — Transferencias** queda cerrada por aprobación de Oscar. Inventarios → Transferencias permite filtrar documentos TRA, preparar borradores con varias referencias, seleccionar unidades del origen, revisar, confirmar y consultar documentos inmutables. La transferencia es inmediata entre ubicaciones distintas, incluso entre bodegas físicas y virtuales. La captura reutiliza la búsqueda y disponibilidad de Ajustes con selección limitada al origen. La confirmación utiliza el núcleo de 4.3 y genera dos movimientos vinculados. Kardex enlaza el documento TRA. Se mantienen los permisos existentes y la valoración se conserva sin captura de costos.

La prueba HTTP selectiva usó un esquema sintético aislado en TEST y verificó su limpieza. Cubrió permisos independientes, origen y destino iguales, edición concurrente por versión, descarte, saldo insuficiente sin movimientos parciales, confirmación repetida, fracciones, series y custodia virtual. Kardex mostró ambos movimientos bajo el mismo TRA. Las 12,5 unidades ordinarias conservaron 100 COP y un promedio de 8 COP. La salida a custodia dejó 11,25 unidades internas y 1,25 externas. Se comprobaron el costo específico y la condición pendiente de las series. Para las carreras de confirmación se conserva la evidencia de 4.3.B. No se repitieron las pruebas de 4.6.A.

Oscar aprobó la presentación gráfica de Transferencias y aceptó la evidencia HTTP, los controles técnicos y la conservación de cantidades, valor global, identidad, costos y calidad económica de las series. Decidió no repetir manualmente transacciones ni filtros. Esas pruebas manuales no se realizaron.

**4.6.C — Validación integrada completada. 4.6 cerrada.** La revisión reutilizó la siguiente evidencia.

| Riesgo | Evidencia acumulada |
| --- | --- |
| Integridad de confirmación y concurrencia | 4.3.B y C verificaron idempotencia, bloqueos, reversión física y económica y autorización efectiva. |
| Origen del saldo y ajustes posteriores | 4.4 verificó borradores, inicialización en cero, series y costos. 4.6.A cubrió conteos, saldo obsoleto, ajustes y compensación. |
| Traslado interno y custodia externa | 4.6.B verificó el par de movimientos, cantidades y promedio global conservados, costos específicos y estado pendiente de las series. |
| Consultas e información económica | 4.5 aprobó saldos, Kardex, series, valoración, ficha, exportaciones y perfiles sin costos. Los servicios de 4.6 consultan las mismas proyecciones y sus pruebas verificaron el efecto físico y económico. |

La revisión no identificó un riesgo relevante que exigiera repetir las pruebas transaccionales.

### 4.7 · Documentación y ayuda

Cerrada tras la revisión y aprobación de Oscar. El Centro de ayuda reúne diez guías de Inventarios en cinco grupos. Se reutilizaron el índice de búsqueda, las relaciones entre artículos y el panel contextual. Las guías explican únicamente funciones disponibles y criterios operativos generales con ejemplos ficticios. Sus identificadores y referencias normativas permiten reutilizar el contenido en una futura consulta asistida. No se añadieron datos de negocio ni servicios externos. Pasaron nueve pruebas unitarias de identidad, fuentes, relaciones, búsqueda y acceso, además de TypeScript, ESLint y git diff --check. La aprobación de las guías no acredita comprobaciones específicas de apertura, cierre o foco en navegador.

### 4.8 · Validación y cierre

Se evaluaron los quince [criterios de aceptación](REQUERIMIENTOS.md#resultado-del-cierre-técnico-de-inventarios) con la evidencia de 4.1 a 4.7. CA-INV-11 se resolvió con Gestionar valoración, accesible desde la consulta existente. Los usuarios autorizados pueden completar entradas pendientes elegibles, corregir un valor conocido o conciliar cuando el historial lo permite. Para productos ordinarios se gestiona el valor global y para serializados, el valor individual. La vista previa reutiliza el cálculo de confirmación. La prueba HTTP de TEST comprobó elegibilidad, permisos y revocación, obsolescencia de versión, costo individual, trazabilidad y conservación física e histórica. Verificó la valoración global, geográfica y el CSV. Pasaron las cuatro pruebas unitarias de ayuda, TypeScript, ESLint selectivo, git diff --check y la nueva compilación de producción con configuración de TEST. TEST quedó sin documentos, eventos de valoración ni esquemas sintéticos. La revisión en navegador queda pendiente. El cierre de fase queda pendiente de aprobación de Oscar. La corrección de series sigue diferida en interfaz. También se mantienen fuera de la fase terceros, lotes, reservas, inventario en tránsito y operaciones de compras, producción y ventas.

La suite unitaria inicial ejecutó 228 pruebas con un único fallo, causado por una expectativa fija de auditoría anterior a Inventarios. Se incorporaron los cinco eventos de Inventarios a los casos del catálogo y pasaron las 43 pruebas de auditoría en la repetición selectiva. ESLint completo, TypeScript y la compilación de producción de Next.js en TEST pasaron. La primera compilación quedó detenida en el tipado del script temporal de verificación. Se corrigió el script y se repitió solo la compilación. No se repitieron las suites de integración ni HTTP.

DEV y TEST verificaron identidad y aislamiento local, seis huellas de migración, 36 tablas, columnas, restricciones, índices, secuencias y disparadores. DEV conserva los tres documentos, el catálogo de 36 permisos, SYSTEM_ADMIN con 36 y once asignaciones de roles personalizados. TEST quedó con las 36 tablas de aplicación vacías y sin esquemas sintéticos de inventario. Su catálogo vacío es consistente con la limpieza de pruebas. La comprobación se ejecutó en transacciones de solo lectura.

### Despliegue y siguiente fase

PROD queda sujeto a autorización y al [procedimiento de actualización](DESPLIEGUE.md#compatibilidad-con-43a). Antes de cualquier actualización, obtener una copia coordinada de base de datos y archivos y verificar su restauración en un entorno aislado. En una ventana sin escritores, verificar identidad e historial, aplicar únicamente la migración pendiente si corresponde y comprobar esquema, permisos efectivos, privilegios y conservación de productos, catálogos y archivos. Sincronizar el catálogo preservando asignaciones personalizadas. Evitar repetir la inicialización o el alta del administrador.

**05 — Gestión de terceros** es la siguiente fase prevista y conserva sus decisiones aprobadas. Su inicio y la publicación de `fase-04-completada` quedan supeditados a la aprobación final de Oscar.

05 a 11 pendientes. Las [decisiones reservadas](DECISIONES.md#terceros-y-operaciones-posteriores) orientan terceros, compras, producción, ventas y logística y gestión financiera. Después siguen indicadores y validación integral. Mantener separados los datos reales y las pruebas según [AGENTS.md](../AGENTS.md).
