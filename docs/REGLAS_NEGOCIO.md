# Reglas de negocio de Gestor Green Time

## Administración y seguridad

Este registro evolutivo desarrolla RF-ADM-001 a RF-ADM-006 de [Requerimientos](REQUERIMIENTOS.md). Mantener los identificadores estables sin reutilizarlos. La definición refleja la decisión del responsable y la implementación refleja su ejecución técnica. La revisión documental de 2.2.2 sigue pendiente. Véanse el [modelo](MODELO_DATOS.md) y las [pruebas pendientes](DECISIONES.md).

### Usuarios e identidad

| ID | Nombre | Condición | Regla | Ante incumplimiento | Definición | Implementación |
| --- | --- | --- | --- | --- | --- | --- |
| RN-ADM-001 | Correo único | Al crear o cambiar el correo | Recortar espacios externos, convertir a minúsculas y exigir unicidad en PostgreSQL. | Rechazar el duplicado sin alterar la cuenta existente. | Aprobada | Aplicada en altas y edición. Probados el correo duplicado y la normalización. |
| RN-ADM-002 | Registro cerrado | En toda vía pública | Mantener deshabilitado el registro incluso durante altas administrativas. | Impedir el alta. | Aprobada | Registro público deshabilitado y probado. Sin ruta nativa de registro en HTTP. |
| RN-ADM-003 | Alta autorizada | Al crear una cuenta | Usar solo la operación privada autorizada del servidor, sin inicio automático de sesión ni handler público. | Denegar sin cambiar la sesión del actor. | Aprobada | Alta autorizada y revalidada en la transacción sin crear ni sustituir sesiones. Integrada en la operación administrativa de alta. |
| RN-ADM-004 | Identidad completa | Al crear o editar nombres | Exigir nombres y apellidos y derivar de ambos el nombre completo. | Rechazar campos vacíos o cambios independientes de name. | Aprobada | Validación y derivación en altas y edición. |
| RN-ADM-005 | Alta inactiva | Al iniciar o reintentar el aprovisionamiento | Crear la identidad inactiva. Verificar identidad y persistencia real ante un correo ya existente. | No asumir éxito ni apropiarse de otra cuenta. | Aprobada | Implementada para el aprovisionamiento privado. Se comprueban identidad nueva, estado inactivo y credencial. |
| RN-ADM-006 | Activación consistente | Antes de activar | Confirmar credencial, roles y auditoría. Preferir una transacción compartida. Si resulta inviable, recuperar de forma idempotente. | Revertir o mantener la cuenta incompleta sin acceso. | Aprobada | Alta ordinaria atómica con tres evidencias. El primer administrador se inicializa con una única evidencia específica. |
| RN-ADM-007 | Campos protegidos | En cambios de perfil o cuenta | Aceptar solo campos autorizados por el servidor. Reservar actividad, verificación, auditoría, credenciales y privilegios a sus operaciones específicas. | Rechazar la escritura directa desde el cliente. | Aprobada | Contratos estrictos por operación en la gestión de usuarios. |
| RN-ADM-008 | Correo verificado | En altas y cambios de correo | No exigir verificación inicialmente. Marcar emailVerified solo con prueba real para ese correo. | Mantener el correo sin verificar. | Aprobada | Altas y cambios dejan el nuevo correo sin verificar. Verificación posterior pendiente. |
| RN-ADM-009 | Inactivación | Al inactivar o comprobar acceso | Revocar todas las sesiones e impedir nuevos inicios y accesos con sesiones anteriores. | Denegar acceso aunque exista una cookie válida. | Aprobada | Inactivación y revocación transaccionales. Bloqueo de inicio y acceso. |
| RN-ADM-010 | Conservación | Al retirar un usuario | Inactivar y conservar su identidad e historial. Prohibir eliminación física ordinaria. | Rechazar el borrado. | Aprobada | La gestión de usuarios solo permite inactivar. |
| RN-ADM-011 | Administrador inicial | En el primer arranque autorizado | Usar un script interactivo independiente con entrada oculta, sin argumentos secretos. Crear identidad, credencial, rol, asignación y auditoría de forma consistente y con exclusión concurrente. | Rechazar repeticiones incluso concurrentes y no restablecer contraseñas. | Aprobada | Inicialización interactiva en DEV y validación persistente aprobadas en C.2 y C.3.1. Contraseña definitiva como excepción inicial. Recorrido real y revocación persistente verificados en C.3.2.B y C.3.2.C. |

### Roles y permisos

| ID | Nombre | Condición | Regla | Ante incumplimiento | Definición | Implementación |
| --- | --- | --- | --- | --- | --- | --- |
| RN-ADM-012 | Asignación múltiple | Al gestionar roles de un usuario | Permitir varios roles configurables sin duplicar la misma asignación. | Evitar duplicados y conservar las demás asignaciones. | Aprobada | Alta y reasignación múltiple con control de duplicados. |
| RN-ADM-013 | Permisos efectivos | Al determinar autoridad | Unir solo permisos reconocidos por el código de los roles activos asignados. No admitir denegaciones individuales, permisos negativos ni excepciones personales en esta etapa. | Excluir todo aporte inválido. | Aprobada | Implementada en el resolutor RBAC. Unión de roles activos con exclusión de códigos desconocidos. |
| RN-ADM-014 | Denegación por defecto | En cada operación protegida | Comprobar en servidor la sesión, actividad, estado de contraseña y autorización exigida en la solicitud actual. | Denegar si falta alguna condición, salvo el flujo restringido de cambio o salida. | Aprobada | Parcial. Denegación por defecto en las funciones RBAC. Integradas en el alta. El cambio personal revalida al titular sin exigir permisos adicionales. Las operaciones administrativas de usuarios y roles comprueban el permiso específico. |
| RN-ADM-015 | Catálogo controlado | Al definir o sincronizar permisos | Definir códigos exclusivamente en código y sincronizar PostgreSQL de forma idempotente. | Rechazar altas manuales y no conceder permisos desconocidos aunque figuren en la base. | Aprobada | Catálogo sincronizado en DEV y exclusión efectiva de códigos desconocidos en RBAC. La gestión de roles solo admite permisos reconocidos. |
| RN-ADM-016 | Vigencia | Tras cambios de rol, asignación o permiso | Aplicar los cambios desde la solicitud siguiente sin exigir un nuevo inicio de sesión. | Descartar autorizaciones anteriores. | Aprobada | Implementada en cada comprobación RBAC. Verificada con la misma sesión tras cambios en roles y asignaciones. |
| RN-ADM-017 | Roles esenciales | Al modificar identidad, actividad o permisos de un rol del sistema | Conservar las capacidades esenciales de administración y la protección del rol. | Rechazar cambios que las comprometan. | Aprobada | Sincronización del rol reservado y rechazo de cambios administrativos a roles protegidos. |
| RN-ADM-018 | Autoridad delegable | Al asignar roles o modificar sus permisos, incluso indirectamente | Comprobar el efecto completo sobre el actor y los destinatarios. Prohibir el escalamiento propio y toda concesión que exceda la autoridad del actor. | Rechazar el conjunto de cambios. | Aprobada | Subconjunto verificado bajo bloqueo en el alta y el restablecimiento. Asignar SYSTEM_ADMIN exige además protección del rol y todo el catálogo reconocido. Reasignación protegida contra autoescalamiento. Al cambiar permisos o estado de un rol se comprueban los permisos del rol y de sus destinatarios bajo bloqueo. |
| RN-ADM-019 | Último administrador | Al cambiar estado de usuarios o roles, asignaciones o permisos después del alta inicial | Evaluar el estado resultante bajo control de concurrencia. Conservar al menos un usuario activo con capacidad administrativa efectiva según sus permisos vigentes. El nombre o código de un rol no basta. | Impedir que dos cambios simultáneos eliminen en conjunto la última capacidad administrativa. Revertir el cambio incompatible. | Aprobada | Protección en restablecimiento, cambios de estado y reasignaciones de usuarios. El cambio de estado o permisos de un rol comprueba la capacidad resultante antes del COMMIT. |

### Contraseñas y sesiones

| ID | Nombre | Condición | Regla | Ante incumplimiento | Definición | Implementación |
| --- | --- | --- | --- | --- | --- | --- |
| RN-ADM-020 | Longitud | Al crear, cambiar o restablecer una contraseña | Exigir entre 15 y 128 caracteres inclusive, también para temporales. | Rechazar fuera del intervalo. | Aprobada | Aplicada al alta y a nuevas claves en la sustitución privada. Aplicada también al cambio personal y al restablecimiento. |
| RN-ADM-021 | Protección de credenciales | Durante todo el ciclo de vida | Usar el hash oficial de Better Auth solo en accounts. Prohibir claves predeterminadas, almacenamiento o registro en claro y hashes duplicados. | Bloquear el flujo inseguro. | Aprobada | Hash y verificación oficiales en alta y sustitución privada, con rechazo de equivalencias. Integrada en el cambio personal y el restablecimiento. |
| RN-ADM-022 | Persistencia | Al emitir sesiones | Persistirlas en PostgreSQL, permitir sesiones simultáneas y mantenerlas revocables sin caché de sesión en cookies. | No conceder acceso con una sesión sin respaldo válido. | Aprobada | Implementada |
| RN-ADM-023 | Duración absoluta | En cada uso de sesión | Expirar como máximo a las 24 horas de la emisión, sin renovación automática por actividad. | Rechazar desde el vencimiento y pedir nueva autenticación. | Aprobada | Implementada |
| RN-ADM-024 | Revocación | Al inactivar, cambiar o restablecer contraseña | Revocar todas las sesiones, incluida la actual. Permitir también revocación administrativa autorizada. | Impedir el uso posterior de cualquier sesión revocada. | Aprobada | Revocación total en cambio, restablecimiento, inactivación y revocación administrativa independiente. |
| RN-ADM-025 | Cambio obligatorio | Al iniciar con la contraseña inicial o tras restablecimiento administrativo | Exigir cambio. Hasta completarlo permitir solo lo estrictamente necesario para cambiar la clave o cerrar sesión, también en endpoints nativos de Better Auth. | Bloquear toda otra operación. | Aprobada | Parcial. Restricción y bloqueo nativo implementados y probados con temporales de alta y restablecimiento. Formulario restringido integrado en 2.6.4. |
| RN-ADM-026 | Vigencia temporal | Al emitir una clave temporal, iniciar sesión y atender cada solicitud protegida | Fijar temporaryPasswordExpiresAt a un máximo de 24 horas desde la emisión. Comprobarlo incluso si la sesión sigue vigente. | Rechazar la temporal vencida o sin vencimiento verificable y bloquear el acceso protegido. | Aprobada | Alta y restablecimiento con emisión por 24 horas y comprobación al iniciar y usar sesiones, incluido el final del cambio personal. |
| RN-ADM-027 | Fin del cambio | Al completar satisfactoriamente el cambio obligatorio | Desactivar mustChangePassword, limpiar temporaryPasswordExpiresAt, revocar sesiones y exigir nueva autenticación. | Si falla, conservar la restricción y no habilitar acceso normal. | Aprobada | Implementada y verificada en servidor. HTTP emite expiraciones tras confirmar. |
| RN-ADM-028 | Cookies y transporte | Al emitir cookies de sesión | Usar HttpOnly. Exigir Secure y HTTPS en producción. | No emitir cookies en condiciones inseguras. | Aprobada | Verificada en Edge sobre HTTPS local en 2.6.8. |

### Recuperación de acceso

| ID | Nombre | Condición | Regla | Ante incumplimiento | Definición | Implementación |
| --- | --- | --- | --- | --- | --- | --- |
| RN-ADM-029 | Cambio voluntario | Cuando el titular solicita un cambio | Comprobar identidad y autorización del titular, validar la nueva clave y revocar las sesiones al completar. | Rechazar sin sustituir la credencial. | Aprobada | Implementada en el servicio personal y su ruta HTTP. |
| RN-ADM-030 | Restablecimiento asistido | Ante una solicitud de recuperación | Verificar previamente la identidad del solicitante y la autoridad del administrador. No ofrecer recuperación autónoma por correo en esta etapa. | Denegar sin ambas comprobaciones. | Aprobada | Autorización implementada. La comprobación de identidad corresponde al procedimiento externo. |
| RN-ADM-031 | Entrega temporal | Al restablecer | Generar una credencial temporal segura y entregarla por canal seguro sin permitir su consulta posterior. | Ante entrega fallida, impedir exposición o reutilización y gestionar una nueva emisión controlada. | Aprobada | Generación y retorno tras COMMIT implementados. Respuesta sin caché y presentación única. La entrega por canal seguro corresponde al operador. |
| RN-ADM-032 | Recuperación consistente | Al confirmar el restablecimiento | Coordinar credencial, vencimiento, cambio obligatorio, revocación de sesiones previas y auditoría en una transacción o mediante recuperación segura. | Revertir o impedir acceso hasta completar la recuperación. No informar éxito parcial. | Aprobada | Restablecimiento atómico con revocación y auditoría verificado en TEST. |
| RN-ADM-033 | Recuperación extraordinaria | Antes del despliegue productivo | Diseñar y probar un procedimiento independiente para recuperar el acceso administrativo. No reutilizar el script inicial. | No habilitar producción sin un procedimiento probado. | Aprobada | Pendiente |

### Auditoría y seguridad

| ID | Nombre | Condición | Regla | Ante incumplimiento | Definición | Implementación |
| --- | --- | --- | --- | --- | --- | --- |
| RN-ADM-034 | Eventos de identidad | En operaciones exitosas sobre usuarios | Auditar creación inicial del administrador, altas, modificaciones, activación, inactivación, asignación o retiro de roles, restablecimiento de contraseñas y revocación administrativa de sesiones. | No confirmar una operación sin su evidencia. | Aprobada | Auditoría transaccional de inicialización, alta, edición, estado, asignaciones, contraseñas y revocación. |
| RN-ADM-035 | Eventos de autorización | En operaciones exitosas sobre roles | Auditar creación y modificación de roles, cambios de estado y asignación o retiro de permisos. | Impedir cambios administrativos sin trazabilidad. | Aprobada | Integrada en creación, edición, activación, desactivación y cambio de permisos de roles. |
| RN-ADM-036 | Integridad de auditoría | Al registrar una operación administrativa | Conservar actor cuando exista, acción, entidad e instante. Mantener consistencia transaccional cuando corresponda. Solo insertar en la operación ordinaria. | Rechazar alteraciones o eliminación de evidencia. | Aprobada | Parcial. Inserción transaccional verificada y solo inserción en la aplicación. Integrada en la gestión de usuarios y roles. Pendiente endurecer los privilegios de PostgreSQL antes de producción. |
| RN-ADM-037 | Datos permitidos | Al registrar valores anteriores y nuevos | Seleccionar expresamente atributos permitidos. Excluir contraseñas, hashes, tokens, cookies, secretos y credenciales de auditoría y registros. | Omitir todo dato no autorizado. | Aprobada | Selección y validación estricta implementadas para las 14 acciones. El alta, el cambio personal y el restablecimiento utilizan datos persistidos. Los demás servicios deberán garantizar su origen. |
| RN-ADM-038 | Fallos y enumeración | Ante intentos fallidos | Separar los eventos de seguridad de la auditoría de éxitos y responder públicamente sin revelar existencia o estado de cuentas. | Evitar respuestas diferenciadoras y falsas constancias de éxito. | Aprobada | HTTP 401 uniforme para rechazos de inicio de sesión. Mecanismo independiente de eventos fallidos pendiente. |
| RN-ADM-039 | Protección de solicitudes | En operaciones HTTP sensibles | Mantener las defensas CSRF y validar orígenes. Proteger también endpoints empresariales propios y verificar autorización en los servicios. | Rechazar solicitudes sin garantías válidas. | Aprobada | Origen exacto en los POST de autenticación y usuarios, con rechazo de solicitudes cross-site. |
| RN-ADM-040 | Limitación de intentos | En autenticación y operaciones sensibles | Persistir contadores en PostgreSQL. Aplicar límites por operación, globales y por IP confiable cuando exista, además de cuenta en inicio y usuario en cambio. Proteger las llamadas directas a auth.api aparte del limitador HTTP. | Bloquear el exceso según la política validada sin revelar la cuenta. | Aprobada | Límites integrados en B.2 con reserva exclusiva para revocación según DT-2.5.8.B-17. IP pendiente de infraestructura confiable. |
| RN-ADM-041 | Aislamiento | Al consultar, renderizar o precargar contenido | Prohibir cachés compartidas entre solicitudes para datos privados, sesiones y permisos. | Descartar datos reutilizados y verificar el acceso actual. | Aprobada | Parcial. Sesiones y permisos sin caché compartida. Respuestas de autenticación y administración de usuarios con `no-store`. Navegación privada verificada en 2.6. |

## Catálogo inicial de permisos

El módulo funcional es Administración y seguridad. Los módulos técnicos son `users`, `roles` y `permissions`. La sincronización concede los permisos reconocidos únicamente a `SYSTEM_ADMIN` de forma automática. Conserva las relaciones existentes de los roles configurables.

| Código | Recurso | Propósito |
| --- | --- | --- |
| `users.read` | Usuarios | Consultar usuarios |
| `users.create` | Usuarios | Crear cuentas mediante el servicio autorizado |
| `users.update` | Usuarios | Modificar los datos de perfil permitidos |
| `users.change-status` | Usuarios | Activar o inactivar usuarios |
| `users.reset-password` | Usuarios | Restablecer administrativamente la contraseña |
| `users.revoke-sessions` | Usuarios | Revocar sesiones de un usuario |
| `users.assign-roles` | Usuarios | Asignar y retirar roles de usuarios |
| `roles.read` | Roles | Consultar roles |
| `roles.create` | Roles | Crear roles |
| `roles.update` | Roles | Modificar datos permitidos del rol |
| `roles.change-status` | Roles | Activar o inactivar roles |
| `roles.assign-permissions` | Roles | Asignar y retirar permisos de un rol |
| `permissions.read` | Permisos | Consultar el catálogo de permisos |

## Fase 03

Decisiones funcionales aprobadas. La [hoja de ruta](ROADMAP.md#fase-03) distingue el diseño de la implementación. Véanse también los [criterios transversales](DECISIONES.md#fase-03) y la [experiencia de usuario](DISENO_VISUAL.md#fase-03).

### Catálogos · RF-CAT-001 a 006

- CAT-01 · Mantener tablas independientes para cada catálogo.
- CAT-02 · Utilizar UUID como identidad interna y códigos comerciales únicos.
- CAT-03 · Permitir cambios controlados de códigos sin perder la identidad interna.
- CAT-04 · Utilizar estados activo/inactivo, sin eliminación física desde la interfaz.
- CAT-05 · Registrar metadatos de creación, actualización y auditoría.
- CAT-06 · Clasificar las unidades de medida por magnitud.
- CAT-07 · Configurar si una unidad admite cantidades fraccionarias.
- CAT-08 · Diferir las conversiones adicionales hasta el diseño de las unidades operativas de productos.
- CAT-09 · Permitir categorías jerárquicas de productos.
- CAT-10 · Asociar cada producto a una categoría.
- CAT-11 · Separar las entidades bodegas y ubicaciones.
- CAT-12 · Permitir bodegas físicas y virtuales.
- CAT-13 · Crear una ubicación General por cada bodega.
- CAT-14 · Permitir múltiples categorías por proveedor, sin jerarquía inicial.
- CAT-15 · Utilizar códigos ISO 4217 para las monedas.
- CAT-16 · Establecer una moneda base configurable por instalación.
- CAT-17 · Permitir categorías jerárquicas de gastos.
- CAT-18 · Centralizar el acceso a los catálogos en una opción de navegación.

### Identidad · RF-PRD-001 a 003

- PRD-01 · Utilizar una única entidad Producto para materiales, componentes, piezas y productos terminados.
- PRD-02 · No establecer tipos rígidos de productos que determinen su comportamiento operativo.
- PRD-03 · Utilizar UUID como identificador interno permanente.
- PRD-04 · Mantener un código comercial único e independiente del UUID.
- PRD-05 · Permitir generación automática mediante consecutivo general.
- PRD-06 · Permitir códigos comerciales ingresados manualmente.
- PRD-07 · Normalizar y validar los códigos, con longitud máxima de 50 caracteres.
- PRD-08 · Garantizar generación concurrente segura y unicidad de códigos.
- PRD-09 · Permitir cambios de código mediante autorización y auditoría.
- PRD-10 · Conservar el historial de códigos y permitir búsquedas por códigos anteriores.
- PRD-11 · Impedir la reutilización de códigos históricos en otras referencias.
- PRD-12 · Asociar obligatoriamente cada producto a una categoría y una unidad base.
- PRD-13 · Distinguir las referencias de producto de las unidades físicas serializadas.
- PRD-14 · Registrar las variantes como referencias independientes, sin motor de variantes inicial.
- PRD-15 · Utilizar nombre obligatorio de máximo 200 caracteres y descripción opcional de máximo 2.000 caracteres.
- PRD-16 · Administrar estados activo/inactivo, conservando la información histórica.
- PRD-17 · No permitir eliminación física de productos desde la interfaz.
- PRD-18 · Permitir el diligenciamiento progresivo y validar la información requerida al ejecutar cada operación.

### Capacidades · RF-PRD-005

- CAP-01 · Representar las cinco capacidades operativas mediante atributos booleanos independientes.
- CAP-02 · No determinar las capacidades automáticamente a partir de la categoría.
- CAP-03 · Permitir que una referencia participe simultáneamente en compras, fabricación y ventas.
- CAP-04 · Permitir referencias con y sin control de inventario.
- CAP-05 · Exigir control de inventario cuando la referencia requiera serialización.
- CAP-06 · Permitir referencias preliminares sin capacidades operativas habilitadas.
- CAP-07 · No distinguir mediante atributos del producto la fabricación interna de la transformación externa.
- CAP-08 · No almacenar existencias directamente en la entidad Producto.
- CAP-09 · Diferir el diseño de unidades físicas serializadas y números de serie hasta inventarios y producción.
- CAP-10 · Permitir modificaciones autorizadas y auditadas de las capacidades.
- CAP-11 · Incorporar restricciones relacionadas con operaciones existentes cuando se desarrollen los módulos correspondientes.
- CAP-12 · Habilitar inicialmente el control de inventario y dejar deshabilitadas las otras cuatro capacidades.

### Información complementaria · RF-PRD-004 y 006 a 008

- INF-01 · Representar las especificaciones mediante características dinámicas nombre-valor.
- INF-02 · Mantener las especificaciones en una entidad independiente del producto.
- INF-03 · Utilizar valores descriptivos de texto y unidades opcionales de texto libre.
- INF-04 · Permitir múltiples características y configurar su orden de presentación.
- INF-05 · No implementar inicialmente plantillas de atributos por categoría ni motores de atributos tipados.
- INF-06 · Permitir una existencia mínima general opcional por producto, expresada en su unidad base.
- INF-07 · Distinguir una existencia mínima no definida de una existencia mínima de cero.
- INF-08 · Utilizar la existencia mínima como indicador, no como restricción de consumo.
- INF-09 · Permitir un precio de venta de referencia opcional por producto y unidad base.
- INF-10 · Asociar al precio su moneda y la indicación de inclusión de impuestos.
- INF-11 · No implementar inicialmente listas de precios, promociones ni precios por cliente.
- INF-12 · No almacenar costos operativos ni rentabilidad directamente en el maestro de productos.
- INF-13 · Permitir múltiples imágenes opcionales y seleccionar una imagen principal.
- INF-14 · Permitir documentos técnicos asociados a los productos.
- INF-15 · Admitir inicialmente imágenes JPEG, PNG y WebP, y documentos PDF.
- INF-16 · Utilizar una entidad común de metadatos para imágenes y documentos.
- INF-17 · Almacenar archivos de manera privada en el sistema de archivos del servidor, con acceso autorizado.
- INF-18 · Configurar almacenamiento independiente por entorno, límites de carga y respaldo conjunto de datos y archivos.

### Composición · RF-PRD-009 y 010

- BOM-01 · Diferenciar la composición teórica de un producto del proceso real de fabricación.
- BOM-02 · Representar las composiciones mediante encabezado y detalle de componentes.
- BOM-03 · Permitir composiciones multinivel mediante referencias a otros productos.
- BOM-04 · Establecer una única referencia resultante por composición.
- BOM-05 · Permitir definir una cantidad resultante diferente de una unidad.
- BOM-06 · Expresar las cantidades en las unidades base de las referencias correspondientes.
- BOM-07 · Implementar versionamiento consecutivo de composiciones por producto.
- BOM-08 · Manejar los estados borrador, vigente e histórica.
- BOM-09 · Permitir como máximo una versión vigente y una en borrador por producto.
- BOM-10 · Permitir crear nuevas versiones copiando composiciones existentes.
- BOM-11 · Conservar sin modificaciones las composiciones publicadas y archivar la versión anterior al publicar una nueva.
- BOM-12 · No exigir una composición a todas las referencias fabricables.
- BOM-13 · Reservar las transformaciones con múltiples entradas y salidas para las órdenes de fabricación.
- BOM-14 · No exigir referencias de inventario para desperdicios no aprovechables.
- BOM-15 · Exigir cantidades positivas y respetar las restricciones de fraccionamiento de las unidades.
- BOM-16 · Impedir componentes duplicados, autorreferencias y dependencias circulares entre composiciones vigentes.
- BOM-17 · Exigir al menos un componente y referencias activas para publicar una composición.
- BOM-18 · Administrar las composiciones desde la ficha del producto y diferir la planeación, ejecución y valoración de fabricación.

## Inventarios

4.1 cerrada. Este índice enlaza cada regla aprobada con su definición íntegra en el [original normativo](../DISENO_FUNCIONAL_INVENTARIOS.md). Los ejemplos no son datos iniciales. El bloque D concreta CAP-09 para inventarios. La fabricación conserva sus decisiones propias. Véanse los [requerimientos y criterios de aceptación](REQUERIMIENTOS.md#aceptación-de-inventarios).

### A · Conteo progresivo · RF-INV-002

- [INV-01](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-01--inventario-inicial-progresivo) · Inventario inicial progresivo
- [INV-02](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-02--productos-habilitados-para-inventario) · Productos habilitados para inventario
- [INV-03](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-03--registro-por-producto-y-ubicación) · Registro por producto y ubicación
- [INV-04](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-04--cantidades-expresadas-en-la-unidad-base) · Cantidades expresadas en la unidad base
- [INV-05](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-05--documentos-de-inventario-inicial) · Documentos de inventario inicial
- [INV-06](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-06--estados-del-documento) · Estados del documento
- [INV-07](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-07--evitar-la-duplicación-del-inventario-inicial) · Evitar la duplicación del inventario inicial
- [INV-08](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-08--diferenciar-cero-de-no-contabilizado) · Diferenciar cero de no contabilizado
- [INV-09](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-09--confirmación-atómica) · Confirmación atómica
- [INV-10](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-10--registro-independiente-de-cantidades-y-costos) · Registro independiente de cantidades y costos
- [INV-11](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-11--fecha-de-conteo-y-fecha-de-registro) · Fecha de conteo y fecha de registro
- [INV-12](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-12--corrección-de-errores-mediante-ajustes) · Corrección de errores mediante ajustes

### B · Almacenamiento y custodia · RF-INV-001, 007 y 009

- [INV-13](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-13--reutilización-de-los-catálogos-existentes) · Reutilización de los catálogos existentes
- [INV-14](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-14--estructura-de-almacenamiento-de-dos-niveles) · Estructura de almacenamiento de dos niveles
- [INV-15](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-15--ubicación-general) · Ubicación General
- [INV-16](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-16--bodegas-físicas-y-virtuales) · Bodegas físicas y virtuales
- [INV-17](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-17--inventario-propio-en-custodia-externa) · Inventario propio en custodia externa
- [INV-18](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-18--material-en-terceros) · Material en terceros
- [INV-19](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-19--inventario-en-consignación) · Inventario en consignación
- [INV-20](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-20--asociación-futura-con-terceros) · Asociación futura con terceros
- [INV-21](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-21--restricciones-de-desactivación) · Restricciones de desactivación
- [INV-22](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-22--conservación-de-la-identidad-y-significado-de-las-ubicaciones) · Conservación de la identidad y significado de las ubicaciones
- [INV-23](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-23--transferencias-internas-y-externas) · Transferencias internas y externas
- [INV-24](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-24--organización-flexible-del-almacenamiento) · Organización flexible del almacenamiento

### C · Operaciones · RF-INV-003 a 006, 012 y 015

- [INV-25](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-25--tipos-de-operaciones-de-inventario) · Tipos de operaciones de inventario
- [INV-26](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-26--documentos-y-movimientos) · Documentos y movimientos
- [INV-27](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-27--estados-de-los-documentos) · Estados de los documentos
- [INV-28](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-28--existencias-negativas-no-permitidas) · Existencias negativas no permitidas
- [INV-29](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-29--ajustes-de-entrada) · Ajustes de entrada
- [INV-30](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-30--ajustes-de-salida) · Ajustes de salida
- [INV-31](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-31--ajustes-mediante-conteo-físico) · Ajustes mediante conteo físico
- [INV-32](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-32--transferencias-de-inventario) · Transferencias de inventario
- [INV-33](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-33--transferencias-inmediatas) · Transferencias inmediatas
- [INV-34](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-34--atomicidad-de-las-operaciones) · Atomicidad de las operaciones
- [INV-35](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-35--control-de-operaciones-simultáneas) · Control de operaciones simultáneas
- [INV-36](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-36--prevención-de-operaciones-duplicadas) · Prevención de operaciones duplicadas
- [INV-37](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-37--historial-inalterable-de-movimientos) · Historial inalterable de movimientos
- [INV-38](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-38--corrección-de-operaciones-confirmadas) · Corrección de operaciones confirmadas
- [INV-39](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-39--protección-de-la-configuración-de-productos) · Protección de la configuración de productos
- [INV-40](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-40--separación-entre-inventario-y-procesos-comerciales) · Separación entre inventario y procesos comerciales

### D · Unidades físicas · RF-INV-013

- [INV-41](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-41--control-de-serialización-por-producto) · Control de serialización por producto
- [INV-42](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-42--identidad-individual-de-las-unidades) · Identidad individual de las unidades
- [INV-43](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-43--unicidad-de-los-números-de-serie) · Unicidad de los números de serie
- [INV-44](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-44--registro-manual-de-números-de-serie) · Registro manual de números de serie
- [INV-45](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-45--productos-existentes-sin-número-de-serie) · Productos existentes sin número de serie
- [INV-46](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-46--correspondencia-entre-cantidades-y-números-de-serie) · Correspondencia entre cantidades y números de serie
- [INV-47](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-47--registro-de-números-de-serie-en-el-inventario-inicial) · Registro de números de serie en el inventario inicial
- [INV-48](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-48--ubicación-única-de-cada-unidad-serializada) · Ubicación única de cada unidad serializada
- [INV-49](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-49--transferencias-de-productos-serializados) · Transferencias de productos serializados
- [INV-50](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-50--ajustes-de-entrada-de-unidades-serializadas) · Ajustes de entrada de unidades serializadas
- [INV-51](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-51--ajustes-de-salida-de-unidades-serializadas) · Ajustes de salida de unidades serializadas
- [INV-52](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-52--estados-de-las-unidades-serializadas) · Estados de las unidades serializadas
- [INV-53](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-53--historial-individual-de-cada-unidad) · Historial individual de cada unidad
- [INV-54](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-54--corrección-de-números-de-serie) · Corrección de números de serie
- [INV-55](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-55--protección-de-la-configuración-de-serialización) · Protección de la configuración de serialización
- [INV-56](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-56--documentos-con-productos-mixtos) · Documentos con productos mixtos

### E · Valoración operativa · RF-INV-011 y 014

- [INV-57](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-57--valoración-del-inventario-al-costo) · Valoración del inventario al costo
- [INV-58](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-58--moneda-base-de-valoración) · Moneda base de valoración
- [INV-59](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-59--costo-inicial-opcional) · Costo inicial opcional
- [INV-60](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-60--diferenciar-costo-cero-de-costo-desconocido) · Diferenciar costo cero de costo desconocido
- [INV-61](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-61--costos-estimados-y-costos-documentados) · Costos estimados y costos documentados
- [INV-62](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-62--información-de-respaldo-de-la-valoración) · Información de respaldo de la valoración
- [INV-63](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-63--costo-promedio-ponderado-para-productos-no-serializados) · Costo promedio ponderado para productos no serializados
- [INV-64](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-64--costo-promedio-por-referencia-de-producto) · Costo promedio por referencia de producto
- [INV-65](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-65--costo-individual-para-productos-serializados) · Costo individual para productos serializados
- [INV-66](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-66--registro-simplificado-de-costos-serializados) · Registro simplificado de costos serializados
- [INV-67](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-67--valoración-posterior-de-existencias-iniciales) · Valoración posterior de existencias iniciales
- [INV-68](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-68--tratamiento-de-inventarios-parcialmente-valorados) · Tratamiento de inventarios parcialmente valorados
- [INV-69](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-69--valoración-de-ajustes-de-entrada) · Valoración de ajustes de entrada
- [INV-70](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-70--valoración-de-ajustes-de-salida) · Valoración de ajustes de salida
- [INV-71](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-71--transferencias-sin-modificación-del-costo) · Transferencias sin modificación del costo
- [INV-72](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-72--correcciones-de-valoración-auditadas) · Correcciones de valoración auditadas
- [INV-73](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-73--precisión-de-cantidades-y-costos) · Precisión de cantidades y costos
- [INV-74](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-74--protección-de-la-información-de-costos) · Protección de la información de costos
- [INV-75](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-75--indicadores-de-valoración-incompleta) · Indicadores de valoración incompleta
- [INV-76](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-76--separación-respecto-a-la-contabilidad) · Separación respecto a la contabilidad

### F · Consultas, autorización y ayuda · RF-INV-010, 015 y 016

- [INV-77](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-77--organización-del-módulo-de-inventarios) · Organización del módulo de inventarios
- [INV-78](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-78--consulta-consolidada-por-producto) · Consulta consolidada por producto
- [INV-79](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-79--consulta-por-bodega-y-ubicación) · Consulta por bodega y ubicación
- [INV-80](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-80--identificación-del-estado-de-las-existencias) · Identificación del estado de las existencias
- [INV-81](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-81--indicador-de-existencias-mínimas) · Indicador de existencias mínimas
- [INV-82](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-82--búsquedas-filtros-y-paginación) · Búsquedas, filtros y paginación
- [INV-83](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-83--integración-con-la-ficha-del-producto) · Integración con la ficha del producto
- [INV-84](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-84--consulta-del-kardex) · Consulta del Kardex
- [INV-85](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-85--interpretación-de-las-transferencias-en-el-kardex) · Interpretación de las transferencias en el Kardex
- [INV-86](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-86--consulta-de-documentos-de-inventario) · Consulta de documentos de inventario
- [INV-87](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-87--numeración-de-documentos) · Numeración de documentos
- [INV-88](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-88--consulta-de-números-de-serie) · Consulta de números de serie
- [INV-89](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-89--consulta-económica-del-inventario) · Consulta económica del inventario
- [INV-90](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-90--exportación-de-información) · Exportación de información
- [INV-91](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-91--prioridad-de-la-captura-consolidada) · Prioridad de la captura consolidada
- [INV-92](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-92--confirmación-explícita-de-operaciones) · Confirmación explícita de operaciones
- [INV-93](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-93--catálogo-de-permisos-de-inventarios) · Catálogo de permisos de inventarios
- [INV-94](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-94--combinación-de-permisos) · Combinación de permisos
- [INV-95](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-95--sincronización-de-los-nuevos-permisos) · Sincronización de los nuevos permisos
- [INV-96](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-96--protección-de-la-información-económica) · Protección de la información económica
- [INV-97](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-97--permisos-sin-restricciones-individuales-por-bodega) · Permisos sin restricciones individuales por bodega
- [INV-98](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-98--actualización-inmediata-de-permisos-efectivos) · Actualización inmediata de permisos efectivos
- [INV-99](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-99--documentación-funcional-como-fuente-de-conocimiento) · Documentación funcional como fuente de conocimiento
- [INV-100](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-100--organización-de-la-ayuda-de-inventarios) · Organización de la ayuda de Inventarios
- [INV-101](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-101--ayuda-contextual) · Ayuda contextual
- [INV-102](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-102--mensajes-orientados-a-la-solución) · Mensajes orientados a la solución
- [INV-103](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-103--coherencia-visual-y-adaptación-a-dispositivos) · Coherencia visual y adaptación a dispositivos
- [INV-104](../DISENO_FUNCIONAL_INVENTARIOS.md#inv-104--validación-orientada-a-la-operación-real) · Validación orientada a la operación real

### Permisos efectivos

INV-93 a INV-98 y SEG-T01 a SEG-T05 de [AGENTS.md](../AGENTS.md). El catálogo de 4.3.A suma estos diez permisos a los 26 de fase 03. La sincronización en entornos operativos requiere autorización independiente. Cada fila exige la combinación completa, con alcance general sobre bodegas.

| Acción | Permisos simultáneos |
| --- | --- |
| Consultar existencias | `inventory.read` |
| Preparar inventario inicial | `inventory.read` + `inventory.manage-initial` |
| Confirmar inventario inicial | `inventory.read` + `inventory.confirm-initial` |
| Preparar ajustes | `inventory.read` + `inventory.manage-adjustments` |
| Confirmar ajustes | `inventory.read` + `inventory.confirm-adjustments` |
| Preparar transferencias | `inventory.read` + `inventory.manage-transfers` |
| Confirmar transferencias | `inventory.read` + `inventory.confirm-transfers` |
| Corregir seriales | `inventory.read` + `inventory.correct-serials` |
| Consultar costos | `inventory.read` + `inventory.read-costs` |
| Gestionar costos | `inventory.read` + `inventory.read-costs` + `inventory.manage-costs` |

Preparar incluye crear, editar y descartar borradores. Confirmar es independiente. Para introducir costos durante la edición se acumulan ambas combinaciones. La confirmación física puede ejecutar cálculos internos sin revelarlos. Revalidar en el servidor en cada operación, incluida la exportación, sin exigir nueva sesión. Sincronizar los diez con SYSTEM_ADMIN protegido y conservar los demás roles sin asignaciones automáticas.
