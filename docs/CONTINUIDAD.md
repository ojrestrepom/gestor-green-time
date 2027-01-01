# Continuidad de Gestor Green Time

Centralizar la operación de Green Time desde abastecimiento y fabricación hasta venta, entrega y costos, reduciendo la dependencia del conocimiento individual del propietario.

## Evidencia del repositorio

Base de esta revisión documental en main, `6f9329f`. La [hoja de ruta](ROADMAP.md) conserva la evidencia histórica. 00 está completa. 01 continúa por decisiones funcionales de cada proceso. 02 y 03 están cerradas. Existen autenticación, sesiones, usuarios, roles, permisos dinámicos, auditoría, catálogos, productos con códigos históricos, especificaciones, precios, archivos privados, composiciones versionadas, exportación y ayuda integrada. El catálogo de fase 03 tenía 26 permisos. La revisión local de 4.3.A contiene 36. El repositorio contiene procedimientos de despliegue y la corrección del alta inicial de D.3. Su presencia no acredita ejecución física.

## Antecedentes comunicados por Oscar

En Green Time se preparó Windows 11 Pro con Node 24.24.0 y PostgreSQL 18.7. Con `423e4d2` se completaron migraciones, comprobación e inicialización. Al rechazo del alta antes de pedir datos había 26 permisos asignados a SYSTEM_ADMIN, 13 eventos de catálogos y ningún usuario. No consta aquí confirmación posterior del alta ni de apertura operativa. No se consultó el servidor en esta revisión.

Seguir [D.3 a D.7](DESPLIEGUE.md#reanudar-d3-tras-el-rechazo-previo-al-alta) según el estado físico confirmado. Evitar repetir la inicialización. Quedan por acreditar alta, instalación, servicios, HTTPS y acceso de red, revisión de riesgos de apertura, respaldo coordinado de base y archivos, copia externa verificada, ensayo de restauración aislada, validación funcional y autorización expresa de Oscar antes del uso real. El despliegue es transversal e independiente del avance local.

## Punto de reanudación

04 en curso. 4.1 cerrada según el [original normativo](../DISENO_FUNCIONAL_INVENTARIOS.md). Conservar este archivo junto con los documentos que lo enlazan. Conteo progresivo incluido cero, custodia interna y externa, documentos atómicos, compensaciones, series, promedio global o costo individual, consultas, CSV, ayuda y diez permisos adicionales definidos. Consultar [reglas](REGLAS_NEGOCIO.md#inventarios), [aceptación](REQUERIMIENTOS.md#aceptación-de-inventarios) y [modelo conceptual](MODELO_DATOS.md#inventarios).

4.2 cerrada. Oscar aprobó [DT-INV-01 a DT-INV-18](PROPUESTA_TECNICA_INVENTARIOS.md#decisiones-técnicas-aprobadas). 4.3 sigue en curso. **4.3.A cerrado por aprobación de Oscar**. Se añadieron trece tablas, secuencias, restricciones, protección histórica y de saldos, descripciones de almacenamiento, permisos y controles de despliegue.

### Evidencia local de 4.3.A

- TEST verificado en PostgreSQL 19.0. Se aplicó [0005_inventory](../drizzle/0005_inventory.sql) únicamente en TEST. Las huellas de seis migraciones, columnas, restricciones, índices, secuencias y disparadores pasaron la verificación. No se modificaron DEV ni PROD.
- [Pruebas de esquema](../tests/integration/inventory-schema.test.ts) con esquemas desechables en TEST y reversión transaccional. Instalación limpia y actualización desde cinco migraciones con productos, catálogos y permisos sintéticos. Se comprobó la sincronización de 26 a 36 en SYSTEM_ADMIN y la preservación del rol personalizado. No se dejaron altas o asignaciones de prueba.
- Se comprobaron integridad, precisión, cero histórico, protección de maestros y documentos, series, matriz de privilegios y concesiones sobre objetos aislados. No se validaron cuentas físicas de producción. Pasaron las pruebas selectivas de permisos, TypeScript y lint. No se ejecutó compilación ni navegador.
- Antes de usar esta revisión en DEV o PROD se requieren migración y sincronización autorizadas por separado. Consultar [compatibilidad de despliegue](DESPLIEGUE.md#compatibilidad-con-43a).

### Evidencia local de 4.3.B

El [núcleo físico](../src/server/services/inventory.service.ts) está implementado y pendiente de revisión. Incluye documentos, confirmación idempotente, conteo, ajustes, traslados, consulta de saldo, series, autorización y auditoría. Sin rutas ni interfaz. Se reutilizó 0005 sin cambios. DEV y PROD quedaron fuera de la intervención.

En PostgreSQL 19.0, las [pruebas de integración](../tests/integration/inventory.test.ts) usaron dos conexiones verificadas, sesión real, datos sintéticos y un esquema desechable cuya eliminación se comprobó. Pasaron las carreras sobre un mismo documento, inicialización en cero, retiros incompatibles, traslado de una misma unidad y cambio bloqueante de producto. Se comprobó la reversión tras fallar la auditoría final, la conciliación del libro con saldos y unidades, la revocación en sesión y la protección de costos. Pasaron también contratos unitarios, TypeScript y lint selectivo.

### Próximo paso

Esperar la revisión de Oscar antes de iniciar 4.3.C. Integrar valoración, conciliación y validación del núcleo en la [misma transacción](ARQUITECTURA.md#núcleo-físico-de-inventarios). La confirmación física está limitada a esquemas sintéticos de TEST hasta completar las garantías económicas. Ninguna prueba de B acredita valoración ni habilita uso operativo.

05 a 11 pendientes. Las [decisiones reservadas](DECISIONES.md#terceros-y-operaciones-posteriores) orientan terceros, compras, producción, ventas y logística y gestión financiera. Después siguen indicadores y validación integral. Mantener separados los datos reales y las pruebas según [AGENTS.md](../AGENTS.md).
