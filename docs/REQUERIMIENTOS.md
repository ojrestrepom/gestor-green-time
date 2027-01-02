# Requerimientos de Gestor Green Time

Documento inicial en revisión · [Hoja de ruta](ROADMAP.md) · [Arquitectura](ARQUITECTURA.md)

## Objetivo general aprobado

Desarrollar un aplicativo web integral para la gestión operativa de Green Time que permita organizar, formalizar y centralizar la información relacionada con el abastecimiento, los inventarios, la fabricación, las ventas, los despachos y los costos, reduciendo la dependencia del conocimiento individual del propietario y facilitando el seguimiento de las operaciones y la toma de decisiones en el contexto de crecimiento de la empresa.

## Objetivos específicos

- Centralizar la información y el conocimiento operativo.
- Controlar existencias por producto y ubicación.
- Facilitar la planificación y el seguimiento de la fabricación.
- Rastrear materiales, componentes y productos a través de los procesos.
- Registrar y controlar compras, ventas, anticipos y despachos.
- Conocer los costos y la rentabilidad.
- Ofrecer información útil para decidir prioridades y acciones.
- Acompañar el crecimiento sin añadir complejidad administrativa innecesaria.

## Contexto operativo

### Operación actual

Green Time es una pequeña empresa en crecimiento. El aumento de la producción y las ventas dificulta el seguimiento por parte del propietario, quien concentra gran parte del conocimiento operativo. Los procesos aún se están formalizando y la nomenclatura comercial sigue evolucionando.

- La empresa fabrica equipos de extracción de aceites esenciales de diferentes capacidades y configuraciones. Las piezas y componentes propios pueden incorporarse a un ensamble o venderse por separado. Los componentes y accesorios adquiridos también pueden destinarse a fabricación o venta directa.
- Combina fabricación para inventario y bajo pedido. Un compromiso comercial urgente puede cambiar las prioridades e interrumpir una orden en curso.
- Hay espacios diferenciados para transformación, almacenamiento, ensamble y pruebas. Proveedores externos realizan tareas como el corte de láminas de acero. Un mismo corte puede generar distintas piezas. Actualmente no se reutilizan los desperdicios.
- Algunas ventas requieren anticipos negociados. Hoy no existe una asignación formal de costos indirectos a los productos.

### Necesidades identificadas

El sistema debe ayudar a formalizar y mejorar los procesos a medida que se registran. Se necesita conocer la ubicación de los materiales, registrar los costos de las transformaciones externas y seguir los compromisos comerciales aunque cambien las prioridades de fabricación.

### Proyecciones y mejoras

Se proyecta una bodega para productos terminados listos para venta. Se contempla representar ubicaciones externas para materiales en poder de terceros e identificar determinados equipos por número de serie. Medir tiempos y mano de obra permitiría estudiar la productividad más adelante.

## Principios funcionales

- Diseñar para una empresa pequeña. Priorizar facilidad de uso, integridad y trazabilidad. Evitar trámites y registros duplicados mediante operaciones automáticas derivadas de eventos empresariales confirmados.
- Usar catálogos administrables para conceptos que Green Time deba mantener. Los estados internos que gobiernan el comportamiento del sistema se controlan mediante código.
- Representar materias primas, piezas, componentes, consumibles y productos terminados mediante una entidad conceptual central de productos. Una referencia puede participar en varios procesos.
- Mantener la identidad interna aunque cambie el código comercial. Las reglas deben consultar propiedades explícitas, sin interpretar segmentos del código.
- Distinguir un dato desconocido de un cero conocido.
- Trabajar directamente con el propietario siguiendo el ciclo **Comprender → Proponer → Validar → Implementar → Evaluar**. Resolver las reglas necesarias para cada incremento sin esperar la definición completa de todos los módulos.

## Cómo leer el catálogo

Los identificadores son estables. Al ampliar el catálogo, conservar los existentes sin renumerarlos ni reutilizarlos. El estado expresa el grado de definición funcional. El avance se registra por fase en la hoja de ruta.

- **Confirmado** indica una necesidad explícita del alcance o un principio aprobado. No implica aprobación de los detalles de diseño.
- **Propuesto** identifica una opción de mejora para revisión.
- **Pendiente de validación** identifica una definición que requiere una decisión concreta de Green Time.

La clasificación inicial está sujeta a revisión. Ningún estado autoriza por sí mismo la implementación.

## Requerimientos funcionales

### RF-ADM — Administración

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-ADM-001 | Gestionar cuentas y permitir su creación exclusivamente mediante operaciones autorizadas del servidor, sin registro público. | Confirmado |
| RF-ADM-002 | Autenticar a los usuarios mediante correo electrónico y contraseña. | Confirmado |
| RF-ADM-003 | Autorizar en el servidor según los permisos reconocidos por el código que aporte el conjunto de roles activos asignados al usuario. | Confirmado |
| RF-ADM-004 | Definir los roles y permisos de cada función operativa. | Pendiente de validación |
| RF-ADM-005 | Activar e inactivar cuentas. | Confirmado |
| RF-ADM-006 | Identificar al responsable de cada operación. | Confirmado |

### RF-CAT — Catálogos

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-CAT-001 | Administrar unidades de medida. | Confirmado |
| RF-CAT-002 | Mantener categorías de productos. | Confirmado |
| RF-CAT-003 | Administrar bodegas y sus ubicaciones. | Confirmado |
| RF-CAT-004 | Mantener categorías de proveedores. | Confirmado |
| RF-CAT-005 | Gestionar las monedas utilizadas en la operación. | Confirmado |
| RF-CAT-006 | Administrar categorías de gastos. | Confirmado |
| RF-CAT-007 | Incorporar otros catálogos cuando se confirme una necesidad operativa. | Propuesto |

### RF-PRD — Productos

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-PRD-001 | Registrar y actualizar referencias de producto. | Confirmado |
| RF-PRD-002 | Mantener códigos comerciales únicos y permitir cambios controlados sin perder la identidad interna. | Confirmado |
| RF-PRD-003 | Clasificar referencias y asociar sus unidades de medida. | Confirmado |
| RF-PRD-004 | Describir características y especificaciones de cada referencia. | Confirmado |
| RF-PRD-005 | Configurar de forma independiente si una referencia se compra, se fabrica, se vende, controla inventario o requiere serialización. | Confirmado |
| RF-PRD-006 | Configurar existencias mínimas cuando corresponda. | Confirmado |
| RF-PRD-007 | Mantener precios de venta de referencia. | Confirmado |
| RF-PRD-008 | Asociar imágenes y documentos al producto. | Confirmado |
| RF-PRD-009 | Mantener la composición de cada producto que la requiera. | Confirmado |
| RF-PRD-010 | Versionar por producto y publicar composiciones multinivel conservando las versiones anteriores. | Confirmado |
| RF-PRD-011 | Buscar referencias por código actual, anterior o nombre, filtrar y exportar a CSV. | Confirmado |
| RF-PRD-012 | Crear referencias progresivamente y guardar cada sección de la ficha por separado. | Confirmado |

En fase 03, RF-CAT-001 a 006 se concretan en CAT-01 a 18 y RF-PRD-001 a 010 en PRD, CAP, INF y BOM de las [reglas de negocio](REGLAS_NEGOCIO.md#fase-03). [UX-01 a 18](DISENO_VISUAL.md#fase-03) cubren la interacción, incluidos RF-PRD-011 y 012, la autorización, la inicialización y la primera entrega operativa.

### RF-ABA — Abastecimiento

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-ABA-001 | Gestionar proveedores y sus contactos. | Confirmado |
| RF-ABA-002 | Relacionar cada proveedor con los productos que ofrece. | Confirmado |
| RF-ABA-003 | Consultar precios de referencia y su historial por proveedor y producto. | Confirmado |
| RF-ABA-004 | Registrar tiempos de entrega. | Confirmado |
| RF-ABA-005 | Registrar compras nacionales e internacionales. | Confirmado |
| RF-ABA-006 | Detallar los productos adquiridos en cada compra. | Confirmado |
| RF-ABA-007 | Registrar recepciones parciales o completas frente a la compra. | Confirmado |
| RF-ABA-008 | Asociar costos adicionales a la adquisición. | Confirmado |
| RF-ABA-009 | Vincular documentos de soporte a las compras. | Confirmado |
| RF-ABA-010 | Generar entradas de inventario por las cantidades sujetas a control al confirmar cada recepción. | Confirmado |

### RF-INV — Inventario

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-INV-001 | Consultar existencias por producto y ubicación sin editar saldos directamente. | Confirmado |
| RF-INV-002 | Registrar el inventario inicial mediante documentos progresivos por ubicación, con movimientos trazables para cantidades positivas y constancia independiente para cero. | Confirmado |
| RF-INV-003 | Registrar entradas y salidas con su origen operativo. | Confirmado |
| RF-INV-004 | Trasladar existencias entre ubicaciones de forma atómica. | Confirmado |
| RF-INV-005 | Justificar ajustes y corregir movimientos mediante registros compensatorios. | Confirmado |
| RF-INV-006 | Consultar el historial de movimientos de una referencia. | Confirmado |
| RF-INV-007 | Consultar cantidades físicas internas, externas y totales. La disponibilidad para compromisos queda diferida. | Confirmado |
| RF-INV-008 | Determinar cuándo reservar productos o materiales y cómo afecta la reserva a la disponibilidad. | Pendiente de validación |
| RF-INV-009 | Seguir materiales en poder de terceros. | Confirmado |
| RF-INV-010 | Indicar saldo interno consolidado inferior al mínimo configurado, sin bloquear operaciones. | Confirmado |
| RF-INV-011 | Valorar el inventario conservando la trazabilidad de los costos y distinguiendo los desconocidos. | Confirmado |
| RF-INV-012 | Gestionar borradores mixtos y confirmar una sola vez, con resumen, consecutivo permanente, atomicidad y saldos no negativos. | Confirmado |
| RF-INV-013 | Identificar unidades serializadas, conservar identidad, ubicación, alias e historia y auditar correcciones. | Confirmado |
| RF-INV-014 | Aplicar promedio móvil global por referencia ordinaria y costo específico por unidad serializada. Completar y corregir valoraciones con auditoría. | Confirmado |
| RF-INV-015 | Proteger configuraciones e historial y separar consulta física, gestión de borradores, confirmación, corrección de series y acceso económico. | Confirmado |
| RF-INV-016 | Integrar consultas, ficha, Kardex, series, valoración, CSV filtrados y ayuda contextual. | Confirmado |

La [norma funcional](../DISENO_FUNCIONAL_INVENTARIOS.md) y su [índice de reglas](REGLAS_NEGOCIO.md#inventarios) precisan RF-INV. RF-INV-008 queda fuera de 04. Las entradas y salidas originadas por otros módulos se incorporarán con sus procesos. Ver [decisiones comerciales](DECISIONES.md#terceros-y-operaciones-posteriores).

#### Aceptación de Inventarios

INV-104. Los criterios se conservan para la validación integral de 4.8. La [continuidad](CONTINUIDAD.md#punto-de-reanudación) registra la evidencia técnica y funcional acumulada.

| ID | Resultado exigido | Caso de verificación |
| --- | --- | --- |
| CA-INV-01 | Registrar existencias iniciales progresivamente en diferentes ubicaciones. | Dos jornadas y ubicaciones, documento mixto en unidad base. |
| CA-INV-02 | Diferenciar productos pendientes de conteo de productos contabilizados con saldo cero. | Comparar ausencia, cero sin movimiento y saldo agotado. |
| CA-INV-03 | Evitar inicializaciones duplicadas y confirmaciones repetidas. | Competir por la misma clave y reintentar tras perder la respuesta. |
| CA-INV-04 | Consultar existencias consolidadas y por ubicación. | Contrastar detalle, custodia externa y mínimo interno. |
| CA-INV-05 | Registrar ajustes de entrada y salida justificados. | Probar cantidad directa, conteo desactualizado y compensación vinculada. |
| CA-INV-06 | Transferir productos sin alterar el inventario total propio. | Conciliar las dos patas, series y valor propio antes y después. |
| CA-INV-07 | Impedir existencias negativas y operaciones parciales. | Competir por 10 con retiros de 7 y 6 y fallar la última línea de un documento mixto. |
| CA-INV-08 | Registrar, trasladar y retirar unidades serializadas. | Comprobar cardinalidad, ubicación única, reingreso y reserva de alias históricos. |
| CA-INV-09 | Consultar el historial de productos y unidades individuales. | Reconstruir saldos y seguir una unidad por su identificación anterior. |
| CA-INV-10 | Registrar cantidades con costos pendientes. | Mezclar costos conocidos y pendientes, contrastar cero justificado. |
| CA-INV-11 | Completar y corregir valoraciones sin modificar cantidades. | Verificar diferencia económica, conciliación tras salida y conservación del historial. |
| CA-INV-12 | Aplicar correctamente los permisos de roles. | Separar captura, confirmación y costos. Revocar en sesión y revisar respuestas directas. |
| CA-INV-13 | Proteger la configuración de productos, bodegas y ubicaciones con historial. | Intentar cambios con saldo, tras agotarlo y durante confirmación. |
| CA-INV-14 | Consultar las ayudas correspondientes a las operaciones disponibles. | Abrir ayuda contextual conservando el borrador y localizar los temas de A a F. |
| CA-INV-15 | Exportar información respetando filtros y permisos. | Comparar cinco CSV con consultas de varias páginas, fórmulas y roles sin costos. |

#### Resultado del cierre técnico de Inventarios

La evidencia completa por entrega se conserva en [Continuidad](CONTINUIDAD.md#punto-de-reanudación). La tabla diferencia pruebas automatizadas y validaciones manuales comunicadas por Oscar. En Ajustes y Transferencias Oscar revisó la presentación y aceptó las pruebas automatizadas de transacciones y filtros sin repetirlas manualmente.

| CA-INV | Estado | Función y evidencia acumulada |
| --- | --- | --- |
| 01 | Cumple | Inventario inicial consolidado por ubicación y captura progresiva. Doce escenarios de 4.4 aprobados por Oscar, pruebas HTTP de borrador mixto y tres documentos confirmados cotejados en DEV. |
| 02 | Cumple | La inicialización en cero conserva historial sin movimiento y se distingue de la ausencia de conteo en Existencias. Pruebas HTTP de cero y pendiente y comprobación final manual de vista y CSV en 4.5. |
| 03 | Cumple | Exclusión por producto y ubicación y confirmación idempotente. Cobertura automatizada de carreras y repetición en 4.3, 4.4 y 4.6. |
| 04 | Cumple | Existencias globales, internas, externas y por ubicación y pestaña de ficha. Cotejo de solo lectura de seis referencias, pruebas de consulta y dos rondas funcionales de 4.5. |
| 05 | Cumple | Ajustes directos o por conteo, motivo, compensación y rechazo de conteo obsoleto. Pruebas HTTP de 4.6.A aceptadas por Oscar y revisión gráfica manual. |
| 06 | Cumple | Traslado inmediato con documentos TRA y movimientos vinculados. En TEST, el total de 12,5 y el importe de 100 COP se conservaron al transferir entre ubicaciones físicas y virtuales. Evidencia automatizada aceptada y revisión gráfica manual de 4.6.B. |
| 07 | Cumple | Bloqueos, saldo insuficiente y reversión física y económica de documentos. Pruebas automatizadas de concurrencia y reversión de 4.3 y de documentos mixtos de 4.6. |
| 08 | Cumple | Alta, traslado, retiro y reincorporación de unidades concretas. Evidencia automatizada de 4.3 a 4.6 y consultas manuales de series en 4.5. La corrección administrativa del número de serie queda diferida en interfaz. |
| 09 | Cumple | Kardex general, por producto y por unidad, con acceso al documento e historial de series. Pruebas de 4.5 y 4.6.B, y comprobación manual final del filtro individual de GT-INI-0001. |
| 10 | Cumple | Cantidades con costos pendientes en inicial y entradas por ajuste. Pruebas HTTP de 4.4 y 4.6 y validación manual de cantidades pendientes en Valoración y CSV durante 4.5. |
| 11 | Cumple técnicamente, pendiente de revisión final | Gestionar valoración permite completar entradas elegibles, corregir valores conocidos y conciliar según el historial. La prueba HTTP selectiva acreditó vista previa sin escritura, confirmación con versión, permisos, evento económico, costo específico, actualización de consultas y CSV y conservación de saldos, movimientos, series y costos históricos. |
| 12 | Cumple para funciones expuestas | Se verificó la separación de permisos de lectura, gestión, confirmación y acceso económico en pruebas HTTP de 4.4 a 4.6 y en la revisión manual con Usuario Prueba de 4.5. Las operaciones diferidas no tienen acceso expuesto. |
| 13 | Cumple | Restricciones de esquema, protecciones de maestros con saldo o historial y concurrencia con cambios de configuración. Pruebas de esquema y del núcleo de 4.3. |
| 14 | Cumple | Diez guías y ayuda contextual en ocho interfaces. Nueve pruebas unitarias de 4.7 y revisión de ayudas aprobada por Oscar. No se acreditan pasos individuales de interacción en navegador que Oscar no haya confirmado. |
| 15 | Cumple | CSV físicos y económicos filtrados con autorización, sin truncamiento silencioso. Pruebas HTTP de 4.5 y revisión funcional de exportaciones, incluido cero frente a pendiente. El límite operativo es de 10.000 filas por descarga. |

**Balance.** Los quince criterios cuentan con cobertura para las capacidades expuestas. CA-INV-11 se amplió durante el cierre con evidencia automatizada y queda pendiente de revisión de Oscar. La etiqueta requiere la aprobación definitiva de la fase.

### RF-FAB — Producción

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-FAB-001 | Consultar la composición aplicable al fabricar un producto. | Confirmado |
| RF-FAB-002 | Crear y consultar órdenes de producción. | Confirmado |
| RF-FAB-003 | Distinguir fabricación para inventario y bajo pedido. | Confirmado |
| RF-FAB-004 | Reordenar prioridades ante cambios en los compromisos comerciales. | Confirmado |
| RF-FAB-005 | Seguir el avance de las órdenes. | Confirmado |
| RF-FAB-006 | Registrar consumos de materiales y componentes. | Confirmado |
| RF-FAB-007 | Registrar resultados parciales y completos. | Confirmado |
| RF-FAB-008 | Vincular los consumos de una transformación con sus distintos productos resultantes. | Confirmado |
| RF-FAB-009 | Registrar fabricación interna y operaciones tercerizadas. | Confirmado |
| RF-FAB-010 | Registrar costos directos, incluidos los de transformaciones externas. | Confirmado |
| RF-FAB-011 | Determinar qué equipos requieren identificación por número de serie y cuándo asignarla. | Pendiente de validación |
| RF-FAB-012 | Rastrear los productos fabricados hasta las operaciones y materiales de origen. | Confirmado |

### RF-COM — Comercial

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-COM-001 | Gestionar clientes y contactos. | Confirmado |
| RF-COM-002 | Registrar pedidos y ventas. | Confirmado |
| RF-COM-003 | Permitir la venta de equipos, piezas y componentes. | Confirmado |
| RF-COM-004 | Registrar precios y condiciones negociadas. | Confirmado |
| RF-COM-005 | Registrar anticipos y pagos de clientes vinculados a la operación comercial. | Confirmado |
| RF-COM-006 | Seguir los compromisos adquiridos con clientes. | Confirmado |
| RF-COM-007 | Consultar disponibilidad al atender un pedido. | Confirmado |
| RF-COM-008 | Vincular el pedido con la fabricación requerida cuando corresponda. | Confirmado |
| RF-COM-009 | Consultar el historial de ventas. | Confirmado |

El pedido, la venta y el pago registran hechos comerciales. La salida física corresponde al despacho confirmado (RF-LOG-008).

### RF-LOG — Logística

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-LOG-001 | Registrar despachos asociados a la operación comercial. | Confirmado |
| RF-LOG-002 | Distinguir despachos parciales y completos. | Confirmado |
| RF-LOG-003 | Identificar productos despachados y sus números de serie cuando corresponda. | Confirmado |
| RF-LOG-004 | Generar remisiones. | Confirmado |
| RF-LOG-005 | Generar etiquetas para los despachos que las requieran. | Propuesto |
| RF-LOG-006 | Registrar información de transporte y destino. | Confirmado |
| RF-LOG-007 | Seguir las entregas. | Confirmado |
| RF-LOG-008 | Generar las salidas de inventario correspondientes al confirmar cada despacho. | Confirmado |

### RF-FIN — Gestión financiera operativa

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-FIN-001 | Registrar gastos operativos. | Confirmado |
| RF-FIN-002 | Clasificar los gastos por categoría. | Confirmado |
| RF-FIN-003 | Asociar documentos de soporte a cada gasto. | Confirmado |
| RF-FIN-004 | Rastrear los costos de adquisición hasta sus compras. | Confirmado |
| RF-FIN-005 | Rastrear los costos de fabricación hasta las operaciones que los originan. | Confirmado |
| RF-FIN-006 | Identificar los costos de los productos vendidos. | Confirmado |
| RF-FIN-007 | Consultar ingresos y anticipos de forma diferenciada. | Confirmado |
| RF-FIN-008 | Analizar rentabilidad por producto, venta y periodo cuando los datos sean suficientes. | Confirmado |

La compra registra una adquisición y el gasto identifica un concepto operativo. El pago representa un flujo de dinero. Distinguir ingresos y anticipos del costo atribuible a los productos vendidos. Mostrar las limitaciones del análisis si faltan costos, sin sustituirlos por cero. La contabilidad completa queda fuera del alcance.

### RF-IND — Indicadores

| ID | Descripción | Estado |
| --- | --- | --- |
| RF-IND-001 | Resumir existencias por producto y ubicación. | Confirmado |
| RF-IND-002 | Identificar productos con disponibilidad insuficiente. | Confirmado |
| RF-IND-003 | Mostrar compras y recepciones pendientes. | Confirmado |
| RF-IND-004 | Consultar órdenes de producción y su avance. | Confirmado |
| RF-IND-005 | Resumir ventas y compromisos comerciales. | Confirmado |
| RF-IND-006 | Identificar despachos pendientes. | Confirmado |
| RF-IND-007 | Presentar costos y rentabilidad únicamente con información suficiente. | Confirmado |
| RF-IND-008 | Consolidar indicadores operativos según las decisiones que el propietario necesite tomar. | Propuesto |

Antes de incorporar cada indicador, validar con el propietario qué pregunta responde y qué decisión permitirá tomar.

## Requerimientos no funcionales

| ID | Descripción | Estado |
| --- | --- | --- |
| RNF-001 | Verificar identidad y permisos en el servidor con mínimo privilegio. | Confirmado |
| RNF-002 | Proteger la integridad de la información con validaciones y restricciones de persistencia. | Confirmado |
| RNF-003 | Confirmar o revertir en conjunto los cambios relacionados de una operación transaccional. | Confirmado |
| RNF-004 | Conservar el origen y responsable de las operaciones para reconstruir su historial. | Confirmado |
| RNF-005 | Facilitar las tareas habituales sin exigir la captura repetida de datos. | Confirmado |
| RNF-006 | Ofrecer navegación por teclado, controles identificables y mensajes de error comprensibles. | Confirmado |
| RNF-007 | Mantener ágiles las consultas operativas mediante filtros y paginación cuando corresponda. | Confirmado |
| RNF-008 | Facilitar el mantenimiento mediante responsabilidades claras y las convenciones del proyecto. | Confirmado |
| RNF-009 | Permitir que el sistema acompañe el crecimiento del volumen de operaciones y usuarios. | Confirmado |
| RNF-010 | Proteger credenciales y datos sensibles frente al acceso o divulgación indebidos. | Confirmado |
| RNF-011 | Definir procedimientos de respaldo y comprobar que permiten recuperar la información. | Propuesto |
| RNF-012 | Conservar documentos en almacenamiento privado y persistente con acceso autorizado. | Confirmado |
| RNF-013 | Separar ambientes, bases de datos y credenciales de desarrollo y producción. | Confirmado |
| RNF-014 | Presentar en español los textos y mensajes de la interfaz. | Confirmado |
| RNF-015 | Ofrecer las funciones de la aplicación en navegadores modernos. | Confirmado |

## Posibles ampliaciones

La primera versión no exige seguimiento detallado de tiempos de fabricación y mano de obra, indicadores de productividad, planificación automatizada de producción, optimización del corte, integración con facturación electrónica o servicios de transporte, ni asignación avanzada de costos indirectos.

## Decisiones pendientes de validación

Resolver cada cuestión con el propietario mediante casos concretos y propuestas antes de implementar la regla afectada.

| Fase de consulta | Pregunta abierta |
| --- | --- |
| 02 | ¿Qué roles y permisos operativos necesita cada responsable? |
| 06, 07 y 08 | ¿En qué paso se capturan las series en recepción, fabricación y despacho? |
| 07 y 08 | ¿Cuándo se crean y liberan reservas y cómo se calcula la disponibilidad? |
| 07 | ¿Cómo distribuir el costo de una transformación entre varios resultados? |
| 07 | ¿Cómo registrar y tratar los desperdicios? |
| 07 | ¿Qué estados y transiciones permiten interrumpir y reanudar órdenes? |
| 08 | ¿Qué condiciones relacionan anticipos, pagos y autorización del despacho? |
| 09 | ¿Cómo asignar costos indirectos cuando proceda? |
