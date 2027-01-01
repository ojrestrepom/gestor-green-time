# Diseño funcional de Inventarios — Gestor Green Time

**Fase 04 · Actividad 4.1 · Consolidación de decisiones aprobadas**

Fuente normativa funcional para el diseño técnico y la implementación incremental. Contiene INV-01 a INV-104, SEG-T01 a SEG-T05 y CA-INV-01 a CA-INV-15. Los ejemplos son ilustrativos, no datos semilla. Las expresiones de propuesta conservadas en los textos originales se interpretan como decisiones aprobadas, salvo reservas explícitas (por ejemplo, validación contable para informes oficiales). Los prototipos no son especificaciones de píxeles. No se aprueban por este documento detalles técnicos todavía pendientes ni cambios en producción.

## Criterios transversales de seguridad

| ID | Criterio |
| --- | --- |
| SEG-T01 | Cada nuevo módulo deberá definir sus permisos funcionales. |
| SEG-T02 | Los permisos se incorporarán al catálogo central existente. |
| SEG-T03 | El rol protegido SYSTEM_ADMIN recibirá los nuevos permisos mediante la sincronización establecida. |
| SEG-T04 | Los demás roles conservarán sus permisos y podrán recibir los nuevos mediante la administración de roles. |
| SEG-T05 | Las interfaces, rutas, servicios y operaciones deberán respetar los permisos efectivos del usuario. |

## Política de documentación

Se mantienen tres niveles de documentación, cada uno orientado a un propósito diferente, pero fundamentados en las mismas decisiones.

**Documentación funcional**

Qué hace el aplicativo, por qué lo hace y cuáles son las reglas del negocio.

REQUERIMIENTOS.md · REGLAS_NEGOCIO.md · DECISIONES.md

**Documentación técnica**

Cómo se implementan las funcionalidades. Orientada a nosotros, Codex y futuros desarrolladores.

ARQUITECTURA.md · MODELO_DATOS.md · CONVENCIONES.md · AGENTS.md

**Centro de ayuda**

Cómo utilizar correctamente el aplicativo, con explicaciones, ejemplos y recomendaciones operativas.

Contenido integrado en el aplicativo y ayuda contextual.

No necesitamos escribir tres veces la misma información. La documentación funcional será la fuente de conocimiento a partir de la cual construiremos tanto la implementación como las ayudas.

Además, esto nos permitirá aprovechar ese conocimiento cuando desarrollemos el asistente inteligente de consulta que habíamos contemplado para Green Time.

# **Bloque A — Existencias iniciales y conteo físico**

## **A.1. Contexto operativo**

Imaginemos cómo será el proceso que realizará el propietario de Green Time durante las próximas semanas.

Actualmente está construyendo el catálogo de productos. Es probable que, mientras realiza el conteo físico, encuentre componentes, accesorios o repuestos que todavía no estén registrados en el aplicativo.

Por tanto, debemos permitir que la construcción del catálogo y el levantamiento del inventario sean actividades simultáneas.

Flujo operativo propuesto para el levantamiento inicial del inventario.

No establecería como requisito que el catálogo de productos esté completamente terminado antes de comenzar a registrar existencias.

## **A.2. Decisiones funcionales aprobadas**

### INV-01 — Inventario inicial progresivo

El inventario inicial podrá registrarse en diferentes jornadas, bodegas y ubicaciones.

No existirá una única operación global de inicialización que obligue a registrar todos los productos simultáneamente.

Por ejemplo:

| Jornada | Actividad                        |
| ------- | -------------------------------- |
| Día 1   | Conteo de tornillería            |
| Día 2   | Conteo de piezas cortadas        |
| Día 3   | Conteo de bombas y resistencias  |
| Día 4   | Conteo de máquinas ensambladas   |
| Día 5   | Conteo de accesorios y repuestos |

Cada jornada podrá generar registros independientes.

### INV-02 — Productos habilitados para inventario

Solamente podrán registrarse existencias de productos que cumplan las siguientes condiciones:

| Atributo existente | Valor requerido |
| ------------------ | --------------- |
| Estado             | Activo          |
| `tracksInventory`  | `true`          |

No será necesario que el producto esté habilitado para compra, fabricación o venta.

Esto nos permite registrar las existencias de materias primas, componentes intermedios, productos terminados y repuestos utilizando el mismo procedimiento.

### INV-03 — Registro por producto y ubicación

La unidad fundamental de control será la combinación:

**Producto + Bodega + Ubicación**

Un mismo producto podrá tener existencias en múltiples ubicaciones.

| Producto            | Bodega  | Ubicación | Cantidad |
| ------------------- | ------- | --------- | -------- |
| Tornillo inoxidable | Taller  | Estante A | 120      |
| Tornillo inoxidable | Taller  | Estante B | 80       |
| Tornillo inoxidable | Oficina | General   | 20       |
| **Total**           |         |           | **220**  |

No será necesario crear diferentes referencias de producto para representar las existencias en diferentes bodegas.

### INV-04 — Cantidades expresadas en la unidad base

Las cantidades se registrarán utilizando la unidad de medida base definida en el producto.

Se respetará la configuración de la unidad respecto a la posibilidad de manejar cantidades fraccionarias.

| Producto         | Unidad base | Cantidad válida | Cantidad inválida |
| ---------------- | ----------- | --------------- | ----------------- |
| Tornillo         | Unidad      | 120             | 120,5             |
| Acero inoxidable | Kilogramo   | 25,75           | −25               |
| Manguera         | Metro       | 12,50           | −12               |
| Bomba de agua    | Unidad      | 8               | 8,25              |

Por ahora no incorporaremos conversiones automáticas entre unidades de medida.

### INV-05 — Documentos de inventario inicial

Propongo que el registro de existencias iniciales se realice mediante documentos que permitan incluir múltiples productos.

Cada documento tendrá un código consecutivo, una fecha, una bodega, una ubicación, un responsable y un conjunto de productos con sus cantidades.

Por ejemplo:

### INV-06 — Estados del documento

Propongo manejar únicamente dos estados para los documentos de inventario inicial.

**Borrador**

Permite agregar, modificar y eliminar productos y cantidades.

No afecta las existencias.

**Confirmado**

Genera los movimientos de entrada correspondientes a los productos registrados.

Afecta las existencias.

El propietario podrá guardar un conteo incompleto y continuar posteriormente.

Una vez confirmado, el documento no podrá modificarse directamente. Las correcciones se realizarán mediante ajustes de inventario.

No necesitamos flujos adicionales de aprobación para esta primera versión.

### INV-07 — Evitar la duplicación del inventario inicial

Una combinación de producto, bodega y ubicación solamente podrá tener una inicialización confirmada, y no podrá inicializarse si ya tiene movimientos de inventario.

Consideremos este ejemplo:

| Operación                                                          | Cantidad | Resultado    |
| ------------------------------------------------------------------ | -------- | ------------ |
| Inventario inicial de tornillos en Taller                          | 120      | Permitido    |
| Inventario inicial de tornillos en Oficina                         | 20       | Permitido    |
| Segundo inventario inicial de tornillos en Taller, misma ubicación | 10       | No permitido |
| Ajuste de entrada de tornillos en Taller                           | 10       | Permitido    |

Esto evitará que accidentalmente se dupliquen las existencias durante el levantamiento.

Si se encuentran cantidades adicionales en una ubicación ya inicializada, se utilizará un ajuste.

### INV-08 — Diferenciar cero de no contabilizado

Esta decisión me parece especialmente importante para el proceso que realizará Green Time.

Un producto que todavía no ha sido contado no es necesariamente un producto sin existencias.

| Producto              | Cantidad registrada | Situación                      |
| --------------------- | ------------------- | ------------------------------ |
| Tornillo inoxidable   | 120                 | Contabilizado                  |
| Bomba de agua         | 0                   | Contabilizado, sin existencias |
| Resistencia eléctrica | —                   | Pendiente de contabilizar      |

El aplicativo debería permitir distinguir estas situaciones durante el levantamiento inicial.

Una cantidad cero confirmada dejará constancia del conteo, pero no generará un movimiento de entrada por cero unidades.

No considero necesario desarrollar un módulo completo de planificación de conteos físicos para conseguirlo. Podemos resolverlo mediante los propios documentos de inicialización.

### INV-09 — Confirmación atómica

La confirmación de un documento deberá realizarse como una única operación.

Si un documento contiene 20 productos y existe un problema con uno de ellos, no se confirmarán parcialmente los otros 19.

El documento permanecerá en borrador y se informará al usuario del problema encontrado.

Esto garantiza que las existencias y el historial de movimientos sean consistentes, incluso si se produce un error durante el proceso.

### INV-10 — Registro independiente de cantidades y costos

La ausencia de información sobre el costo histórico de un producto no impedirá registrar sus existencias iniciales.

Por ejemplo:

| Producto              | Cantidad | Costo unitario |
| --------------------- | -------- | -------------- |
| Tornillo inoxidable   | 120      | $500           |
| Bomba de agua         | 4        | $180.000       |
| Tapa circular         | 18       | Pendiente      |
| Máquina de extracción | 2        | Pendiente      |

El inventario físico podrá consultarse desde el momento de su confirmación.

La valoración económica de las existencias pendientes se completará posteriormente mediante un procedimiento controlado.

Es importante que un costo desconocido no se interprete como un costo de cero pesos. Desarrollaremos esta regla con mayor detalle en el bloque E.

### INV-11 — Fecha de conteo y fecha de registro

Diferenciaría dos fechas:

| Fecha                 | Significado                                                  |
| --------------------- | ------------------------------------------------------------ |
| Fecha de conteo       | Día en que se realizó el conteo físico                       |
| Fecha de confirmación | Momento en que se incorporaron las existencias al aplicativo |

Esto permite que el propietario realice un conteo físico durante una jornada y posteriormente registre los resultados.

En esta primera versión, los movimientos afectarán las existencias al confirmar el documento. No permitiremos que una fecha de conteo anterior reescriba automáticamente el historial de movimientos.

Si hubo entradas o salidas físicas entre el conteo y la confirmación, deberán conciliarse antes de confirmar las cantidades.

### INV-12 — Corrección de errores mediante ajustes

Los errores identificados después de confirmar el inventario inicial se corregirán mediante movimientos de ajuste.

Por ejemplo:

Inventario inicial registrado

# **120**

Conteo físico verificado

# **115**

**Ajuste de salida**

Motivo: corrección del conteo inicial

# **−5**

**Existencia corregida**

# **115**

Se conservará el registro original, el ajuste, su motivo, la fecha y el usuario responsable.


# **Bloque B — Bodegas y ubicaciones**

## **B.1. Contexto operativo de Green Time**

De acuerdo con lo que hemos identificado durante el desarrollo del proyecto, Green Time tiene necesidades de almacenamiento que van más allá de sus instalaciones físicas.

Tenemos cinco posibles bodegas:

| Bodega                     | Tipo    | Propósito                                                                   |
| -------------------------- | ------- | --------------------------------------------------------------------------- |
| Taller                     | Física  | Componentes, materiales y fabricación                                       |
| Oficina                    | Física  | Productos, accesorios y repuestos                                           |
| Venta                      | Física  | Punto de venta previsto                                                     |
| Material en terceros       | Virtual | Materiales entregados para procesos externos                                |
| Inventario en consignación | Virtual | Productos entregados a distribuidores que siguen perteneciendo a Green Time |

No necesariamente deben existir todas desde el primer día. El propietario podrá crearlas conforme las necesite.

La distinción fundamental es que una bodega virtual no representa inventario ficticio. Representa productos reales que pertenecen a Green Time, pero que se encuentran bajo custodia externa.

## **B.2. Organización de las bodegas**

Propongo mantener una estructura sencilla de dos niveles: bodega y ubicación.

**Green Time**

Inventario propio

**Bodegas físicas**

**Taller**

General

Estante A

Estante B

**Oficina**

General

Exhibición

**Venta**

General

**Bodegas virtuales**

**Material en terceros**

Proveedor de corte

Proveedor de rolado

**Inventario en consignación**

Distribuidor A

Distribuidor B

Distribuidor C

Ejemplo de organización. Los nombres de ubicaciones y terceros son ilustrativos.

Esta estructura nos permitirá conocer dónde se encuentra cada producto sin necesidad de desarrollar jerarquías complejas de zonas, pasillos, estantes, niveles y posiciones.

# **B.3. Decisiones funcionales aprobadas**

### INV-13 — Reutilización de los catálogos existentes

El módulo de inventarios utilizará directamente las entidades desarrolladas durante la fase 03:

- `warehouses`
- `warehouse_locations`

No crearemos catálogos paralelos ni duplicaremos la información de almacenamiento.

La administración de bodegas y ubicaciones continuará realizándose desde el módulo de Catálogos.

### INV-14 — Estructura de almacenamiento de dos niveles

Toda existencia estará asociada a una ubicación perteneciente a una bodega.

La estructura será:

`Bodega → Ubicación → Existencias`

No implementaremos ubicaciones anidadas.

Si Green Time necesita identificar posiciones más específicas, podrá utilizar códigos descriptivos.

| Bodega  | Código de ubicación | Nombre              |
| ------- | ------------------- | ------------------- |
| Taller  | EST-A               | Estante A           |
| Taller  | EST-B               | Estante B           |
| Taller  | EST-C-N2            | Estante C — Nivel 2 |
| Oficina | EXH                 | Exhibición          |

Esto proporciona suficiente flexibilidad sin incrementar la complejidad del modelo.

### INV-15 — Ubicación General

Conservaremos la ubicación predeterminada **General**, establecida durante la fase 03.

Cuando una bodega no requiera subdivisiones, todas sus existencias podrán registrarse en esta ubicación.

Si solamente existe una ubicación activa, el aplicativo la seleccionará automáticamente en los formularios de inventario.

No obligaremos al usuario a organizar físicamente todos sus espacios antes de comenzar a registrar las existencias.

### INV-16 — Bodegas físicas y virtuales

Ambos tipos de bodegas podrán almacenar existencias y participar en movimientos de inventario.

| Operación                 | Física | Virtual |
| ------------------------- | ------ | ------- |
| Inventario inicial        | Sí     | Sí      |
| Consulta de existencias   | Sí     | Sí      |
| Ajustes                   | Sí     | Sí      |
| Transferencias de entrada | Sí     | Sí      |
| Transferencias de salida  | Sí     | Sí      |
| Kardex                    | Sí     | Sí      |

No construiremos mecanismos diferentes de almacenamiento según el tipo de bodega.

Las restricciones específicas de los procesos de fabricación externa y consignación se incorporarán cuando desarrollemos esos módulos.

### INV-17 — Inventario propio en custodia externa

Las existencias registradas en bodegas virtuales formarán parte del inventario total de Green Time mientras sean propiedad de la empresa.

Sin embargo, en las consultas diferenciaremos las existencias internas de las externas.

Por ejemplo:

**Máquina de extracción — Referencia de ejemplo**

Existencias internas

# **7**

Unidades

Custodia externa

# **3**

Unidades

Inventario total

# **10**

Unidades

70%

30%

| Bodega Taller              | 5 |
| -------------------------- | - |
| Bodega Oficina             | 2 |
| Inventario en consignación | 3 |

No debemos interpretar automáticamente las diez unidades como disponibles para despacho inmediato desde Green Time.

Más adelante diferenciaremos también las existencias reservadas para pedidos. Por ahora nos concentraremos en las existencias físicas y su ubicación.

### INV-18 — Material en terceros

Utilizaremos una bodega virtual denominada **Material en terceros** para representar los materiales o componentes propios entregados a proveedores para procesos externos.

Cada ubicación podrá representar un proveedor o un lugar de custodia.

Consideremos una situación hipotética en la que Green Time adquiere directamente diez láminas de acero y las entrega a un proveedor para corte.

**1. Recepción de material**

Taller: 10 · Material en terceros: 0 · Total: 10

**2. Entrega de 6 láminas al proveedor**

Taller: 4 · Material en terceros: 6 · Total: 10

**3. Material pendiente de transformación**

Taller: 4 · Material en terceros: 6 · Total: 10

Inventario interno

Custodia externa

Cuando el proveedor transforme las láminas en piezas, estaremos ante una operación de transformación y no ante una simple transferencia.

Ese proceso se resolverá durante la fase de producción.

En esta fase tampoco obligaremos a Green Time a registrar una recepción ficticia en Taller si el material propio se encuentra directamente en las instalaciones del proveedor.

### INV-19 — Inventario en consignación

Utilizaremos una bodega virtual denominada **Inventario en consignación**.

Cada ubicación podrá representar un distribuidor o un punto de almacenamiento externo.

| Bodega                     | Ubicación             | Producto              | Cantidad |
| -------------------------- | --------------------- | --------------------- | -------- |
| Inventario en consignación | Distribuidor Medellín | Máquina de extracción | 3        |
| Inventario en consignación | Distribuidor Cali     | Máquina de extracción | 2        |
| Inventario en consignación | Distribuidor Cali     | Bomba de agua         | 4        |

El propietario podrá registrar las existencias que actualmente tenga bajo esta modalidad sin esperar al desarrollo del módulo de distribuidores.

No se generarán ventas, cuentas por cobrar ni comisiones por el simple hecho de registrar estas existencias.

### INV-20 — Asociación futura con terceros

Como hemos decidido desarrollar inventarios antes que la gestión de terceros, inicialmente las ubicaciones de las bodegas virtuales se identificarán mediante sus códigos y nombres.

Posteriormente podremos establecer relaciones formales con proveedores y distribuidores.

| Fase 04 — Inventarios            | Fase 05 — Terceros                      |
| -------------------------------- | --------------------------------------- |
| Ubicación: Distribuidor Medellín | Asociación al distribuidor registrado   |
| Ubicación: Proveedor de corte    | Asociación al proveedor registrado      |
| Identificación descriptiva       | Identificación mediante relación formal |

Se conservarán los identificadores de las ubicaciones y todo su historial de movimientos.

No tendremos que eliminar las ubicaciones ni trasladar nuevamente las existencias para establecer esas relaciones.

Tampoco crearemos ahora tablas provisionales de proveedores o distribuidores.

### INV-21 — Restricciones de desactivación

Una bodega o ubicación que tenga existencias no podrá desactivarse.

Por ejemplo:

| Ubicación            | Existencias | ¿Puede desactivarse? |
| -------------------- | ----------- | -------------------- |
| Taller — Estante A   | 120         | No                   |
| Taller — Estante B   | 0           | Sí                   |
| Oficina — Exhibición | 3           | No                   |

Si el propietario desea dejar de utilizar una ubicación, deberá trasladar sus existencias a otra ubicación activa.

Para desactivar una bodega, todas sus ubicaciones deberán estar sin existencias. La desactivación de la bodega impedirá operar en cualquiera de sus ubicaciones.

El historial permanecerá disponible para consulta.

Esta decisión implica incorporar una validación de negocio en los servicios existentes de administración de catálogos, cuando implementemos el núcleo de inventarios.

### INV-22 — Conservación de la identidad y significado de las ubicaciones

Permitiremos modificar los nombres, códigos y descripciones de las bodegas y ubicaciones, conservando sus identificadores internos.

Por ejemplo, cambiar:

`Estante A` → `Estante de tornillería`

No afectará las existencias ni el historial.

Sin embargo, no se permitirá trasladar una ubicación a otra bodega si ya tiene registros de inventario, incluso si actualmente tiene saldo cero.

Tampoco se permitirá cambiar el tipo físico o virtual de una bodega que ya tenga historial de inventario.

Si cambia su propósito operativo, se creará una nueva bodega o ubicación y se transferirán las existencias correspondientes.

### INV-23 — Transferencias internas y externas

Una transferencia podrá realizarse entre dos ubicaciones activas diferentes, independientemente de si pertenecen a la misma bodega o a bodegas distintas.

| Origen                     | Destino                    | Permitido |
| -------------------------- | -------------------------- | --------- |
| Taller — Estante A         | Taller — Estante B         | Sí        |
| Taller                     | Oficina                    | Sí        |
| Taller                     | Material en terceros       | Sí        |
| Taller                     | Inventario en consignación | Sí        |
| Inventario en consignación | Taller                     | Sí        |
| Una ubicación              | La misma ubicación         | No        |

Las transferencias no modificarán la cantidad total de inventario propio.

En el bloque C definiremos las reglas de ejecución, atomicidad y validación de existencias.

### INV-24 — Organización flexible del almacenamiento

No estableceremos restricciones iniciales sobre las categorías de productos que pueden almacenarse en cada bodega.

Por ejemplo, no obligaremos a que:

- Los productos terminados solamente estén en la bodega Venta.
- Las materias primas solamente estén en Taller.
- Los repuestos solamente estén en Oficina.

Green Time podrá organizar sus existencias según sus necesidades operativas.

Si posteriormente aparece una necesidad concreta de restringir determinados productos a ciertas bodegas, podremos incorporarla sin anticipar ahora esa complejidad.

# **B.4. Propuesta de consulta de existencias por bodega**

Me gustaría que el módulo de inventarios permita explorar las existencias desde dos perspectivas complementarias:

| Perspectiva  | Pregunta que responde                        |
| ------------ | -------------------------------------------- |
| Por producto | ¿Cuánto tengo de este producto y dónde está? |
| Por bodega   | ¿Qué productos tengo en este lugar?          |

La segunda perspectiva será especialmente útil durante los conteos físicos.

He preparado el siguiente prototipo para ilustrar cómo podríamos consultar las bodegas y sus ubicaciones.

# **B.5. Una consideración para la carga inicial**

Hay una ventaja importante en el modelo que estamos proponiendo.

Supongamos que el propietario comienza registrando todas las existencias del Taller en la ubicación General porque todavía no ha organizado los estantes.

Posteriormente decide distribuir físicamente los productos.

Situación inicial

**Taller — General**

# **200 tornillos**

**Estante A**

# **120**

Tornillos

**Estante B**

# **80**

Tornillos

**Inventario total**

**200 tornillos**

No tendrá que eliminar el inventario inicial ni volver a realizar su registro.

Esto permite que la organización física de la empresa y la implementación del aplicativo evolucionen simultáneamente.

# **B.6. Impacto sobre lo desarrollado**

Considero que el impacto será reducido.

| Elemento existente             | Impacto previsto                                         |
| ------------------------------ | -------------------------------------------------------- |
| Tabla de bodegas               | Reutilización                                            |
| Tabla de ubicaciones           | Reutilización                                            |
| Catálogo de productos          | Reutilización                                            |
| Unidades de medida             | Sin cambios funcionales                                  |
| Administración de bodegas      | Incorporar restricciones de desactivación y modificación |
| Administración de ubicaciones  | Incorporar restricciones de desactivación y modificación |
| Datos existentes en producción | Conservar                                                |
| Gestión de terceros            | Aplazada hasta la fase 05                                |

No propongo modificar ahora los esquemas existentes ni crear anticipadamente relaciones con proveedores y distribuidores.

La necesidad de algún ajuste técnico se verificará durante la actividad 4.2. No he realizado modificaciones al repositorio.

# **Bloque C — Movimientos y ajustes**

Este bloque es especialmente importante porque estamos definiendo el mecanismo que utilizarán posteriormente los módulos de compras, producción y ventas.

Si lo diseñamos adecuadamente, esos módulos no tendrán que implementar su propia lógica de actualización de existencias.

## **C.1. Concepto general**

Toda modificación de las existencias deberá estar respaldada por una operación que explique por qué cambió el inventario.

Los diferentes módulos utilizarán un único mecanismo de control de inventarios.

No vamos a desarrollar ahora las compras, la fabricación o los despachos. Solamente estableceremos una base que permita incorporarlos posteriormente.

## **C.2. Decisiones funcionales aprobadas**

### INV-25 — Tipos de operaciones de inventario

Durante la fase 04 habilitaremos cuatro tipos de operaciones.

| Operación          | Código conceptual | Efecto              |
| ------------------ | ----------------- | ------------------- |
| Inventario inicial | `INITIAL`         | Entrada             |
| Ajuste de entrada  | `ADJUSTMENT_IN`   | Aumento             |
| Ajuste de salida   | `ADJUSTMENT_OUT`  | Disminución         |
| Transferencia      | `TRANSFER`        | Cambio de ubicación |

En las siguientes fases incorporaremos operaciones originadas por compras, fabricación, devoluciones y despachos.

No implementaremos anticipadamente esos procesos.

### INV-26 — Documentos y movimientos

Diferenciaremos el documento que registra una operación de los movimientos individuales que esta genera.

Por ejemplo, un documento de ajuste de entrada puede contener tres productos.

**AJU-00001 — Ajuste de entrada**

Motivo: diferencias encontradas durante el conteo físico.Bodega Taller · Ubicación General

| **Movimiento generado** | **Cantidad** |
| ----------------------- | ------------ |
| Tornillo inoxidable     | +20          |
| Tapa circular           | +3           |
| Bomba de agua           | +1           |

Un documento genera tres movimientos individuales.

Esto permitirá que el usuario gestione operaciones completas y que el aplicativo conserve la trazabilidad individual de cada producto.

### INV-27 — Estados de los documentos

Mantendremos el mismo comportamiento aprobado para el inventario inicial.

| Estado     | Editable | Afecta inventario |
| ---------- | -------- | ----------------- |
| Borrador   | Sí       | No                |
| Confirmado | No       | Sí                |

Esta regla aplicará también a los ajustes y transferencias.

Los borradores podrán descartarse. Los documentos confirmados no podrán eliminarse ni modificarse directamente.

No incorporaremos flujos de aprobación adicionales en esta primera versión.

### INV-28 — Existencias negativas no permitidas

No permitiremos que una operación genere existencias negativas en ninguna ubicación.

Por ejemplo:

| Concepto                          | Cantidad            |
| --------------------------------- | ------------------- |
| Existencias en Taller             | 18                  |
| Cantidad solicitada para traslado | 20                  |
| Resultado                         | Operación rechazada |

Aunque existan otras unidades del mismo producto en Oficina, no podremos descontarlas automáticamente de esa bodega.

El usuario deberá identificar el origen real de los productos.

Esta regla será fundamental cuando incorporemos los procesos de fabricación y despacho.

### INV-29 — Ajustes de entrada

Un ajuste de entrada permitirá aumentar las existencias cuando exista una diferencia física justificada.

Algunos ejemplos:

| Situación                                                  | Ajuste |
| ---------------------------------------------------------- | ------ |
| Se encontraron tornillos que no habían sido contabilizados | +20    |
| Se registraron 15 tapas, pero realmente había 18           | +3     |
| Se encontraron dos bombas almacenadas en una caja          | +2     |

El ajuste requerirá un motivo y conservará la información del usuario responsable.

Cuando estén disponibles los módulos de compras y producción, las entradas ordinarias deberán registrarse desde sus respectivos procesos y no mediante ajustes.

### INV-30 — Ajustes de salida

Un ajuste de salida permitirá disminuir las existencias por situaciones que no correspondan a una venta o consumo ordinario de fabricación.

Por ejemplo:

| Situación                           | Ajuste  |
| ----------------------------------- | ------- |
| Diferencia de conteo físico         | −5      |
| Componente deteriorado y descartado | −1      |
| Pérdida de material                 | −2,5 kg |

No desarrollaremos todavía un catálogo especializado de motivos de ajuste.

Inicialmente será suficiente un campo obligatorio de texto que explique la operación.

### INV-31 — Ajustes mediante conteo físico

Me gustaría que el usuario tenga dos formas sencillas de determinar la cantidad de un ajuste:

- Indicar directamente la cantidad que debe ingresar o salir.
- Indicar la cantidad física encontrada para que el aplicativo calcule la diferencia.

La segunda opción será especialmente útil durante las verificaciones de inventario.

Ambas modalidades utilizarán internamente los mismos movimientos de ajuste.

Si las existencias cambian mientras el usuario está preparando un ajuste basado en conteo físico, deberá revisar nuevamente la diferencia antes de confirmar. No recalcularemos silenciosamente un ajuste que podría dejar de representar el conteo realizado.

### INV-32 — Transferencias de inventario

Una transferencia permitirá trasladar uno o varios productos entre dos ubicaciones diferentes.

Cada producto transferido generará dos movimientos relacionados:

Origen

**Taller**

# **120**

−30 unidades

**Saldo: 90**

Destino

**Oficina**

# **20**

+30 unidades

**Saldo: 50**

**Inventario total antes y después**

## **140**

Los movimientos de entrada y salida pertenecerán a la misma operación.

No se permitirá confirmar uno sin confirmar el otro.

### INV-33 — Transferencias inmediatas

Inicialmente manejaremos transferencias directas entre origen y destino.

No incorporaremos estados adicionales como:

- Preparando traslado.
- En tránsito.
- Pendiente de recepción.
- Recibido parcialmente.

La transferencia deberá confirmarse cuando corresponda registrar el cambio efectivo de ubicación.

Si posteriormente Green Time necesita controlar mercancía en tránsito durante períodos significativos, podremos evaluar una ubicación virtual para ese propósito.

Por ahora considero que sería una complejidad innecesaria.

### INV-34 — Atomicidad de las operaciones

Toda operación confirmada deberá completarse íntegramente o no realizarse.

Por ejemplo, una transferencia contiene:

| Producto  | Solicitado | Disponible |
| --------- | ---------- | ---------- |
| Tornillos | 30         | 120        |
| Tapas     | 5          | 18         |
| Bombas    | 4          | 2          |

En este caso se rechazará la transferencia completa.

No se trasladarán los tornillos y las tapas dejando pendientes las bombas.

El usuario podrá corregir el documento y confirmarlo nuevamente.

### INV-35 — Control de operaciones simultáneas

El aplicativo deberá garantizar la consistencia del inventario cuando dos usuarios estén trabajando simultáneamente.

Existencia disponible inicialmente

# **10 unidades**

**Usuario A**\
Solicita retirar 7 unidades.

**Usuario B**\
Solicita retirar 6 unidades.

&#x20;Operación A

Confirmada primero.

**Saldo: 3**

&#x20;Operación B

Rechazada por saldo insuficiente.

**Saldo: 3**

Ejemplo en el que la operación A se confirma primero. El orden real dependerá de la ejecución de las transacciones.

La validación definitiva se realizará en el servidor durante la confirmación, no solamente en la interfaz.

### INV-36 — Prevención de operaciones duplicadas

Si el usuario hace doble clic en el botón Confirmar o se presenta una interrupción de comunicación, el aplicativo no deberá registrar dos veces los movimientos del mismo documento.

Cada documento podrá confirmarse una sola vez.

La interfaz deshabilitará el botón durante la operación, pero la protección definitiva estará en el servidor y en la transacción de base de datos.

### INV-37 — Historial inalterable de movimientos

Los movimientos confirmados formarán parte del historial permanente de inventarios.

No se permitirá modificar directamente:

| Información         | Comportamiento |
| ------------------- | -------------- |
| Producto            | Inalterable    |
| Cantidad            | Inalterable    |
| Ubicación           | Inalterable    |
| Tipo de movimiento  | Inalterable    |
| Documento de origen | Inalterable    |
| Fecha de registro   | Inalterable    |
| Usuario responsable | Inalterable    |

Las correcciones deberán generar nuevos movimientos.

Esto no impide cambiar el nombre comercial de un producto o una ubicación, porque su identidad interna permanecerá estable.

### INV-38 — Corrección de operaciones confirmadas

Si una transferencia o ajuste fue registrado incorrectamente, se realizará una operación compensatoria.

Por ejemplo:

| Operación                         | Taller | Oficina |
| --------------------------------- | ------ | ------- |
| Existencia original               | 100    | 20      |
| Transferencia incorrecta de 30    | 70     | 50      |
| Transferencia compensatoria de 20 | 90     | 30      |

El resultado final corresponde a un traslado de diez unidades, pero el historial explica lo que realmente ocurrió.

Cuando la operación sea una corrección, deberá poder identificarse el documento que la originó.

No implementaría inicialmente un motor automático de anulaciones. Las operaciones compensatorias deberán respetar las mismas reglas de disponibilidad que cualquier otro movimiento.

### INV-39 — Protección de la configuración de productos

Esta decisión complementa las restricciones aprobadas para bodegas y ubicaciones.

Cuando un producto tenga existencias o historial de inventario, debemos proteger aquellos atributos cuya modificación pueda alterar el significado de los movimientos registrados.

| Modificación                     | Comportamiento propuesto                    |
| -------------------------------- | ------------------------------------------- |
| Nombre del producto              | Permitida                                   |
| Código comercial                 | Permitida según las reglas existentes       |
| Categoría                        | Permitida                                   |
| Descripción                      | Permitida                                   |
| Unidad de medida base            | Bloqueada si existe historial de inventario |
| Desactivar control de inventario | Bloqueado si existen saldos o historial     |
| Desactivar producto              | Bloqueado mientras existan saldos           |

Los productos desactivados sin existencias conservarán su historial.

El cambio de configuración respecto a números de serie lo discutiremos específicamente en el bloque D.

### INV-40 — Separación entre inventario y procesos comerciales

Los movimientos de inventario no representarán automáticamente operaciones financieras o comerciales.

| Operación                         | Afecta existencias | Genera venta |
| --------------------------------- | ------------------ | ------------ |
| Inventario inicial                | Sí                 | No           |
| Ajuste de entrada                 | Sí                 | No           |
| Ajuste de salida                  | Sí                 | No           |
| Transferencia a consignación      | Sí, por ubicación  | No           |
| Transferencia a proveedor externo | Sí, por ubicación  | No           |

Tampoco se generarán automáticamente cuentas por pagar, cuentas por cobrar o comisiones.

Esto nos permite desarrollar y utilizar el módulo de inventarios sin depender de los módulos pendientes.

# **C.3. Propuesta de interfaz para transferencias**

Me gustaría conservar una estructura común entre los documentos de inventario inicial, ajustes y transferencias.

El usuario aprenderá una sola forma de trabajar con documentos y encontrará comportamientos similares en las diferentes operaciones.

En la implementación real incorporaremos el selector de productos, la búsqueda por código y nombre, los documentos en borrador y los permisos correspondientes.

# **C.4. Contenido adicional para el Centro de ayuda**

Aprovechando tu observación inicial, incorporaremos los siguientes artículos derivados de este bloque.

| Artículo                         | Propósito                                                  |
| -------------------------------- | ---------------------------------------------------------- |
| Cómo funcionan los movimientos   | Explicar por qué no se editan directamente las existencias |
| Ajustes de entrada y salida      | Identificar cuándo corresponde utilizarlos                 |
| Ajustes por conteo físico        | Calcular y registrar diferencias                           |
| Transferencias entre ubicaciones | Trasladar productos sin duplicarlos                        |
| Corrección de movimientos        | Explicar las operaciones compensatorias                    |
| Existencias insuficientes        | Comprender y resolver el rechazo de una operación          |
| Documentos de inventario         | Diferenciar borradores y documentos confirmados            |
| Historial de movimientos         | Interpretar la trazabilidad de un producto                 |

También aprovecharemos la ayuda contextual que desarrollamos en la fase 03 para que el usuario pueda consultar estas explicaciones sin abandonar el formulario que está diligenciando.

# Bloque D — Números de serie

## D.1. Contexto funcional
Durante la fase 03 incorporamos el atributo requiresSerialNumber en los productos, anticipando que determinadas referencias necesitarían un seguimiento individual.

Ahora debemos darle un propósito operativo a ese atributo.

La diferencia fundamental es que algunos productos se controlan únicamente por cantidades, mientras que otros requieren identificar cada unidad física.


Producto no serializado
Tornillo inoxidable120 unidades
Basta con conocer la cantidad y la ubicación.




Producto serializado
Máquina de extracción3 unidades
Necesitamos conocer la identidad y ubicación de cada máquina.



Esto será particularmente útil para Green Time porque posteriormente podremos conocer el historial de fabricación, venta, despacho, consignación y eventualmente garantía de cada máquina.

No necesitamos desarrollar todos esos procesos ahora. Solamente debemos establecer la identidad de las unidades físicas.
## D.2. Referencia de producto y unidad serializada
Considero importante conservar la separación entre ambos conceptos.
PRD-00125
Máquina de extracción de 20 litros
Referencia comercial
GT-00001
Taller

GT-00002
Oficina

GT-00003
Consignación


Una referencia comercial puede tener múltiples unidades físicas identificadas individualmente. Los códigos son ilustrativos.
No crearemos una referencia de producto diferente por cada máquina fabricada.
## D.3. Decisiones funcionales aprobadas
### INV-41 — Control de serialización por producto
Se utilizará el atributo existente requiresSerialNumber para determinar si un producto requiere seguimiento individual.
| Configuración | Comportamiento |
| --- | --- |
| tracksInventory = false | No registra existencias |
| tracksInventory = true, requiresSerialNumber = false | Control por cantidades |
| tracksInventory = true, requiresSerialNumber = true | Control por cantidades y unidades serializadas |
No se permitirá habilitar números de serie para productos que no controlan inventario.

Tampoco limitaremos la serialización exclusivamente a las máquinas fabricadas por Green Time. Podría aplicarse a bombas, motores u otros equipos adquiridos externamente si existe una necesidad de seguimiento individual.
### INV-42 — Identidad individual de las unidades
Cada unidad serializada tendrá un identificador interno permanente, independiente del número de serie visible.

La información funcional mínima será:
| Atributo conceptual | Descripción |
| --- | --- |
| id | Identificador interno |
| productId | Referencia de producto |
| serialNumber | Número de serie visible |
| Ubicación actual | Lugar donde se encuentra |
| Estado | Situación respecto al inventario |
| Fecha de registro | Momento de incorporación |
| Observaciones | Información complementaria opcional |
La estructura definitiva de las tablas se establecerá durante la actividad 4.2.
### INV-43 — Unicidad de los números de serie
Propongo que el número de serie sea único dentro de cada referencia de producto.
| Producto | Número de serie | Resultado |
| --- | --- | --- |
| Máquina de 20 litros | GT-001 | Permitido |
| Máquina de 20 litros | GT-001 | Duplicado |
| Bomba de agua | GT-001 | Permitido |
Esta decisión permite registrar productos de diferentes fabricantes cuyos sistemas de numeración podrían coincidir.

Cuando Green Time fabrique sus propias máquinas, podremos establecer una numeración global para ellas mediante el módulo de producción.

No necesitamos imponer esa política a todos los productos adquiridos externamente.
### INV-44 — Registro manual de números de serie
Durante el levantamiento del inventario inicial, el usuario podrá ingresar los números de serie que ya tengan los productos.

Se admitirán códigos alfanuméricos, incluyendo caracteres habituales de identificación como guiones, puntos y guiones bajos.

Propongo eliminar los espacios exteriores y comparar los números de serie sin distinguir mayúsculas de minúsculas, conservando su representación original para consulta.

No construiremos todavía un generador automático de números de serie de fabricación.
### INV-45 — Productos existentes sin número de serie
Es posible que Green Time tenga máquinas que nunca fueron identificadas individualmente.

No quisiera que esto impidiera realizar el inventario inicial.

Propongo que el propietario pueda asignar manualmente un número de serie interno a esas unidades durante el conteo.

Por ejemplo:
| Máquina existente | Número asignado |
| --- | --- |
| Máquina almacenada en Taller | GT-INI-0001 |
| Máquina almacenada en Oficina | GT-INI-0002 |
| Máquina en consignación | GT-INI-0003 |
Estos códigos son ejemplos, no una nomenclatura obligatoria.

La recomendación operativa será colocar físicamente una etiqueta o identificación en la máquina para que exista correspondencia entre el aplicativo y el producto real.

No se permitirá confirmar una unidad serializada sin identificación.
### INV-46 — Correspondencia entre cantidades y números de serie
Para un producto serializado, la cantidad registrada deberá coincidir exactamente con el número de unidades identificadas.
| Cantidad | Números de serie registrados | Resultado |
| --- | --- | --- |
| 3 | 3 | Permitido |
| 3 | 2 | Rechazado |
| 3 | 4 | Rechazado |
| 0 | 0 | Permitido |
Las cantidades de productos serializados siempre serán enteras.

En la interfaz, preferiría que la cantidad se calcule automáticamente a partir de los números de serie ingresados, evitando que el usuario tenga que mantener dos valores independientes.
### INV-47 — Registro de números de serie en el inventario inicial
Los números de serie se incorporarán mediante el mismo documento de inventario inicial aprobado en el bloque A.

No existirá un procedimiento independiente para registrar primero las máquinas y posteriormente incorporarlas a las existencias.

La confirmación del documento incorporará simultáneamente las unidades serializadas, sus ubicaciones y los movimientos de inventario.
### INV-48 — Ubicación única de cada unidad serializada
Una unidad serializada solamente podrá encontrarse en una ubicación de inventario en un momento determinado.

No será posible registrar simultáneamente la misma máquina en Taller y Oficina.

La existencia de productos serializados por ubicación deberá coincidir con el número de unidades individuales que se encuentren allí.

Esta regla se validará en el servidor.
### INV-49 — Transferencias de productos serializados
Para transferir productos serializados no bastará con indicar la cantidad. Será necesario seleccionar las unidades específicas que serán trasladadas.
La identidad de cada máquina se conservará durante todas las transferencias.
### INV-50 — Ajustes de entrada de unidades serializadas
Un ajuste de entrada deberá identificar las unidades que se incorporan al inventario.

Podrá utilizarse para registrar una unidad encontrada que no estaba contabilizada o para reincorporar una unidad previamente retirada mediante un ajuste incorrecto.

Si la unidad ya existe en el historial, se reutilizará su identidad. No se creará un segundo registro con el mismo número de serie.

La reincorporación deberá estar justificada y no podrá realizarse si la unidad ya se encuentra en inventario.
### INV-51 — Ajustes de salida de unidades serializadas
Para retirar productos serializados mediante un ajuste, el usuario deberá seleccionar los números de serie correspondientes.

Por ejemplo, si se determina que una máquina está deteriorada y será descartada, deberá identificarse exactamente cuál máquina sale del inventario.

El registro de la unidad no se eliminará.

Se conservará su historial, aunque deje de formar parte de las existencias.
### INV-52 — Estados de las unidades serializadas
Inicialmente propongo solamente dos estados funcionales:
| Estado | Significado |
| --- | --- |
| IN_STOCK | La unidad forma parte del inventario propio |
| OUT_OF_STOCK | La unidad ha salido del inventario propio |
Una máquina en consignación continuará en estado IN_STOCK, porque todavía pertenece a Green Time.

No crearemos estados adicionales como vendida, reservada, en reparación, en garantía o en fabricación hasta que los respectivos procesos estén disponibles.

La causa de la salida se conocerá mediante el documento y el historial de movimientos.
### INV-53 — Historial individual de cada unidad
Además del Kardex por producto, podremos consultar el historial de una unidad serializada.
GT-INI-0003
Máquina de extracción de 20 litros
En inventario

Ubicación actualInventario en consignación
Distribuidor Medellín

Historial de movimientos
1. Transferencia a consignación
   15/01/2027 · TRA-00008Oficina → Distribuidor Medellín
2. Transferencia interna
   09/01/2027 · TRA-00003Taller → Oficina
3. Inventario inicial
   04/01/2027 · INI-00001Entrada en Taller — General
Ejemplo ilustrativo de la trazabilidad individual.
En las siguientes fases este historial podrá complementarse con información de fabricación, compras, ventas y despachos.
### INV-54 — Corrección de números de serie
Puede ocurrir que el propietario cometa un error de digitación al registrar un número de serie.

Por ejemplo:

GT-INI-0031 en lugar de GT-INI-0013.

No considero necesario retirar la máquina del inventario y volver a incorporarla para corregir ese error.

Propongo permitir una corrección autorizada del número de serie, conservando:
- El identificador interno de la unidad.
- El número de serie anterior y el nuevo.
- El motivo de la corrección.
- El usuario responsable y la fecha.
- Todo el historial de movimientos.
El nuevo número deberá estar disponible para esa referencia. Los números históricos no podrán reutilizarse para identificar otra unidad del mismo producto.

Esta corrección no modificará las cantidades ni las ubicaciones.

Deberemos contemplar un permiso específico para esta operación en el bloque F.
### INV-55 — Protección de la configuración de serialización
Una vez que un producto tenga historial de inventario, no se permitirá modificar directamente su configuración requiresSerialNumber.
| Situación | Cambio de configuración |
| --- | --- |
| Producto nuevo sin movimientos | Permitido |
| Producto con existencias no serializadas | Bloqueado |
| Producto serializado con existencias | Bloqueado |
| Producto con historial y saldo cero | Bloqueado |
Si posteriormente Green Time necesita convertir un producto existente de control ordinario a serializado, evaluaremos un procedimiento específico de migración.

No construiremos anticipadamente ese mecanismo.
### INV-56 — Documentos con productos mixtos
Un mismo documento de inventario podrá contener productos serializados y no serializados.

Por ejemplo:
| Producto | Cantidad | Identificación |
| --- | --- | --- |
| Tornillo inoxidable | 120 | Por cantidad |
| Tapa circular | 18 | Por cantidad |
| Máquina de extracción | 2 | GT-001, GT-002 |
| Bomba de agua | 1 | BOM-025 |
No obligaremos al propietario a crear documentos independientes para cada modalidad de control.

La confirmación seguirá siendo atómica, conforme a las decisiones de los bloques A y C.
## D.4. Preparación para las siguientes fases
La ventaja de incorporar ahora la identidad de las unidades físicas es que posteriormente podremos aprovecharla sin desarrollar sistemas paralelos.
| Fase | Uso futuro de los números de serie |
| --- | --- |
| 04 — Inventarios | Identificación, ubicación e historial |
| 05 — Terceros | Identificación de custodios externos |
| 06 — Compras | Registro de equipos serializados adquiridos |
| 07 — Producción | Identificación de máquinas fabricadas |
| 08 — Ventas | Identificación de máquinas despachadas |
| 09 — Gestión financiera | Consulta de costos asociados cuando corresponda |
| Futuras ampliaciones | Garantías, mantenimiento y servicio posventa |
Por ejemplo, en algún momento Green Time podría recibir una llamada de un cliente que necesita un repuesto para una máquina adquirida dos años atrás.

Con su número de serie podríamos llegar a identificar la versión de fabricación, los componentes utilizados y la operación comercial mediante la cual fue entregada.

Esa posibilidad surge de una buena identificación inicial, no de construir ahora todos esos módulos.
## D.5. Centro de ayuda
Incorporaremos los siguientes contenidos a la planificación de las ayudas.
| Artículo | Contenido |
| --- | --- |
| Productos serializados y no serializados | Cuándo utilizar cada modalidad |
| Identificación de máquinas y equipos | Diferencia entre referencia y número de serie |
| Inventario inicial de productos serializados | Registro de las unidades existentes |
| Asignación de números de serie internos | Identificación física de equipos antiguos |
| Transferencias de unidades serializadas | Selección de las unidades específicas |
| Ajustes de unidades serializadas | Incorporación y retiro justificado |
| Consulta del historial individual | Trazabilidad de cada máquina |
| Corrección de números de serie | Procedimiento, permisos y restricciones |
En particular, la ayuda deberá explicar por qué un producto serializado no puede incorporarse al inventario indicando solamente su cantidad.
## D.6. Alcance y simplicidad
Para evitar que la serialización incremente innecesariamente el alcance de esta fase, establecería los siguientes límites:
| Funcionalidad | Fase 04 |
| --- | --- |
| Registro manual de números de serie | Incluido |
| Identificación de unidades existentes | Incluido |
| Consulta de ubicación individual | Incluido |
| Historial individual | Incluido |
| Transferencias y ajustes serializados | Incluido |
| Corrección auditada de identificación | Incluido |
| Generación automática de seriales de fabricación | Aplazado |
| Impresión automática de etiquetas | Aplazado |
| Lectura de códigos QR y barras | Aplazado |
| Gestión de lotes y vencimientos | Aplazado |
| Garantías y mantenimiento | Aplazado |
De esta manera podemos ofrecer trazabilidad individual desde la primera versión del módulo de inventarios sin convertirlo en un sistema especializado de gestión de activos.

# Bloque E — Costos y valoración inicial

## E.1. Contexto operativo de Green Time
Recordemos que Green Time tiene productos de diferentes naturalezas económicas:
| Producto | Origen del costo |
| --- | --- |
| Lámina de acero inoxidable | Adquisición de materia prima |
| Tornillo | Compra directa |
| Tapa circular | Material y servicio de corte |
| Cilindro de acero | Material, corte y rolado |
| Bomba de agua | Compra a proveedor externo |
| Máquina de extracción | Componentes, materiales, servicios y fabricación |
Actualmente es probable que el propietario conozca con relativa facilidad el costo de una bomba de agua, pero que tenga dificultades para determinar el costo exacto de una máquina fabricada hace varios meses.

No debemos convertir esa dificultad en un impedimento para implementar el sistema.

Propongo que distingamos dos dimensiones complementarias del inventario.
Inventario físico
¿Qué tenemos y dónde?Cantidades, unidades de medida, ubicaciones y números de serie.

Prioridad inmediata


Valoración económica
¿Cuánto nos ha costado lo que tenemos?Costos unitarios, valores acumulados y costos pendientes.

Construcción progresiva



Ambas dimensiones estarán relacionadas, pero no exigiremos que la segunda esté completamente resuelta para comenzar a trabajar con la primera.
## E.2. Diferencia entre costo y precio de venta
Durante la fase 03 incorporamos el precio de venta de referencia dentro de la ficha del producto.

Es importante que no confundamos ese valor con el costo del inventario.
Máquina de extracción — Ejemplo ilustrativo
Costo unitario$1.800.000

Precio de venta de referencia$3.000.000


60%

40%


Costo
Margen bruto potencial

Existencias

3 unidades

Valor del inventario al costo

$5.400.000

Valor potencial de venta

$9.000.000

Ejemplo sin IVA, comisiones ni descuentos. El margen potencial no constituye una utilidad realizada.
Más adelante, esta separación será fundamental para calcular la rentabilidad de las operaciones, especialmente cuando incorporemos los precios preferenciales y las comisiones de los distribuidores.
## E.3. Decisiones funcionales aprobadas
### INV-57 — Valoración del inventario al costo
El valor económico del inventario se calculará utilizando los costos de adquisición o fabricación de los productos, no sus precios de venta.

La relación básica será:
\[
V=Q\times C_u
\]

Donde \(Q\) es la cantidad y \(C_u\) es el costo unitario.

El precio de venta de referencia continuará siendo un atributo comercial independiente.
### INV-58 — Moneda base de valoración
La valoración del inventario se realizará en la moneda base configurada en el aplicativo.

Para Green Time será el peso colombiano (COP), conforme a lo establecido durante la fase 03.
| Producto | Costo unitario | Moneda |
| --- | --- | --- |
| Tornillo inoxidable | 500 | COP |
| Bomba de agua | 180.000 | COP |
| Máquina de extracción | 1.800.000 | COP |
Cuando desarrollemos compras internacionales, podremos registrar el valor original en moneda extranjera y su conversión a la moneda base.

No implementaremos ahora un sistema de tasas de cambio.
### INV-59 — Costo inicial opcional
Durante el registro del inventario inicial, el usuario podrá indicar el costo unitario de cada producto cuando disponga de esa información.

No será obligatorio.
| Producto | Cantidad | Costo unitario | Valor inicial |
| --- | --- | --- | --- |
| Tornillo inoxidable | 120 | $500 | $60.000 |
| Tapa circular | 18 | $25.000 | $450.000 |
| Bomba de agua | 4 | $180.000 | $720.000 |
| Máquina de extracción | 2 | Pendiente | Pendiente |
Los cuatro productos podrán incorporarse al inventario físico.

Esta decisión mantiene lo aprobado en INV-10.
### INV-60 — Diferenciar costo cero de costo desconocido
Un costo desconocido no se representará mediante el valor cero.
| Costo registrado | Interpretación |
| --- | --- |
| $180.000 | Costo conocido |
| $0 | Costo explícitamente registrado como cero |
| Sin información | Costo pendiente de valoración |
El costo cero será excepcional y requerirá una justificación.

Así evitaremos que el aplicativo interprete que una máquina cuyo costo desconocemos no tiene valor económico.
### INV-61 — Costos estimados y costos documentados
Durante el levantamiento inicial, el propietario podría conocer aproximadamente el costo de algunos productos sin disponer de sus soportes originales.

Propongo admitir tres situaciones de valoración.
| Situación | Significado |
| --- | --- |
| Pendiente | No se ha determinado el costo |
| Estimado | El costo corresponde a una aproximación razonable |
| Documentado | El costo se fundamenta en información de adquisición o fabricación |
Por ejemplo, el propietario podría estimar que fabricar una máquina almacenada le costó $1.800.000, aunque todavía no tenga identificados todos los costos de sus componentes.

Podrá registrar ese valor como estimado.

La clasificación Documentado no implicará que el sistema haya realizado una verificación contable o tributaria.
### INV-62 — Información de respaldo de la valoración
Cuando se registre un costo inicial, se podrá indicar su origen mediante una observación.
| Producto | Origen de la valoración |
| --- | --- |
| Bomba de agua | Factura de compra |
| Tornillo | Último precio de adquisición conocido |
| Tapa circular | Estimación de material y corte |
| Máquina | Estimación realizada por el propietario |
Para esta fase no exigiría adjuntar facturas ni desarrollar un nuevo gestor de documentos de costos.

Los soportes formales se incorporarán desde los módulos de compras, fabricación y gestión financiera.
### INV-63 — Costo promedio ponderado para productos no serializados
Propongo utilizar el costo promedio ponderado móvil como método de valoración operativa de los productos no serializados.

Es un método relativamente sencillo y adecuado para componentes intercambiables adquiridos en diferentes momentos y a diferentes precios.

Por ejemplo, Green Time tiene 100 tornillos cuyo costo unitario es de $500 y posteriormente adquiere otros 50 a $600.
\[
C_{\text{promedio}}=
\frac{100(500)+50(600)}{150}
\]

\[
C_{\text{promedio}}=\$533,33\ldots
\]

No propongo implementar simultáneamente métodos FIFO, LIFO y promedio ponderado ni ofrecer un selector de métodos de valoración.

El promedio ponderado sería nuestro método operativo propuesto. Antes de utilizarlo como base de informes contables oficiales, Green Time deberá validarlo con su contador.
### INV-64 — Costo promedio por referencia de producto
Para productos no serializados, propongo manejar un costo promedio global por referencia, independientemente de la bodega donde se encuentren las existencias.

Por ejemplo, durante la carga inicial:
| Bodega | Cantidad | Costo unitario inicial | Valor |
| --- | --- | --- | --- |
| Taller | 100 | $500 | $50.000 |
| Oficina | 50 | $600 | $30.000 |
| Total | 150 | $533,33… | $80.000 |
Después de incorporar ambos registros, las 150 unidades tendrán un costo promedio operativo común.

Los costos originales de entrada permanecerán registrados en el historial.

Esto simplificará considerablemente las transferencias y la valoración consolidada de Green Time.
### INV-65 — Costo individual para productos serializados
Para los productos serializados, propongo conservar el costo específico de cada unidad física.

Esto resulta especialmente importante para las máquinas fabricadas por Green Time.

Dos máquinas de la misma referencia podrían haber sido fabricadas utilizando componentes adquiridos a precios diferentes.
Máquina de extracción de 20 litros
| PRD-00125 · Tres unidades serializadasNúmero de serie | Ubicación | Costo individual |
| --- | --- | --- |
| GT-00001 | Taller | $1.750.000 |
| GT-00002 | Oficina | $1.820.000 |
| GT-00003 | Consignación | $1.900.000 |
Valor total de las tres máquinas

$5.470.000

Datos ilustrativos. El costo de cada máquina permanece asociado a su identidad individual.
Cuando se venda la máquina GT-00002, podremos identificar su costo específico de $1.820.000.

Esta capacidad será especialmente valiosa para analizar la rentabilidad real de cada máquina vendida.
### INV-66 — Registro simplificado de costos serializados
Aunque cada unidad serializada tenga su propio costo, no obligaremos al propietario a diligenciar individualmente el mismo valor cuando varias unidades compartan un costo inicial.

Podrá indicar un costo común y posteriormente modificar las unidades que tengan costos diferentes, mientras el documento permanezca en borrador.
### INV-67 — Valoración posterior de existencias iniciales
El propietario podrá completar posteriormente los costos pendientes del inventario inicial.

Esta operación no modificará las cantidades ni las ubicaciones.

Por ejemplo:
Antes de valorar18 tapas circulares
Costo pendiente


Después de valorar18 tapas circulares
$450.000



Cantidad modificada

0 unidades

Costo unitario asignado

$25.000


La valoración posterior tendrá su propio registro de auditoría.

No editaremos directamente el documento de inventario inicial confirmado.
### INV-68 — Tratamiento de inventarios parcialmente valorados
Cuando un producto no serializado tenga entradas con costos conocidos y otras con costos pendientes, no calcularemos un promedio definitivo suponiendo que las cantidades pendientes tienen costo cero.

Por ejemplo:
| Concepto | Cantidad | Valor conocido |
| --- | --- | --- |
| Entrada valorada | 100 | $50.000 |
| Entrada sin valorar | 50 | Pendiente |
| Total | 150 | Valoración incompleta |
El aplicativo informará que el costo promedio global está pendiente de consolidación.

Podremos consultar las 150 unidades físicas, pero no afirmaremos que el inventario total vale $50.000.

Para evitar complejidades innecesarias, durante esta fase, si ya hubo salidas de una referencia con valoración pendiente, completar su costo requerirá una conciliación autorizada de las existencias actuales. No recalcularemos automáticamente los costos de movimientos históricos.
### INV-69 — Valoración de ajustes de entrada
Un ajuste de entrada de un producto no serializado podrá utilizar el costo promedio vigente, siempre que esté completamente determinado.

También podrá registrarse un costo unitario diferente cuando exista una justificación.
| Situación | Tratamiento |
| --- | --- |
| Se encuentran tornillos adicionales | Utilizar promedio vigente |
| Se incorpora un componente con costo conocido diferente | Registrar costo justificado |
| No existe información de costos | Mantener valoración pendiente |
| Se incorpora una máquina serializada | Registrar costo individual, si se conoce |
No utilizaremos automáticamente el precio de venta como costo de entrada.
### INV-70 — Valoración de ajustes de salida
Los ajustes de salida utilizarán el costo vigente del producto en el momento de confirmar la operación.

Para productos no serializados se utilizará el promedio ponderado disponible.

Para productos serializados se utilizará el costo específico de las unidades retiradas.

Si el costo es desconocido, se permitirá realizar la salida física, dejando constancia de que su valoración está pendiente.

Esto evita bloquear operaciones necesarias por ausencia de información económica, pero también impide presentar costos incompletos como definitivos.
### INV-71 — Transferencias sin modificación del costo
Una transferencia no deberá modificar el valor económico total del inventario propio.

Por ejemplo, trasladar una máquina cuyo costo es de $1.800.000 desde Taller hacia un distribuidor en consignación no genera un nuevo costo de adquisición ni una venta.
OrigenTaller

−$1.800.000


DestinoConsignación

+$1.800.000



Variación del valor total$0


Los posibles costos de transporte, almacenamiento o servicios externos se gestionarán posteriormente desde sus respectivos módulos.

No los incorporaremos automáticamente al costo del producto durante una transferencia.
### INV-72 — Correcciones de valoración auditadas
Si el propietario identifica un error en un costo previamente registrado, podrá realizar una corrección autorizada.

La operación conservará el costo anterior, el nuevo costo, el motivo, el usuario responsable, la fecha y el impacto económico sobre las existencias actuales.

Por ejemplo:
| Concepto | Valor |
| --- | --- |
| Existencias actuales | 18 unidades |
| Costo unitario anterior | $25.000 |
| Costo unitario corregido | $27.000 |
| Valor anterior | $450.000 |
| Valor corregido | $486.000 |
| Diferencia de valoración | +$36.000 |
No se generarán movimientos físicos de inventario.

Tampoco se modificarán automáticamente los costos históricos de salidas ya confirmadas. El tratamiento de correcciones que afecten períodos comerciales anteriores se definirá en la fase financiera.
### INV-73 — Precisión de cantidades y costos
Los cálculos de costos deberán realizarse con tipos numéricos de precisión decimal, evitando errores acumulativos derivados de la aritmética de punto flotante.

El aplicativo podrá mostrar valores redondeados para facilitar su lectura, pero conservará suficiente precisión interna para los cálculos.

Por ejemplo:
| Concepto | Valor |
| --- | --- |
| Costo promedio calculado | $533,333333… |
| Costo mostrado | $533,33 |
| Cantidad | 150 |
| Valor acumulado | $80.000 |
Durante el diseño técnico definiremos la precisión y las reglas de redondeo correspondientes.
### INV-74 — Protección de la información de costos
La consulta de existencias físicas no implicará automáticamente acceso a la información económica del inventario.

Retomando tu observación sobre roles y permisos, diferenciaremos:
| Permiso preliminar | Responsabilidad |
| --- | --- |
| inventory.read | Consultar cantidades, ubicaciones y movimientos |
| inventory.read-costs | Consultar costos y valoraciones |
| inventory.manage-costs | Registrar y corregir costos |
Un empleado encargado del conteo físico podrá registrar cantidades sin conocer necesariamente el costo de adquisición o fabricación de los productos.

Las restricciones se aplicarán tanto en las interfaces como en las respuestas del servidor, incluyendo exportaciones.

El catálogo definitivo de permisos se consolidará en el bloque F.
### INV-75 — Indicadores de valoración incompleta
Las consultas económicas deberán informar claramente cuando existan productos pendientes de valoración.

No presentaremos el valor conocido como si correspondiera a la totalidad del inventario.

Tampoco utilizaremos el porcentaje de referencias valoradas como una estimación del porcentaje del valor económico conocido.

Son indicadores diferentes.
### INV-76 — Separación respecto a la contabilidad
La valoración desarrollada durante esta fase tendrá un propósito de gestión operativa.

No generará automáticamente asientos contables, depreciaciones, impuestos, cierres financieros ni estados financieros oficiales.

La integración de los costos de compras, fabricación y ventas se desarrollará progresivamente.
## E.4. Propuesta de consulta de valoración del inventario
Me gustaría que el propietario pueda identificar fácilmente qué productos requieren completar su información económica.

Esto puede convertirse en una actividad paralela al levantamiento del inventario físico.
Valoración del inventario
Prototipo
Valor conocido del inventario · COP$ 1.330.000
Valoración incompleta: 2 referencias pendientes

Valor documentado$ 780.000

Valor estimado$ 550.000


Avance de valoración por referencia
2

2

2


Documentado
Estimado
Pendiente


Todos los estadosProducto	Existencia	Costo unitario	Valor
"Tornillo inoxidable
PRD-00001Documentado"	120Unidad	$ 500	$ 60.000
"Tapa circular
PRD-00002Estimado"	18Unidad	$ 25.000	$ 450.000
"Bomba de agua
PRD-00003Documentado"	4Unidad	$ 180.000	$ 720.000
"Máquina de extracción
PRD-00004Pendiente"	2Unidad	—	—
"Resistencia eléctrica
PRD-00005Pendiente"	6Unidad	—	—
"Manguera
PRD-00006Estimado"	12,5Metro	$ 8.000	$ 100.000

Datos ilustrativos. Los indicadores superiores corresponden a todo el inventario del ejemplo; los filtros afectan únicamente la tabla.
Considero que esta consulta puede ser de gran utilidad para el propietario, porque le permite organizar su trabajo de valoración sin perder de vista las existencias que ya ha registrado.
## E.5. Relación con los módulos futuros
El mecanismo de valoración deberá evolucionar de manera natural a medida que incorporemos nuevas funcionalidades.
Fase 04Inventarios
Costos iniciales, estimaciones y correcciones de valoración.

Fase 06Compras y abastecimiento
Costos de adquisición y actualización del promedio ponderado.

Fase 07Producción y fabricación
Costos de materiales, componentes, servicios y máquinas fabricadas.

Fase 08Ventas y logística
Identificación del costo de los productos despachados.

Fase 09Gestión financiera
Rentabilidad bruta, comisiones y análisis económico.


En particular, cuando lleguemos a fabricación, podremos aprovechar las composiciones de productos (BOM) que desarrollamos durante la fase 03.

Sin embargo, debemos conservar la diferencia entre el costo teórico de una composición y el costo real de fabricación de una máquina.

No calcularemos ahora automáticamente el costo de los productos terminados a partir de sus composiciones.
## E.6. Centro de ayuda
Siguiendo la política de documentación que hemos acordado, incorporaremos los siguientes contenidos.
| Artículo | Propósito |
| --- | --- |
| Inventario físico y valoración económica | Comprender ambas dimensiones |
| Diferencia entre costo y precio de venta | Evitar errores de valoración |
| Registro de costos iniciales | Completar la información económica |
| Costos pendientes y estimados | Interpretar valoraciones incompletas |
| Costo promedio ponderado | Explicar el método mediante ejemplos |
| Costo individual de máquinas | Comprender la valoración serializada |
| Valoración de ajustes | Explicar el efecto económico de entradas y salidas |
| Costos durante transferencias | Comprender la conservación del valor |
| Correcciones de valoración | Explicar el procedimiento y su trazabilidad |
| Permisos de información económica | Orientar la configuración de roles |
Me parece especialmente importante que la ayuda explique mediante ejemplos numéricos cómo funciona el costo promedio ponderado.

No solamente debemos enseñar al usuario dónde registrar un costo, sino también cómo interpreta y utiliza ese costo el aplicativo.
## E.7. Delimitación del alcance
Para mantener nuestra metodología de desarrollo incremental, propongo los siguientes límites.
| Funcionalidad | Alcance |
| --- | --- |
| Costos iniciales opcionales | Incluido |
| Costos estimados y documentados | Incluido |
| Costo promedio ponderado | Incluido |
| Costo individual de unidades serializadas | Incluido |
| Valoración posterior | Incluido |
| Correcciones auditadas | Incluido |
| Consulta de valoración | Incluido |
| Permisos de acceso a costos | Incluido |
| Costos automáticos desde compras | Fase 06 |
| Costos automáticos desde fabricación | Fase 07 |
| Costo de ventas | Fase 08 |
| Rentabilidad bruta | Fase 09 |
| Revalorización automática de períodos históricos | Aplazado |
| Contabilidad general | Fuera del alcance actual |
| Múltiples métodos de valoración | Aplazado |

# Bloque F — Consultas, permisos e interfaz

## F.1. Organización del menú principal
Durante la fase 03 construimos los módulos de Catálogos y Productos. Ahora incorporaremos Inventarios como un módulo independiente, manteniendo la estructura visual y de navegación existente.
Gestor Green Time

 Inicio

 Centro de ayuda

 Catálogos

 Productos

Inventarios


Existencias

Inventario inicial

Ajustes

Transferencias

Kardex

Números de serie

Valoración

 Usuarios

 Roles


Inventarios / ExistenciasExistencias
Consulta y control de productos almacenados.Referencias con existencias
128

Bodegas con existencias
4

Referencias bajo mínimo
8



Propuesta conceptual de navegación. Datos ilustrativos.

No propongo crear siete módulos independientes. Son siete funcionalidades relacionadas que compartirán el mismo núcleo de inventarios.

La opción Valoración solamente aparecerá para usuarios autorizados a consultar información económica.
## F.2. Decisiones funcionales aprobadas
### INV-77 — Organización del módulo de inventarios
El módulo estará compuesto por las siguientes funcionalidades:
| Funcionalidad | Propósito |
| --- | --- |
| Existencias | Consultar cantidades y ubicaciones actuales |
| Inventario inicial | Registrar las existencias de partida |
| Ajustes | Corregir diferencias de inventario |
| Transferencias | Trasladar productos entre ubicaciones |
| Kardex | Consultar movimientos históricos |
| Números de serie | Consultar unidades individuales |
| Valoración | Consultar y gestionar costos |
La página principal del módulo será la consulta de existencias.

No desarrollaremos inicialmente un dashboard independiente de inventarios.
### INV-78 — Consulta consolidada por producto
El usuario podrá consultar las existencias totales de cada referencia, diferenciando las cantidades internas y externas.

La consulta incluirá:
- Código y nombre del producto.
- Categoría y unidad base.
- Existencias internas.
- Existencias en custodia externa.
- Existencias totales.
- Existencia mínima configurada.
- Acceso al detalle por ubicación.
Se reutilizará la imagen principal del producto cuando esté disponible, manteniendo una presentación coherente con el catálogo existente.
### INV-79 — Consulta por bodega y ubicación
Mantendremos la propuesta aprobada durante el bloque B.

El usuario podrá seleccionar una bodega, consultar todas sus ubicaciones o una ubicación específica y buscar los productos almacenados allí.

La consulta no sumará cantidades correspondientes a diferentes unidades de medida o referencias como si constituyeran un único indicador físico.
### INV-80 — Identificación del estado de las existencias
El aplicativo distinguirá las siguientes situaciones:
| Situación | Interpretación |
| --- | --- |
| Pendiente de conteo | No existe registro de inicialización ni movimiento para la combinación consultada |
| Sin existencias | Existe un registro de inventario, pero su saldo actual es cero |
| Con existencias | El saldo actual es superior a cero |
| Bajo mínimo | El saldo evaluado es inferior al mínimo configurado |
La condición Bajo mínimo será un indicador adicional, no un estado excluyente.

Por ejemplo, un producto puede estar simultáneamente sin existencias y bajo mínimo.

Tampoco afirmaremos que un producto ha sido contabilizado en todas las bodegas simplemente porque tiene existencias registradas en una de ellas.
### INV-81 — Indicador de existencias mínimas
Aprovecharemos el atributo minimumStock incorporado durante la fase 03.

Propongo evaluar el mínimo utilizando las existencias internas consolidadas de cada producto, sin incluir las cantidades bajo custodia externa.

Consideremos el siguiente ejemplo:
Control de existencias mínimas
Máquina de extracción · Ejemplo interactivoExistencias internas3

Existencias externas5

Existencia mínima6

Inventario total8

Inventario interno3

Déficit frente al mínimo3


Existencias internas bajo mínimo

El inventario externo forma parte del patrimonio de Green Time, pero no se considera para este indicador operativo.
Esta decisión tiene especial importancia cuando Green Time tenga varias máquinas entregadas en consignación.

Podría tener ocho máquinas propias, pero solamente tres en sus instalaciones.

El indicador no bloqueará operaciones ni generará automáticamente órdenes de compra o fabricación. Tampoco se interpretará como disponibilidad comprometible para ventas, porque todavía no tendremos control de reservas.

Los productos sin mínimo configurado no generarán alertas de este tipo.
### INV-82 — Búsquedas, filtros y paginación
Conservaremos los criterios de usabilidad aprobados para los módulos anteriores.
| Elemento | Comportamiento |
| --- | --- |
| Búsqueda | Código actual, códigos históricos y nombre |
| Actualización de búsqueda | Automática con debounce |
| Filtros | Aplicación inmediata |
| Paginación | 20 registros por página |
| Limpiar filtros | Disponible |
| Ordenamiento | Estable y coherente con la consulta |
| Procesamiento | Búsquedas y paginación desde el servidor |
Los filtros específicos dependerán de cada consulta: categoría, bodega, ubicación, estado de existencias, serialización y valoración, entre otros.

No incorporaremos un constructor dinámico de consultas.
### INV-83 — Integración con la ficha del producto
Me gustaría aprovechar la ficha de producto que desarrollamos durante la fase 03.

Actualmente tenemos cinco pestañas:
Máquina de extracción de 20 litros
PRD-00125

General

Especificaciones

Comercial

Archivos

Composición

Inventario


Internas7

Externas3

Total10


| Bodega | Ubicación | Existencias |
| --- | --- | --- |
| Taller | General | 5 |
| Oficina | Exhibición | 2 |
| Consignación | Distribuidor Medellín | 3 |
Consultar Kardex

Consultar números de serie

Propuesta de la nueva pestaña Inventario dentro de la ficha del producto.
Incorporaremos una sexta pestaña denominada Inventario.

Esta pestaña será de consulta. Las operaciones que modifican existencias continuarán realizándose mediante los documentos del módulo de inventarios.

Solamente estará disponible para productos que controlan inventario y usuarios que tengan los permisos correspondientes.
### INV-84 — Consulta del Kardex
El Kardex permitirá conocer los movimientos históricos de una referencia.

Cada registro deberá mostrar:
| Campo | Información |
| --- | --- |
| Fecha y hora | Momento de confirmación |
| Documento | Código de la operación |
| Tipo | Inicial, ajuste o transferencia |
| Bodega y ubicación | Lugar afectado |
| Entrada | Cantidad incorporada |
| Salida | Cantidad retirada |
| Saldo | Existencia resultante en la ubicación |
| Responsable | Usuario que confirmó |
| Motivo | Justificación, cuando corresponda |
Los costos solamente estarán disponibles para usuarios autorizados.

El Kardex permitirá filtrar por producto, fechas, bodega, ubicación y tipo de movimiento.
### INV-85 — Interpretación de las transferencias en el Kardex
Una transferencia genera dos movimientos, pero no representa una entrada o salida neta del inventario propio.

Por ejemplo:
| Documento | Ubicación | Entrada | Salida |
| --- | --- | --- | --- |
| TRA-00001 | Taller | — | 30 |
| TRA-00001 | Oficina | 30 | — |
| Efecto consolidado |  |  | 0 |
Cuando se consulte el Kardex de una ubicación, aparecerá el movimiento correspondiente a esa ubicación.

Cuando se consulte el historial consolidado, ambos movimientos estarán relacionados mediante el documento de transferencia.

La interfaz deberá evitar que el usuario interprete esas operaciones como nuevas adquisiciones o consumos.
### INV-86 — Consulta de documentos de inventario
Cada tipo de operación tendrá un listado de documentos.

El usuario podrá consultar sus estados, fechas, responsables y ubicaciones, y acceder al detalle.
| Código | Fecha | Ubicación | Referencias | Estado |
| --- | --- | --- | --- | --- |
| INI-00001 | 04/01/2027 | Taller | 25 | Confirmado |
| INI-00002 | 05/01/2027 | Oficina | 12 | Confirmado |
| INI-00003 | 06/01/2027 | Taller | 18 | Borrador |
Desde el listado podrá continuar trabajando sobre documentos en borrador, siempre que tenga los permisos necesarios.
### INV-87 — Numeración de documentos
Propongo manejar consecutivos independientes para los tres grupos documentales.
| Documento | Prefijo | Ejemplo |
| --- | --- | --- |
| Inventario inicial | INI | INI-00001 |
| Ajustes de entrada y salida | AJU | AJU-00001 |
| Transferencias | TRA | TRA-00001 |
Los códigos se asignarán al guardar por primera vez el documento.

Serán únicos, permanentes y no reutilizables. Se admitirán consecutivos superiores a cinco dígitos.

No exigiremos una numeración sin saltos, dado que se trata de documentos internos de control operativo y no de facturación electrónica.
### INV-88 — Consulta de números de serie
Existirá una consulta general de unidades serializadas.

Permitirá buscar por número de serie actual o histórico, código de producto y nombre.

La consulta incluirá el estado, ubicación actual y acceso al historial individual.

También permitirá consultar unidades que ya no forman parte del inventario.

No se creará un catálogo independiente de máquinas que duplique las referencias de productos.
### INV-89 — Consulta económica del inventario
Implementaremos la consulta de valoración propuesta en el bloque E.

El usuario autorizado podrá consultar costos unitarios, costos individuales, valoraciones conocidas, estimaciones y referencias pendientes.

Cuando se aplique un filtro por bodega o ubicación, los valores corresponderán al alcance seleccionado.

La consulta indicará expresamente cuando la valoración sea incompleta.
### INV-90 — Exportación de información
Incorporaremos exportaciones CSV, aprovechando los criterios establecidos durante la fase 03.
| Consulta | Exportación |
| --- | --- |
| Existencias por producto | Sí |
| Existencias por bodega | Sí |
| Kardex | Sí |
| Números de serie | Sí |
| Valoración | Sí |
Las exportaciones respetarán los filtros activos y comprenderán todos los registros que coincidan con ellos, no solamente la página visible.

También respetarán los permisos del usuario y las medidas existentes de protección frente a fórmulas maliciosas en hojas de cálculo.

No implementaremos ahora reportes PDF personalizados ni formatos especializados de Excel.
### INV-91 — Prioridad de la captura consolidada
Los formularios de inventario inicial, ajustes y transferencias permitirán registrar múltiples productos en una misma operación.

Conservaremos los prototipos aprobados durante los bloques anteriores como referencia funcional.

La interfaz deberá facilitar el uso del teclado, la búsqueda rápida de referencias y la edición de cantidades.

No obligaremos al usuario a abrir un formulario independiente por cada producto.
### INV-92 — Confirmación explícita de operaciones
Antes de confirmar un documento, el aplicativo presentará un resumen de la operación.

El usuario podrá verificar las ubicaciones, las referencias y las cantidades que serán afectadas.

Guardar un borrador no requerirá esta confirmación adicional.

La finalidad es reducir errores en operaciones que modifican las existencias, sin introducir pasos innecesarios durante la captura de información.
## F.3. Prototipo integrado de consulta de existencias
He preparado una simulación que reúne varias de las decisiones que hemos aprobado.
Existencias
Prototipo
Con existencias5

Bajo mínimo3

Pendientes de conteo1



Todas las categorías
Todas las existencias

7 referencias encontradasLimpiar filtros
Producto	Interno	Externo	Total	
"Tornillo inoxidable
PRD-00001 · und"	120	0	120	
"Tapa circular
PRD-00002 · undBajo mínimo: 20"	18	6	24	
"Bomba de agua
PRD-00003 · und"	4	2	6	
"Máquina de extracción
PRD-00004 · undBajo mínimo: 6"	3	5	8	
"Resistencia eléctrica
PRD-00005 · undBajo mínimo: 4"	0	0	0	
"Manguera
PRD-00006 · m"	12,5	0	12,5	
"Válvula de acero
PRD-00007 · undPendiente de conteo"	—	—	—	
Datos ilustrativos. Puedes utilizar los filtros y desplegar el detalle de cada producto. Los indicadores superiores corresponden al conjunto completo del ejemplo.
Esta consulta sería la pantalla de entrada al módulo. He procurado mantenerla compacta, evitando que el usuario tenga que desplazarse demasiado para encontrar la información relevante.
## F.4. Roles y permisos definitivos
Retomando tu observación del bloque C, debemos dejar completamente definida la ampliación del catálogo de permisos.
### INV-93 — Catálogo de permisos de inventarios
Propongo incorporar diez permisos nuevos.
| Permiso | Descripción |
| --- | --- |
| inventory.read | Consultar existencias, documentos, Kardex y unidades serializadas |
| inventory.manage-initial | Crear, editar y descartar borradores de inventario inicial |
| inventory.confirm-initial | Confirmar documentos de inventario inicial |
| inventory.manage-adjustments | Crear, editar y descartar borradores de ajustes |
| inventory.confirm-adjustments | Confirmar ajustes de inventario |
| inventory.manage-transfers | Crear, editar y descartar borradores de transferencias |
| inventory.confirm-transfers | Confirmar transferencias |
| inventory.correct-serials | Corregir números de serie registrados |
| inventory.read-costs | Consultar costos y valoración económica |
| inventory.manage-costs | Registrar, completar y corregir valoraciones |
Conservaríamos la nomenclatura inglesa utilizada en el código y las descripciones en español dentro del aplicativo.
Evolución del catálogo de permisos
Fase 02 — Administración

+13


Fase 03 — Catálogos y productos

+13


Fase 04 — Inventarios

+10


Total previsto de permisos
36


### INV-94 — Combinación de permisos
La consulta del módulo requerirá inventory.read.

Las operaciones adicionales requerirán los permisos específicos correspondientes.
| Operación | Permisos requeridos |
| --- | --- |
| Consultar existencias | read |
| Preparar inventario inicial | read + manage-initial |
| Confirmar inventario inicial | read + confirm-initial |
| Preparar ajustes | read + manage-adjustments |
| Confirmar ajustes | read + confirm-adjustments |
| Preparar transferencias | read + manage-transfers |
| Confirmar transferencias | read + confirm-transfers |
| Corregir seriales | read + correct-serials |
| Consultar costos | read + read-costs |
| Gestionar costos | read + read-costs + manage-costs |
Los nombres de esta tabla omiten el prefijo inventory. para facilitar su lectura.

Un usuario autorizado para confirmar documentos no necesitará necesariamente permiso para editarlos.

Esto permite que una persona prepare los documentos y otra los confirme, aunque Green Time también podrá asignar ambas responsabilidades a una misma persona.
### INV-95 — Sincronización de los nuevos permisos
Aplicaremos los criterios transversales SEG-T01 a SEG-T05 que ya aprobamos.

El rol protegido SYSTEM_ADMIN recibirá los diez permisos nuevos mediante el mecanismo de sincronización existente.

Los demás roles conservarán sus permisos actuales.

No se asignarán automáticamente nuevos privilegios a usuarios ordinarios ni se crearán roles adicionales en producción.
### INV-96 — Protección de la información económica
Un usuario sin permiso inventory.read-costs no podrá obtener costos mediante:
- Consultas de existencias.
- Documentos de inventario.
- Kardex.
- Fichas de producto.
- Historiales de unidades serializadas.
- Exportaciones CSV.
- Respuestas de la API.
Un usuario autorizado para confirmar un movimiento físico podrá hacerlo sin tener acceso a los cálculos económicos internos que ese movimiento genere.

Asimismo, registrar o modificar costos requerirá el permiso específico de gestión de costos, incluso cuando el usuario pueda editar documentos de inventario.
### INV-97 — Permisos sin restricciones individuales por bodega
En esta primera versión los permisos de inventarios tendrán alcance general sobre las bodegas de Green Time.

No implementaremos todavía permisos específicos como:
- Puede operar en Taller, pero no en Oficina.
- Puede consultar consignaciones, pero no materiales en terceros.
- Puede transferir desde una bodega, pero no desde otra.
Esta funcionalidad podría ser útil en una empresa con múltiples sedes y responsabilidades diferenciadas, pero considero que todavía no se justifica para Green Time.
### INV-98 — Actualización inmediata de permisos efectivos
Conservaremos el comportamiento que validamos durante la fase 02.

Cuando un administrador modifique los permisos de un rol, el aplicativo deberá aplicar los nuevos permisos efectivos sin exigir al usuario cerrar sesión y volver a autenticarse.

Las operaciones sensibles deberán verificar nuevamente la autorización en el servidor antes de ejecutarse.
## F.6. Integración del Centro de ayuda
### INV-99 — Documentación funcional como fuente de conocimiento
Formalizaremos la política que hemos venido desarrollando:

Cada nueva funcionalidad relevante deberá contar con documentación funcional y su correspondiente contenido de ayuda antes del cierre de la fase.

La documentación no estará orientada exclusivamente a nosotros y a Codex.

También deberá proporcionar el conocimiento necesario para que los usuarios comprendan cómo utilizar el aplicativo y cómo organizar sus procedimientos operativos.
### INV-100 — Organización de la ayuda de Inventarios
Propongo incorporar cinco grupos temáticos dentro del Centro de ayuda.
Centro de ayuda — Inventarios

26 temas propuestos en 5 gruposFundamentos de inventarios5Qué es el inventario y cómo se controla

Bodegas físicas y virtuales

Organización de ubicaciones

Material en terceros

Inventario en consignación

Inventario inicial5Operaciones de inventario5Consultas y valoración8Administración de inventarios3Índice conceptual. Durante la redacción podremos agrupar temas relacionados para evitar contenido repetitivo.
No necesariamente tendremos que escribir 26 artículos independientes. Algunos temas podrán consolidarse en un mismo artículo.

Lo importante es que ninguno de los conceptos funcionales relevantes quede sin explicación.
### INV-101 — Ayuda contextual
Reutilizaremos el componente de ayuda contextual implementado durante la fase 03.

Por ejemplo, desde el formulario de transferencia el usuario podrá consultar cómo funcionan las transferencias sin abandonar el documento que está diligenciando.

Los campos que requieran explicaciones especiales tendrán ayudas breves y, cuando corresponda, acceso a información más detallada.

Esto será particularmente útil en:
| Campo o concepto | Explicación requerida |
| --- | --- |
| Bodega virtual | Propiedad y custodia externa |
| Cantidad cero | Diferencia frente a un conteo pendiente |
| Costo inicial | Diferencia entre costo desconocido y cero |
| Número de serie | Identificación individual |
| Confirmar documento | Efecto permanente sobre existencias |
| Existencia mínima | Interpretación del indicador |
| Ajuste | Diferencia frente a una compra o venta |
### INV-102 — Mensajes orientados a la solución
Los mensajes de validación deberán explicar el problema y, cuando sea posible, indicar cómo resolverlo.
| Mensaje insuficiente | Mensaje propuesto |
| --- | --- |
| Error de inventario | No hay suficientes existencias en la ubicación de origen. Disponible: 18. Solicitado: 20. |
| Producto duplicado | Este producto ya fue inicializado en la ubicación seleccionada. Utiliza un ajuste para corregir sus existencias. |
| Error de serial | El número de serie indicado ya identifica otra unidad de este producto. |
| Operación inválida | La ubicación tiene existencias. Trasládalas antes de desactivarla. |
Esta política contribuirá a reducir la dependencia del soporte técnico durante el uso cotidiano del aplicativo.
### INV-103 — Coherencia visual y adaptación a dispositivos
Mantendremos el sistema visual existente de Green Time.

Reutilizaremos los componentes de formularios, botones, alertas, tablas, selectores y diálogos que ya tenemos.

El módulo deberá poder utilizarse desde computadores y dispositivos móviles.

Aunque la captura consolidada será más cómoda desde un computador, el propietario podrá consultar existencias desde su celular.

No desarrollaremos una aplicación móvil independiente durante esta fase.
## F.7. Criterios de aceptación funcional
### INV-104 — Validación orientada a la operación real
El módulo se considerará funcionalmente completo cuando podamos realizar los siguientes procesos de principio a fin.
| ID | Criterio de aceptación |
| --- | --- |
| CA-INV-01 | Registrar existencias iniciales progresivamente en diferentes ubicaciones. |
| CA-INV-02 | Diferenciar productos pendientes de conteo de productos contabilizados con saldo cero. |
| CA-INV-03 | Evitar inicializaciones duplicadas y confirmaciones repetidas. |
| CA-INV-04 | Consultar existencias consolidadas y por ubicación. |
| CA-INV-05 | Registrar ajustes de entrada y salida justificados. |
| CA-INV-06 | Transferir productos sin alterar el inventario total propio. |
| CA-INV-07 | Impedir existencias negativas y operaciones parciales. |
| CA-INV-08 | Registrar, trasladar y retirar unidades serializadas. |
| CA-INV-09 | Consultar el historial de productos y unidades individuales. |
| CA-INV-10 | Registrar cantidades con costos pendientes. |
| CA-INV-11 | Completar y corregir valoraciones sin modificar cantidades. |
| CA-INV-12 | Aplicar correctamente los permisos de roles. |
| CA-INV-13 | Proteger la configuración de productos, bodegas y ubicaciones con historial. |
| CA-INV-14 | Consultar las ayudas correspondientes a las operaciones disponibles. |
| CA-INV-15 | Exportar información respetando filtros y permisos. |
Estos criterios orientarán las pruebas de Codex y nuestra validación funcional.

No constituyen una exigencia de ejecutar toda la batería histórica de pruebas después de cada cambio. Mantendremos nuestra metodología de validaciones proporcionales al riesgo.
## F.8. Resumen del alcance de la fase 04
Incluido
Inventario inicial progresivo

Existencias por ubicación

Bodegas físicas y virtuales

Ajustes y transferencias

Kardex

Números de serie

Valoración económica

Roles y permisos

Exportaciones CSV

Centro de ayuda


Aplazado
Gestión de terceros

Compras automáticas

Órdenes de fabricación

Ventas y despachos

Reservas de inventario

Mercancía en tránsito

Lectura de códigos QR

Gestión de lotes

Contabilidad general

Planeación de abastecimiento




Considero que hemos logrado delimitar un módulo de inventarios bastante completo desde el punto de vista operativo, sin anticipar funcionalidades propias de las siguientes fases.

## Orientación de captura inicial

Documento consolidado por ubicación, selección rápida de referencias, cantidades en unidad base, identificación individual cuando aplique y costo opcional. Guardar borrador y confirmar son acciones separadas.
