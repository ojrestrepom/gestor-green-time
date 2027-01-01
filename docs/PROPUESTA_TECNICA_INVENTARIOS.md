# 4.2 · Diseño técnico aprobado de Inventarios

**4.2 cerrada por aprobación de Oscar.** El [diseño funcional](../DISENO_FUNCIONAL_INVENTARIOS.md) y las [18 decisiones aprobadas](#decisiones-técnicas-aprobadas) rigen la [implementación incremental](ROADMAP.md#fase-04). Los nombres físicos, límites de magnitud y controles concretos de 4.3.A se documentan en el [modelo](MODELO_DATOS.md#persistencia-de-inventarios). Los servicios físicos y económicos de 4.3.B y 4.3.C se integraron según la [arquitectura transaccional](ARQUITECTURA.md#valoración-transaccional).

## Base comprobada y decisiones ordinarias

- Mantener App Router, TypeScript, validadores estrictos en servidor, PostgreSQL y Drizzle. Seguir [convenciones](CONVENCIONES.md) con UUID, claves externas restrictivas, fechas de conteo en date, instantes en timestamptz y decimales transportados como cadenas.
- Reutilizar los modelos de [productos](../src/server/models/product.model.ts) y [catálogos](../src/server/models/catalog.model.ts) publicados por [schema.ts](../src/server/db/schema.ts). Conservar códigos históricos, categoría, unidad base, allowsFractions, tracksInventory, requiresSerialNumber, minimumStock, moneda base, usuarios, bodegas PHYSICAL/VIRTUAL y ubicaciones con General. No duplicar maestros ni deducir existencias de precios, mínimos o BOM.
- Páginas y rutas privadas validan sesión y permiso. El servicio de inventario coordina reglas, autorización, transacción y auditoría. Separar el cálculo decimal y la validación de series en funciones de dominio. Repositorios concretos reciben la transacción para bloquear, persistir y consultar. Las consultas paginadas y los CSV comparten filtros y selección de columnas. Evitar un repositorio genérico o un motor de procesos futuros.

## Modelo físico aprobado

Nombres orientativos. Usar claves internas para todas las relaciones y conservar el historial frente a cambios de código o nombre.

| Relación | Integridad y uso |
| --- | --- |
| inventory_documents | Tipo INITIAL, ADJUSTMENT_IN, ADJUSTMENT_OUT o TRANSFER. Estado borrador o confirmado, versión, código único, ubicación afectada y destino solo en traslado, responsable, creación, conteo, confirmador y fecha efectiva, motivo y referencia al documento compensado. CHECK de ubicaciones distintas, motivo de ajuste y coherencia de confirmación. |
| inventory_lines | FK al documento y producto, cantidad base, unidad capturada y datos del conteo físico cuando aplique. Cero de operación solo en inicial. Conservar cantidad contada, saldo y versión revisados para calcular diferencias. |
| inventory_initializations | PK producto y ubicación, referencia única a la línea inicial. Registrar también cantidades positivas. Protege el cero sin fabricar movimientos. |
| inventory_movements | Libro de solo inserción. Línea, producto, ubicación, cantidad firmada distinta de cero, saldo posterior no negativo y orden local. Unicidad por línea y ubicación. Índices de Kardex por producto, ubicación y orden, y acceso por documento. |
| inventory_balances | PK producto y ubicación, cantidad no negativa y versión. Proyección transaccional reconstruible del libro. Conservar filas agotadas. Para detectar pendientes consultar inicialización o movimiento, nunca inferir conteo de una fila auxiliar. |
| inventory_units y inventory_serial_numbers | Unidad permanente con producto, registro, observación, estado y ubicación obligatoria solo en IN_STOCK. Registro único de números actuales e históricos por producto y clave normalizada, con una sola serie vigente por unidad. Vincular producto y unidad mediante FK compuesta. |
| inventory_line_units e inventory_movement_units | En borrador guardar números propuestos o unidades seleccionadas sin reservarlas. Al confirmar enlazar cada movimiento y unidad sin duplicados. En traslado ambas patas comparten las mismas identidades. |
| inventory_entry_costs y inventory_movement_costs | Valores opcionales de captura por línea ordinaria o unidad y fotografía económica de cada movimiento al confirmar. Separar origen, moneda, calidad, justificación y observación de los datos físicos. |
| inventory_valuations e inventory_valuation_events | Estado vigente por producto ordinario o unidad, con unicidad por ámbito, cantidad de referencia, importe conocido, cobertura pendiente y versión. Eventos inmutables vinculados al objeto valorado y entrada cuando proceda. Conservar antes, después, motivo, actor, fecha e impacto. |

Usar tres secuencias independientes INI, AJU compartida por ambos ajustes y TRA, con mínimo de cinco dígitos sin truncar. Asignar al primer guardado, aceptar saltos y no reciclar al descartar. Eliminar solo el borrador bajo bloqueo, conservando código y acto de descarte en auditoría. Proteger documentos y líneas ya confirmados contra cambios y borrado mediante restricciones de escritura en servicio y disparador de base. Restringir privilegios del libro y eventos a lectura e inserción.

## Confirmación y concurrencia

1. Recibir identificador y versión revisada. Abrir una transacción, tomar el [bloqueo administrativo](../src/server/db/administration-lock.ts) compartido y revalidar usuario y permisos efectivos. Bloquear el documento con FOR UPDATE. Si ya está confirmado devolver su resultado autorizado sin repetir efectos. Rechazar versiones obsoletas. Editar y descartar bajo el mismo control.
2. Bloquear productos por UUID en orden común y después ubicaciones, saldos y unidades en orden estable. El producto serializa también entradas en bodegas distintas que afectan el mismo promedio y protege las claves sin saldo previo. Coordinar con los cambios de producto y el bloqueo exclusivo de Catálogos. Toda operación económica o de serie respeta el mismo orden.
3. Releer configuración y saldos. Exigir producto activo controlado, bodega y ubicación activas y unidad base vigente, sin conversiones. Validar fracciones, cantidades finitas y cardinalidad entera de series. En inicial excluir toda combinación ya inicializada o movida, incluso con saldo agotado. Conciliar cambios entre conteo y registro sin retroactividad. En ajuste por conteo comparar versión incluso si el saldo volvió al mismo valor. Exigir nueva revisión ante cambios.
4. Validar el conjunto por producto y ubicación, incluidas líneas repetidas. Prohibir negativos locales. Aplicar decremento condicionado al saldo suficiente. Insertar entradas, salidas o par opuesto inmediato, actualizar proyecciones, unidades, valoración y auditoría. Comprobar saldo serializado igual al número de unidades presentes y conservación del total y valor en traslado. Confirmar una vez y devolver solo datos autorizados. Un fallo revierte todo y conserva el borrador. Ante respuesta perdida consultar el mismo documento.
5. En correcciones físicas vincular una nueva operación compensatoria, sujeta a iguales controles. Para cambios económicos o de serie usar versión esperada y evento único por objeto y versión para impedir doble aplicación. No generar movimiento físico.

### Protección de maestros y series

Aplicar las restricciones al escribir desde [product.service.ts](../src/server/services/product.service.ts) y [catalog.service.ts](../src/server/services/catalog.service.ts) dentro de sus transacciones. Bloquear desactivación de producto, ubicación o bodega con saldo. Impedir operar bajo una bodega inactiva. Proteger unidad base y serialización con historial y control de inventario con saldo o historial. Proteger tipo de bodega y pertenencia de ubicación con registros, aun agotados. Mantener cambios descriptivos y códigos según reglas vigentes. Se agregaron descripciones opcionales en 4.3.A sin introducir un flujo de reasignación.

Para series manuales conservar grafía tras recortar extremos y comparar sin distinguir mayúsculas, admitiendo guiones, puntos y guiones bajos. Una serie nunca identifica otra unidad del mismo producto. Una corrección cambia la serie vigente bajo bloqueo y conserva identificaciones anteriores, causa, fecha y actor. Buscar por cualquier alias. Retirar solo unidades del origen, mantenerlas OUT_OF_STOCK sin ubicación y reincorporarlas justificadamente con la misma identidad. La consignación sigue IN_STOCK.

## Valoración y precisión

- Costo de adquisición o fabricación en moneda base, actualmente COP. Pendiente implica importe nulo. Estimado y documentado admiten cero explícito solo con justificación. Observación de origen opcional. Distribuir un costo común de borrador entre las unidades permitiendo excepciones. Conservar el origen de cada costo.
- Usar numeric y controles explícitos de escala antes de persistir, evitando redondeo silencioso de entradas. Hasta seis decimales de cantidad y costo capturado, doce para importes internos y presentación según la moneda. Calcular en PostgreSQL, redondear mitades alejándolas de cero al límite interno y al presentar.
- Para ordinarios con cobertura completa mantener cantidad Q e importe V globales. Entrada de q a costo c suma q y q × c. Promedio V/Q solo con Q positiva. Por ejemplo, 100 × 500 y 50 × 600 dan 80.000 para 150 unidades aunque se muestren 533,33. En salida parcial descontar V × q / Q y en salida completa agotar V para evitar residuos. Nunca multiplicar por el promedio de pantalla. Ajustes de entrada admiten promedio completo, costo distinto justificado o pendiente. Para series sumar costos específicos presentes y retirar el de cada unidad. Trasladar sin recalcular el costo global.
- Con entradas incompletas separar importes conocidos y cantidades pendientes. Sin salidas completar el ingreso mediante evento y consolidar. Si hay salida con promedio indeterminado permitirla con costo pendiente. No atribuir arbitrariamente la salida a una parte conocida. Marcar el saldo restante para conciliación autorizada de cantidad vigente y valor total antes de consolidar. Conservar salidas originales y distinguir importes históricos de importes actuales demostrables.
- Corregir sobre existencias actuales sin reabrir períodos. Registrar el impacto como diferencia cuando sea calculable y señalar base desconocida en otro caso. Mostrar estimaciones y pendientes de forma expresa. En filtros geográficos aplicar el promedio global a la cantidad local solo si está determinado o sumar unidades identificables, distinguiendo siempre cobertura parcial.

## Autorización y datos económicos

Aplicar la [matriz INV-94](REGLAS_NEGOCIO.md#permisos-efectivos) desde la primera ruta. Reutilizar [sincronización](../src/server/services/permission.service.ts), sesiones y autorización dinámica. La lectura física excluye datos económicos ya desde la consulta, incluidos metadatos, observaciones de costo, historial, respuestas de error, ficha y archivos CSV. Evitar cachés compartidas. Rechazar campos económicos no autorizados y preservar datos omitidos. El cálculo interno al confirmar opera sin devolverlos. Extender eventos admitidos por [auditoría](../src/validators/audit.validation.ts) con identificadores y acciones. Mantener los detalles económicos en registros restringidos.

## Evolución y pruebas previstas

1. Revisar SQL incremental versionado sobre las cinco migraciones y 23 tablas de referencia. Añadir estructuras sin alterar los registros históricos ni inferir saldos iniciales. No crear bodegas de ejemplo. Ensayar instalación limpia y actualización con datos sintéticos de fase 03 en TEST aislado, comprobando identidades, claves, historial y conservación de datos.
2. Actualizar conjuntamente [controles de esquema](../src/server/services/bootstrap.service.ts), [matriz de privilegios](../src/server/deployment.ts), [concesiones](../deploy/grants.sql), permisos mínimos de secuencias, [mantenimiento](../scripts/production.ts) y pruebas con conteos fijos. Recalcular huellas y recuentos esperados de la nueva revisión sin cambiar migraciones anteriores ni relajar comprobaciones. La versión anterior verificaba 26 permisos y asignaciones. Verificar 36 en instalación nueva y altas de SYSTEM_ADMIN sin tocar asignaciones personalizadas en actualización.
3. Para una futura actualización operativa autorizada, confirmar revisión y estado reales, respaldo restaurable, ventana y versión compatible. Detener escritores, aplicar migración y concesiones revisadas, comprobar esquema, sincronizar permisos con sync y verificar acceso antes de reabrir. No repetir initialize ni admin sobre una instalación ya inicializada con administrador. No asumir que la revisión anterior aceptará el nuevo esquema. Ensayar recuperación coordinada antes del cambio.
4. Aplicar la [matriz CA-INV](REQUERIMIENTOS.md#aceptación-de-inventarios) por entrega. Pruebas unitarias para decimales, normalización y permisos. En PostgreSQL aislado usar dos conexiones para doble confirmación, inicial frente a movimiento, retiro simultáneo, serie duplicada, promedio entre bodegas y desactivación concurrente. Forzar error final y verificar ausencia de efectos parciales. Contrastar libro, saldos y unidades. Verificar rutas directas, cambio de rol, ausencia de costos en respuestas y CSV, y recorridos de Oscar con ayuda. Reutilizar la evidencia en 4.8.

## Decisiones técnicas aprobadas

### DT-INV-01 — Modelo físico

Se aprueban las siguientes trece entidades candidatas:

- inventory_documents
- inventory_lines
- inventory_initializations
- inventory_movements
- inventory_balances
- inventory_units
- inventory_serial_numbers
- inventory_line_units
- inventory_movement_units
- inventory_entry_costs
- inventory_movement_costs
- inventory_valuations
- inventory_valuation_events

Se permiten ajustes técnicos menores justificados que no modifiquen las reglas funcionales aprobadas.

### DT-INV-02 — Movimientos y saldos

Los movimientos constituyen la fuente histórica de las cantidades. Los saldos son proyecciones transaccionales reconstruibles.

Conservar las filas de saldo agotado.

No reconstruir automáticamente los saldos en cada consulta. Utilizar verificaciones de consistencia en pruebas y mantenimiento controlado.

### DT-INV-03 — Transacciones, concurrencia e idempotencia

Se aprueba la estrategia transaccional de la propuesta técnica.

Verificar la compatibilidad del orden de bloqueos con Administración, Productos y Catálogos.

Bloquear productos en orden estable para proteger las existencias y la valoración global, incluyendo operaciones sobre un mismo producto en distintas bodegas.

Coordinar los bloqueos de documentos, productos, ubicaciones, saldos y unidades.

Revalidar permisos y configuración dentro de las transacciones correspondientes.

Las confirmaciones repetidas del mismo documento no generarán movimientos adicionales.

### DT-INV-04 — Numeración y protección documental

Utilizar tres secuencias independientes:

- INI: inventarios iniciales.
- AJU: ajustes de entrada y salida.
- TRA: transferencias.

Asignar códigos al primer guardado, con mínimo de cinco dígitos y sin truncamiento.

Permitir saltos y prohibir la reutilización de códigos.

Permitir el descarte atómico de borradores, conservando código, responsable y fecha en auditoría.

Proteger documentos y líneas confirmados mediante controles de servicio y disparadores PostgreSQL.

Los movimientos y eventos históricos serán de solo lectura e inserción para el usuario de aplicación.

Las correcciones físicas se realizarán mediante nuevos documentos compensatorios.

### DT-INV-05 — Inicialización en cero

Toda inicialización confirmada, incluso con cantidad cero, constituye antecedente histórico.

Aplicar las restricciones correspondientes sobre:

- Repetición del inventario inicial.
- Unidad base.
- Control de inventario.
- Modalidad de serialización.
- Tipo de bodega.
- Pertenencia de ubicación.
- Configuración de fracciones.
- Moneda base.

No generar movimientos de cantidad cero.

La desactivación de productos, bodegas y ubicaciones continuará dependiendo de las existencias y demás restricciones vigentes, no exclusivamente de la existencia de historial.

### DT-INV-06 — Descripciones

Incorporar description como atributo opcional de warehouses y warehouse_locations.

Utilizar una migración aditiva y conservar los datos existentes.

### DT-INV-07 — Fracciones

Impedir modificar allowsFractions de una unidad de medida cuando exista historial confirmado de inventario asociado, incluyendo inicializaciones en cero.

Permitir modificaciones descriptivas compatibles con las reglas existentes.

No implementar versionamiento de unidades de medida.

### DT-INV-08 — Moneda base

Impedir cambiar la moneda base desde la primera inicialización o movimiento confirmado, aunque sus costos sean desconocidos.

Mantener COP como moneda base actual.

Conservar la identidad monetaria de los registros económicos y proteger su interpretación histórica.

### DT-INV-09 — Precisión decimal

Utilizar:

- Hasta seis decimales en cantidades capturadas.
- Hasta seis decimales en costos unitarios capturados.
- Doce decimales en importes y cálculos internos que requieran redondeo.
- Presentación monetaria según la configuración de la moneda.
- Cantidades presentadas hasta seis decimales, sin ceros innecesarios.

Determinar numeric(p,s) considerando los tipos existentes, capacidad máxima y resultados de multiplicaciones.

Rechazar entradas que excedan la precisión admitida, evitando redondeo silencioso.

Transportar decimales como cadenas y evitar cálculos económicos con punto flotante de JavaScript.

Respetar cantidades enteras cuando la unidad o la serialización así lo exijan.

### DT-INV-10 — Cálculo y redondeo

Conservar cantidad e importe total como fundamento de la valoración ordinaria.

No utilizar el promedio redondeado de presentación en cálculos posteriores.

Aplicar redondeo de mitades alejadas de cero al límite interno y al presentar.

En salidas parciales utilizar la proporción del importe vigente correspondiente a la cantidad retirada.

Al retirar la totalidad de las existencias, agotar completamente el importe asociado.

### DT-INV-11 — Costos pendientes sin salidas

Cuando existan entradas parcialmente valoradas, conservar los importes conocidos sin presentarlos como valoración total.

Permitir completar los costos pendientes directamente cuando no existan salidas que hayan afectado la valoración indeterminada.

Las transferencias no impiden esta consolidación porque conservan cantidad y valor globales.

### DT-INV-12 — Conciliación posterior a salidas

Permitir salidas físicas con valoración pendiente.

No asignar arbitrariamente una salida a componentes conocidos o desconocidos del promedio.

Cuando una salida afecte una valoración indeterminada, marcar el saldo restante para conciliación económica autorizada.

La conciliación establecerá el importe total o costo promedio sustentado de las existencias actuales, con justificación, calidad, responsable y fecha.

Verificar que las existencias y la versión económica no hayan cambiado desde la revisión.

Conservar los costos pendientes de los movimientos anteriores.

No implementar recálculo retroactivo de costos.

### DT-INV-13 — Calidad de valoraciones combinadas

Para productos ordinarios:

- Documentado más documentado: documentado.
- Documentado más estimado: estimado.
- Estimado más estimado: estimado.
- Cualquier componente pendiente: pendiente.

Conservar la clasificación estimada mientras subsista la valoración combinada, salvo conciliación autorizada y sustentada.

No implementar seguimiento por lotes económicos para determinar qué proporción de un costo estimado ha salido.

Para productos serializados conservar la calidad individual de cada unidad.

### DT-INV-14 — Saldo agotado

Cuando el saldo global llegue a cero:

- El importe vigente será cero.
- No existirá promedio vigente.
- Se cerrará la valoración correspondiente a las existencias agotadas.
- Se conservarán los costos históricos y los pendientes de movimientos anteriores.

Una nueva entrada iniciará una nueva valoración sin arrastrar automáticamente el promedio ni los pendientes del inventario agotado.

### DT-INV-15 — Reincorporación de unidades serializadas

Conservar la identidad permanente y el costo individual anterior como antecedente.

No reutilizar automáticamente el costo anterior.

Un usuario autorizado económicamente podrá reutilizarlo expresamente, establecer un nuevo costo justificado o dejar la valoración pendiente.

Un usuario sin autorización económica podrá realizar la reincorporación física con valoración pendiente, sin acceder a costos históricos.

### DT-INV-16 — Borradores con costos protegidos

Los usuarios sin permisos económicos podrán realizar modificaciones físicas compatibles que preserven los costos registrados.

Permitir agregar líneas sin costo y modificar observaciones físicas.

Los cambios de cantidad de líneas ordinarias podrán conservar el costo unitario cuando sean compatibles, requiriendo una nueva revisión antes de confirmar.

Rechazar eliminaciones, sustituciones o modificaciones que invaliden asociaciones económicas protegidas hasta que intervenga un usuario autorizado.

Aplicar el mismo criterio al descarte completo de borradores.

No revelar importes, calidad ni detalles económicos mediante respuestas, errores o metadatos.

Mantener independiente la autorización de confirmación física conforme a INV-94 e INV-96.

### DT-INV-17 — Privilegios y migraciones

Utilizar migraciones incrementales compatibles con los datos existentes.

No modificar migraciones históricas.

Actualizar controles de esquema, privilegios, concesiones, secuencias, mantenimiento, sincronización y verificaciones con cantidades fijas.

El catálogo pasará de 26 a 36 permisos.

SYSTEM_ADMIN recibirá los permisos nuevos mediante el mecanismo existente. Los demás roles conservarán sus asignaciones.

No aplicar cambios en producción sin respaldo restaurable y autorización posterior.

### DT-INV-18 — Implementación incremental

Implementar progresivamente el diseño aprobado, reutilizando las estructuras existentes.

Priorizar atomicidad, concurrencia, integridad, seguridad y compatibilidad de migraciones.

No introducir dependencias adicionales, motores genéricos ni abstracciones innecesarias.

Aplicar verificaciones proporcionales al riesgo y reutilizar evidencia válida.
