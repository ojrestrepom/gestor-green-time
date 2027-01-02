# Continuidad de Gestor Green Time

Centralizar la operación de Green Time desde abastecimiento y fabricación hasta venta, entrega y costos, reduciendo la dependencia del conocimiento individual del propietario.

## Evidencia del repositorio

Base de esta revisión documental en main, `500f9e1`. La [hoja de ruta](ROADMAP.md) conserva la evidencia histórica. 00 está completa. 01 continúa por decisiones funcionales de cada proceso. 02 y 03 están cerradas. Existen autenticación, sesiones, usuarios, roles, permisos dinámicos, auditoría, catálogos, productos con códigos históricos, especificaciones, precios, archivos privados, composiciones versionadas, exportación y ayuda integrada. El catálogo de fase 03 tenía 26 permisos. La revisión local de 4.3.A contiene 36. El repositorio contiene procedimientos de despliegue y la corrección del alta inicial de D.3. Su presencia no acredita ejecución física.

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

### Próximo paso

La siguiente actividad es **4.6 — Ajustes y transferencias**, pendiente de inicio. Consultar su alcance en la [hoja de ruta](ROADMAP.md#fase-04). La actualización de PROD requiere un procedimiento independiente.

05 a 11 pendientes. Las [decisiones reservadas](DECISIONES.md#terceros-y-operaciones-posteriores) orientan terceros, compras, producción, ventas y logística y gestión financiera. Después siguen indicadores y validación integral. Mantener separados los datos reales y las pruebas según [AGENTS.md](../AGENTS.md).
