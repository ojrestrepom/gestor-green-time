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
