# Arquitectura de Gestor Green Time

Gestor Green Time adopta un monolito modular. La aplicación se despliega como una unidad y separa presentación, coordinación de negocio y persistencia. Cada responsabilidad se incorpora cuando existe una necesidad concreta.

## Estructura existente

| Directorio | Responsabilidad |
| --- | --- |
| `src/app/` | Páginas, layouts y los cuatro Route Handlers de `api/auth/`. |
| `src/components/auth/` | `AuthShell` presenta la identidad en servidor. `LoginAccess` coordina la sesión, el cambio obligatorio y el paso a `/home`. |
| `src/components/layout/` | `PrivateLayout` compone la cabecera, la navegación adaptable y el área de trabajo. |
| `src/services/` | `auth.service.ts` consume desde el navegador los contratos de inicio, sesión y cierre. |
| `src/components/ui/` | [Componentes visuales básicos](DISENO_VISUAL.md#componentes-básicos-de-262c) independientes del dominio |
| `src/constants/` | Catálogo de permisos, códigos, estados HTTP y mensajes controlados de servidor |
| `src/types/` | Contratos TypeScript compartidos entre cliente y servidor |
| `src/validators/` | Esquemas Zod independientes de la base de datos |
| `src/server/errors/` | AppError y traducción segura de errores de Zod y pg |
| `src/server/api/` | Lectura JSON, respuestas de éxito y conversión de errores a HTTP |
| `tests/unit/` | Pruebas de errores, validadores y contratos con Node.js Test Runner y tsx |
| `src/server/` | Código del servidor y validación del entorno en `env.ts` |
| `src/server/auth/` | Integración interna de Better Auth, controles HTTP, sesiones y autorización sin exponer el router nativo. |
| `tests/http/` | Pruebas directas de rutas y recorrido HTTPS con Next.js compilado sobre TEST. |
| `src/server/models/` | Diez tablas de administración y seguridad, una por archivo con su tipo inferido |
| `src/server/db/` | Pool de PostgreSQL, conexión de Drizzle y esquema central |
| `public/` | Recursos públicos de la interfaz |
| `scripts/` | Herramientas independientes como la comprobación de conexión |
| `drizzle/` | Migraciones SQL y metadatos de Drizzle Kit |
| `docs/` | Documentación técnica |

`src/server/db/schema.ts` exporta únicamente las tablas del [modelo de datos](MODELO_DATOS.md). Los modelos importan directamente las tablas referenciadas, sin depender del índice, del pool ni de `server-only`. Drizzle Kit y los scripts pueden cargar el esquema sin abrir conexiones. La primera migración se aplicó y verificó en desarrollo.

## Estructura proyectada

Estos directorios se crearán al incorporar su primer contenido.

| Directorio | Responsabilidad prevista |
| --- | --- |
| `src/utils/` | Funciones auxiliares |
| `src/server/repositories/` | Consultas y persistencia |
| `src/server/services/` | Reglas de negocio y transacciones |
| `src/server/storage/` | Almacenamiento de archivos |

## Flujo de responsabilidades

**Interfaz → Punto de entrada → Servicio de negocio → Repositorio → Drizzle → PostgreSQL**

Cuando el cliente necesita HTTP, el Route Handler recibe la solicitud, valida la entrada, comprueba el acceso y traduce el resultado a HTTP. Un Server Component puede consultar directamente un servicio del servidor sin una petición HTTP interna. Las comprobaciones de acceso deben cubrir ambos caminos.

El servicio aplica las reglas, coordina las operaciones y delimita la transacción. Los repositorios ejecutan consultas y escrituras dentro de esa misma transacción cuando corresponda. Mantén las reglas complejas fuera de los repositorios y evita capas que solo reenvíen llamadas.

### Límites de validación y errores

En las futuras API JSON propias, el Route Handler leerá el cuerpo con `readJson`, validará la entrada con el esquema de la operación y responderá mediante `apiSuccess` o `handleApiError`. Los servicios podrán lanzar `AppError` sin importar Next.js. El traductor de persistencia reconoce la causa de pg dentro del error de Drizzle sin abrir conexiones. Las [convenciones](CONVENCIONES.md) delimitan la información pública y las excepciones al contrato.

Las pruebas por responsabilidad viven en `tests/unit/*.test.ts`. Usan solicitudes y respuestas en memoria. La comprobación de la conexión y las pruebas de integración con PostgreSQL se mantienen separadas.

## Administración y seguridad · Diseño aprobado

Better Auth autentica por correo y contraseña en Node.js. Gestor Green Time comprueba los permisos en el servidor mediante su propio RBAC. El [modelo compartido](MODELO_DATOS.md) mantiene una identidad en `users`. PostgreSQL conserva credenciales protegidas, sesiones, asignaciones, contadores de solicitudes y auditoría administrativa.

**Archivos existentes.** Dentro de Next.js ambas instancias reutilizarán Drizzle y el pool de `src/server/db/index.ts`, protegido por `server-only`. El adaptador usa las exportaciones del esquema de esa conexión con `usePlural: true`. La validación de entorno parte de `src/server/env.ts`.

En `src/server/auth/`, `auth.config.ts` y `auth.ts` están protegidos con `server-only`. La fábrica `createAuthInstances` recibe la conexión y el entorno. `auth.ts` inyecta la conexión del aplicativo y expone `signIn`, `getAccess` y `signOut`. Se retiró la exportación directa de `provision`. No conectar las instancias a rutas hasta completar los controles empresariales.

**Exposición HTTP.** B.2 integra las rutas de sesión y cambio personal. El registro público permanece cerrado. El aprovisionamiento privado carece de handler HTTP y usa `autoSignIn` desactivado. La interfaz administrativa de 2.7 utiliza los servicios autorizados de alta y restablecimiento.

```mermaid
flowchart TD
    A[Inicio de sesión] --> B[Control HTTP de B.2 y autenticación privada]
    B --> C{Credencial vigente y usuario activo}
    C -->|No| X[Denegar]
    C -->|Sí| D[Sesión en PostgreSQL]
    D --> E{Solicitud con sesión válida, usuario activo y temporal vigente si aplica}
    E -->|No| X
    E -->|Sí| F{Cambio obligatorio}
    F -->|Sí| G[Solo cambio o cierre de sesión]
    F -->|No| H{RBAC propio permite la operación}
    H -->|No| X
    H -->|Sí| I[Servicio de negocio]
    I -->|Alta autorizada| J[Aprovisionamiento privado]
    J --> K[Credencial, roles y auditoría antes de activar]
```

Proteger Route Handlers y servicios, incluidas las llamadas desde Server Components. Revalidar actividad, contraseña y permisos efectivos en cada solicitud. Aplicar las [restricciones de acceso](REGLAS_NEGOCIO.md) también a rutas nativas. Las llamadas a `auth.api` requieren controles propios. Coordinar cambios administrativos y auditoría en la transacción correspondiente. La integración transaccional del alta empresarial completa está [verificada en TEST](DECISIONES.md).

Con `cacheComponents` y `partialPrefetching`, separar la interfaz pública reutilizable del contenido dependiente de la solicitud. No compartir datos privados, sesiones ni permisos en cachés entre solicitudes. Comprobar que precarga, navegación hacia atrás y cambio de usuario no revelen contenido anterior ni conserven privilegios revocados.

## Inventario y producción

- Determina las existencias por producto y ubicación a partir de movimientos trazables. Evita editar saldos directamente. Registra las correcciones mediante movimientos compensatorios que conserven el historial.
- Ejecuta cada traslado de forma atómica. La salida del origen y la entrada al destino deben confirmarse o revertirse juntas.
- Mantén consistentes los consumos y resultados de producción. Conserva la trazabilidad de costos y documentos asociados.
- Usa transacciones para operaciones que afecten varios registros. Considera la concurrencia para evitar actualizaciones incompatibles y la idempotencia para que un reintento no duplique movimientos.

El [modelo conceptual](MODELO_DATOS.md#inventarios) fija la valoración operativa y los estados. El [diseño físico](PROPUESTA_TECNICA_INVENTARIOS.md) fue aprobado en 4.2. La [persistencia de 4.3.A](MODELO_DATOS.md#persistencia-de-inventarios) precede a los servicios de B y la valoración de C.

Las escrituras de Catálogos toman el bloqueo administrativo exclusivo. Productos toma el compartido y bloquea la fila de producto para modificarla. Los disparadores de maestros comprueban historial y saldo dentro de estas transacciones. El adaptador de errores traduce los dos conflictos identificados a 409 sin exponer SQL. La autorización acumulativa sigue [inventoryAccess](../src/constants/permissions.ts).

### Inventario inicial

Las páginas privadas de `/inventory/initial`, `/new` bajo esa ruta y el detalle por identificador requieren lectura. La creación requiere además preparación. El [contrato](../src/validators/initial-inventory.validation.ts) de `POST /api/inventory/initial` admite hasta 256 KiB por solicitud para capturas múltiples. Verifica origen, sesión y permisos por operación. El listado físico y la búsqueda paginan de 20 en 20.

El [servicio](../src/server/services/initial-inventory.service.ts) guarda la parte física y las modificaciones económicas autorizadas en una transacción. Solo consulta precios de entrada para lectores económicos. Un cambio a cero con costo previo requiere retirarlo explícitamente con autorización. La posición de captura y los pares de serie y observación se guardan en el JSON de `notes` de la línea. Para los documentos previos sin posición se conserva el orden estable de consulta existente. La confirmación las transfiere a las unidades definitivas. Los datos descriptivos de los maestros son vigentes.

### Consultas de Inventarios

`/inventory` es la entrada privada al módulo. Existencias, Kardex y series consultan el libro confirmado y las proyecciones físicas bajo `inventory.read`. La ficha carga su pestaña Inventario mediante un contrato HTTP privado. La valoración general consulta las proyecciones económicas de 4.3.C y reutiliza su cálculo proporcional. Kardex conserva la consulta por producto. La valoración geográfica solo muestra importes atribuibles según el alcance. Ambos flujos operan bajo `inventory.read-costs` además de lectura física. Los CSV reutilizan las consultas, aplican los filtros activos y limitan la salida a 10.000 filas. La exportación económica tiene autorización independiente. La web permite capturar costos en borradores de ingreso y gestionar valoraciones confirmadas desde Valoración con `inventory.manage-costs` y sus dependencias. La vista previa y el registro aplican el mismo cálculo de 4.3.C. El registro valida cantidad y versión y añade un evento económico. Los movimientos y sus costos históricos se conservan. Ver [CA-INV-11](REQUERIMIENTOS.md#resultado-del-cierre-técnico-de-inventarios).

### Núcleo físico de Inventarios

El [contrato físico](../src/validators/inventory.validation.ts) acepta comandos internos de borrador, lectura, saldo, descarte, confirmación y corrección de serie. Consolidar cada referencia en una línea. En conteos se entrega cantidad encontrada, saldo revisado y versión, y PostgreSQL calcula la diferencia. Una versión distinta exige revisar incluso si vuelve el saldo original. La lectura de saldo sin fila devuelve cantidad y versión cero. Para distinguir conteo pendiente en las consultas futuras se debe consultar también el historial.

El [servicio](../src/server/services/inventory.service.ts) usa READ COMMITTED, autorización inicial, bloqueo administrativo compartido, usuario y sesión en modo compartido, y revalidación efectiva. Bloquea el documento antes de autorizar por tipo y comprobar versión. Un reintento autorizado sobre un confirmado devuelve la cabecera existente. El [repositorio](../src/server/db/inventory.repository.ts) ordena por UUID los productos, después las ubicaciones, los saldos por producto y ubicación y las unidades por UUID. El producto protege también saldos aún inexistentes y traslados entre bodegas. La corrección de serie bloquea producto y unidad sin modificar existencias. La auditoría y el control final de vigencia de sesión preceden al commit.

Las ediciones conservan líneas por referencia y selecciones por identidad. Las asociaciones económicas omitidas se preservan y su eliminación exige permisos económicos además de preparación. No se proyectan campos de costo. El documento confirmado conserva las capturas y los movimientos enlazan las unidades permanentes.

### Valoración transaccional

En 4.3.C se retiró la condición temporal de TEST. El único flujo de confirmación llama a `prepareValuation` bajo los bloqueos de B para verificar moneda, saldos y valoraciones previas, después a `postPhysical` y finalmente a `applyValuation` antes de sellar el documento y auditar. Los bloqueos de producto serializan las operaciones globales entre bodegas. Se comprueban nuevamente cantidades físicas y económicas y estado de las unidades. La transacción revierte en conjunto. Una repetición autorizada recupera el documento confirmado sin ejecutar otra vez los cálculos.

- El [servicio económico](../src/server/services/inventory-cost.service.ts) usa las cuatro tablas de 4.3.A. `manageInventoryCosts` comparte sesión y transacción con el contrato físico. Las consultas requieren lectura económica. La captura añade gestión económica y preparación del documento. Las correcciones separadas requieren gestión económica y bloquean primero el producto y luego su valoración. El registro de auditoría documental solo contiene código y versión. Los detalles económicos permanecen en las consultas protegidas y en eventos económicos.
- En un borrador de entrada se puede aplicar un costo común con excepciones por selección. Una captura parcial conserva las selecciones omitidas. La reutilización expresa toma el costo de la última salida identificada. En un ajuste ordinario sin costo capturado se aplica el promedio completo disponible. La captura explícita PENDING permite dejarlo pendiente. En iniciales y reincorporaciones sin costo el estado es pendiente.
- PostgreSQL calcula con numeric y los contratos transportan cadenas. Para importes proporcionales no negativos se divide el numerador escalado a doce decimales añadiendo media unidad antes de truncar con div. Se evita redondear dos veces. El promedio de consulta nunca alimenta el siguiente movimiento. Cada traslado guarda dos fotografías del mismo importe sin alterar la valoración vigente.
- En una consolidación directa, COMPLETE documenta la cantidad e importe del componente pendiente con referencia al costo de entrada. Para identificar componentes y calidad se consideran las entradas del ciclo vigente desde el último agotamiento o ajuste económico integral, excluyendo traslados y componentes ya completados. Tras una salida indeterminada se exige RECONCILE para el saldo restante. No se imputa el importe conocido histórico a las unidades restantes. CORRECT y RECONCILE documentan la valoración vigente. La base desconocida e impacto nulo se distinguen del impacto calculable de cero. Las fotografías históricas no se actualizan.
- La consulta geográfica usa la proporción del importe global ordinario únicamente con cobertura completa. Para unidades serializadas filtra la ubicación actual y suma importes identificables. Se separan importe conocido, total determinado y cantidades pendientes. No se asignan componentes ordinarios pendientes a una ubicación por inferencia.

En fase 04, Inventarios será el único responsable de confirmar documentos y modificar existencias. Productos y Catálogos mantienen sus datos maestros y consultan las restricciones de inventario dentro de la misma transacción que los modifica. La ficha solo consume consultas. El servidor construye proyecciones físicas y económicas autorizadas para páginas, API y CSV. La ayuda explica las operaciones sin acceder a datos operativos.

Recepciones, fabricación y despachos invocarán el mismo núcleo al confirmar su propio hecho operativo, con referencia de origen y protección contra duplicados. Terceros identificará custodios. Finanzas e Indicadores consumirán historial y valoraciones con sus límites de completitud. Evitar escrituras paralelas de saldo, efectos comerciales implícitos y adaptadores para procesos aún sin implementar.

## Ambientes

DEV y TEST conservan sus identidades locales. PROD usa `green_time` en 127.0.0.1:5432. [La política de conexión](../src/server/deployment.ts) separa `green_time_prod_owner` de `green_time_prod_app`, valida URL antes de abrir y verifica base, usuario efectivo y de sesión, origen y privilegios al conectar. El pool espera a que termine onConnect antes de entregar cada nuevo cliente. Para PROD se exige GREEN_TIME_ENV explícito y ejecución en modo producción. Los comandos operativos están separados de Drizzle Kit y de los scripts de desarrollo. Véase [Despliegue](DESPLIEGUE.md).

Los documentos se conservarán en almacenamiento persistente y privado, fuera de `public/`, con acceso autorizado desde el servidor.

## Catálogo de permisos y sincronización

`src/constants/permissions.ts` define los códigos y metadatos. De la misma definición se derivan `permissionCatalog`, las referencias como `PERMISSIONS.USERS_CREATE`, el tipo `PermissionCode` y el predicado `isPermissionCode`. El conjunto esencial reutiliza las referencias. Reconocer un código no concede acceso.

`src/server/services/permission.service.ts` recibe Drizzle o una transacción. Bloquea la sincronización, compara metadatos por código, mantiene el rol protegido y añade las relaciones faltantes. Si se invoca dentro de otra transacción, la confirmación y la liberación del bloqueo corresponden a la transacción exterior.

`scripts/lib/local-db.ts` comparte el control de destino e identidad entre los dos entornos locales. `scripts/lib/test-db.ts` conserva la entrada limitada a TEST. `scripts/sync-permissions.ts` fija DEV y no acepta un destino seleccionable. El resto de comandos DEV mantiene su comportamiento. La inicialización verificada en DEV dejó 13 permisos y 13 vínculos con el único rol, `SYSTEM_ADMIN`. La inicialización interactiva del primer administrador se completó en C.2. C.3.1 confirmó los 31 registros y la conservación de los 27 originales.

La suite requiere TEST migrado y vacío. Las pruebas de sincronización usan transacciones reversibles, incluso al observar el bloqueo entre dos conexiones independientes. Ver las [decisiones de concurrencia y conservación](DECISIONES.md).

## Sesiones en el servidor

- `auth.config.ts` limita las vías nativas. Para iniciar sesión crea una instancia de uso transaccional con registro cerrado. Antes de la lectura nativa, el inicio bloquea al usuario y su credencial. El hook de emisión vuelve a comprobar el estado con el bloqueo ya adquirido. El inicio y el último acceso se confirman juntos.
- `session.ts` valida la sesión firmada y lee su vigencia y el estado de credenciales actual en PostgreSQL. Solo entrega el estado y, cuando procede, identificadores de usuario y sesión. Ante errores de infraestructura se interrumpe la operación y se conserva el error para el tratamiento del servidor.
- `session.service.ts` acepta una conexión o transacción para revocar por identificador. El cierre de sesión es independiente de la elegibilidad y devuelve las cabeceras de eliminación de cookies. Las rutas trasladan únicamente los Set-Cookie autorizados.

| Resultado de `getAccess` | Decisión |
| --- | --- |
| `UNAUTHENTICATED` | Falta una sesión válida o se alcanzó su caducidad. Solicitar autenticación. |
| `DENIED` | Sesión existente sin usuario activo o con temporal no vigente. Permitir salir. |
| `PASSWORD_CHANGE_REQUIRED` | Restringir al cambio obligatorio y a la salida. |
| `AUTHENTICATED` | Continuar a la comprobación de permisos. No concede permisos por sí mismo. |

El [registro de decisiones](DECISIONES.md) detalla la vigencia, la exclusión concurrente y sus límites.

## Autorización RBAC

`src/server/auth/authorization.ts` está protegido por `server-only`. En cada comprobación obtiene las cabeceras de la solicitud con `await headers()` y usa `getAccess`. La identidad procede de la sesión. El servicio reutilizable `authorization.service.ts` recibe las funciones de acceso y resolución para usar también transacciones verificadas de TEST sin importar DEV.

| Llamada de servidor | Requisito |
| --- | --- |
| `await requireAuthenticatedUser()` | Sesión con acceso normal, incluso sin roles |
| `await requirePermission(PERMISSIONS.USERS_READ)` | Un permiso específico |
| `await requireAllPermissions([PERMISSIONS.USERS_CREATE, PERMISSIONS.USERS_ASSIGN_ROLES])` | Todos los permisos |
| `await requireAnyPermission([PERMISSIONS.ROLES_READ, PERMISSIONS.USERS_READ])` | Al menos un permiso |

Cada función devuelve un `AuthorizedActor` con `userId`, `sessionId` y `permissions` de solo lectura. Para una operación empresarial con permisos exigidos, seleccionar una comprobación que cubra el requisito completo. El cierre de sesión y el cambio obligatorio se gestionan por separado.

`getEffectivePermissions(db, userId)` acepta Drizzle o una transacción. Una consulta une usuarios, asignaciones, roles activos, concesiones y permisos. Resuelve capacidades asociadas incluso si la identidad carece de acceso normal. Solo las funciones anteriores comprueban la sesión del actor. No conservar el resultado entre solicitudes.

`assertDelegablePermissions(actor.permissions, solicitados)` valida un subconjunto. `hasEssentialAdminPermissions(actor.permissions)` comprueba las diez capacidades. Ambas funciones son puras. Los servicios administrativos aplican las comprobaciones transaccionales descritas en las secciones de usuarios y roles.

## Aprovisionamiento transaccional

La operación interna de aprovisionamiento es `provisionUser(tx, input, temporaryPassword, env)` en `auth.config.ts`. Se mantiene junto a la configuración privada para no exportar un fabricante de instancias con registro abierto. Recibe una transacción Drizzle de node-postgres, el perfil estricto, la clave por separado y el entorno explícito. En TEST se inyectan la transacción del cliente verificado y `getTestAuthEnvironment()`. No se importa el pool DEV.

1. Validar con `provisionIdentitySchema` y derivar el nombre con `provisionUserSchema`. El contrato empresarial extiende el primero. Recortar nombres, correo, teléfono y cargo. Normalizar el correo a minúsculas. Solo teléfono y cargo son opcionales.
2. Comprobar ausencia previa y abrir un punto de guardado. La instancia privada ligada a la transacción llama a `signUpEmail`. El adaptador oficial con `transaction: true` anida su trabajo mediante otro punto de guardado. Liberarlo no confirma la transacción exterior.
3. Rechazar tokens o cookies de sesión. Comprobar por correo la identidad persistida, el UUID devuelto, el perfil, el estado inicial y una única cuenta asociada del proveedor `credential`. Verificar la contraseña con el verificador oficial de Better Auth. No escribir hashes directamente.
4. Devolver únicamente `id`, `firstName`, `lastName`, `email`, `phone`, `jobTitle` e `isActive: false`. Son los datos de referencia y perfil para las siguientes operaciones. El servicio llamador deberá propagar los errores y confirmar todo el alta antes de entregar una credencial.

`temporary-password.ts` genera la contraseña con 18 bytes criptográficos en base64url. La operación acepta la política general de 15 a 128 puntos de código y no altera la entrada. Solo el hash oficial usa NFKC. La cuenta queda con cambio obligatorio, correo sin verificar y fechas de último acceso y vencimiento nulas. Mientras permanezca inactiva no puede iniciar sesión.

## Infraestructura privada de credenciales

`src/server/auth/credentials.ts` exige una transacción Drizzle de node-postgres mediante tipos y comprobación en ejecución. Solo se importa desde servidor. El llamador aporta la identidad confiable y decide la autorización. No se importa la base global ni se confirma una transacción propia.

- `matchesCredential(tx, userId, candidate)` devuelve un booleano mediante el verificador oficial. La clave actual puede ser más corta que el mínimo de establecimiento. El máximo defensivo es el del inicio nativo, 256 unidades UTF-16.
- `changeCredential(tx, userId, current, next)` exige la clave vigente. `replaceCredential(tx, userId, next)` permite la sustitución privada sin conocerla. Ninguna devuelve datos. Ambas validan la candidata intacta con `passwordSchema` y rechazan la coincidencia con el hash actual, incluso por equivalencia NFKC.
- Se bloquea el usuario y se comprueba que exista exactamente una cuenta del proveedor `credential` para él, con `accountId` igual al UUID del usuario. El formato del hash de Node.js en 1.7.30 exige 32 dígitos hexadecimales de sal, dos puntos y 128 dígitos de clave. La comprobación de formato evita confundir una credencial dañada con una contraseña diferente. Sin la clave anterior solo se puede comprobar la estructura y ejecutar el verificador con la candidata. El UPDATE limita por UUID de cuenta, usuario, proveedor e identidad de cuenta y exige un único ID devuelto.
- Los fallos se propagan para revertir la operación exterior. No registrar parámetros SQL ni secretos. El módulo no modifica usuarios, vencimientos, roles, sesiones ni auditoría. Los servicios de cambio personal y restablecimiento integran estos efectos en una transacción.

### Concurrencia de autenticación

Better Auth 1.7.30 busca el correo en minúsculas, lee la cuenta y verifica la clave antes de crear la sesión. Esperar hasta el hook de creación permitía verificar una clave antigua y esperar después al escritor. Ahora `lockLoginIdentity(tx, email)` toma FOR UPDATE sobre usuario y credencial antes de llamar a `signInEmail`. Se compara el UUID autenticado con el bloqueado. Si el correo no existía, se conserva el trabajo nativo para credenciales inválidas y nunca se confirma un inicio sin identidad bloqueada. La instancia pública sigue sin permitir el inicio directo.

Con READ COMMITTED, los escritores y el inicio se coordinan por usuario hasta el fin de la transacción. El inicio ordinario usa la conexión raíz y devuelve encabezados tras el COMMIT junto con la actualización de `lastLoginAt`. Una llamada anidada de pruebas solo libera un punto de guardado. No publicar sus encabezados antes de confirmar la transacción exterior.

Para operaciones administrativas tomar primero el bloqueo asesor compartido. Después bloquear usuarios involucrados en orden estable, sus credenciales y finalmente las sesiones necesarias. Omitir las filas ajenas a la operación. El inicio no toma el bloqueo administrativo. La revocación global empieza por el usuario y la individual solo elimina la sesión. El cambio personal y el restablecimiento revalidan bajo bloqueo y revocan las sesiones del destinatario antes de confirmar.

La garantía de concurrencia depende de que todos los participantes respeten este orden de bloqueo. Mientras estén bloqueadas las filas del usuario y de la credencial, evitar operaciones externas o innecesarias. La sustitución privada por sí sola conserva las sesiones existentes. Ante cada actualización de Better Auth, revisar la validación estructural del hash.

En TEST, `credentials.test.ts` observa `pg_blocking_pids` con tres conexiones y tiempos acotados. Si el inicio confirma primero, el escritor que espera revoca su sesión. Si el escritor confirma primero, el inicio en espera lee la nueva credencial y rechaza la anterior. Otro usuario puede entrar en paralelo. Se verifican también dos cambios competidores, revocación tras ROLLBACK, visibilidad antes y después del COMMIT, y reversión conjunta ante fallo SQL. Las fixtures se eliminan por correo sintético y UUID en `finally` y se comprueban las diez tablas vacías.

## Cambio personal de contraseña

`src/server/services/password.service.ts` ofrece `changePassword(input)` únicamente en servidor. Obtiene los encabezados de Next.js y la conexión de la aplicación. `changePasswordWithDatabase(db, env, requestHeaders, input)` permite inyectar una conexión raíz y un entorno verificados en TEST. Rechaza transacciones Drizzle anidadas para no confundir la liberación de un punto de guardado con el COMMIT.

El esquema estricto acepta solo `currentPassword` y `newPassword`. La actual debe ser una cadena no vacía de hasta 256 unidades UTF-16. La nueva usa `passwordSchema` sin transformar la entrada. La confirmación corresponde al futuro formulario. La sesión determina al titular sin identificadores del cliente ni permisos RBAC adicionales.

Better Auth puede realizar escrituras al comprobar una sesión, incluida la eliminación de sesiones vencidas. Al definir los límites transaccionales de futuras operaciones, determinar qué efectos de esa comprobación deben revertirse si se rechaza la solicitud.

1. Abrir una transacción READ COMMITTED y consultar la sesión antes de bloquear. Si Better Auth elimina una sesión vencida durante la lectura, el rechazo revierte también esa eliminación. Se admiten AUTHENTICATED y PASSWORD_CHANGE_REQUIRED. La ausencia de sesión válida produce 401 y el acceso denegado, 403.
2. Bloquear usuario y credencial, luego todas sus sesiones por UUID en orden estable. El cambio personal no toma el bloqueo administrativo global. Revalidar la misma sesión y usuario con `getSessionAccess`. Conservar los metadatos bloqueados y los límites temporales originales.
3. Usar exclusivamente `changeCredential` para verificar la clave vigente, rechazar equivalencias y sustituir la credencial. Desactivar `mustChangePassword`, limpiar `temporaryPasswordExpiresAt` y actualizar `updatedBy` y `updatedAt` del titular. Conservar perfil, roles, verificación del correo, actividad y último acceso.
4. Revocar todas sus sesiones, incluida la solicitante, mediante `revokeUserSessions` dentro de la transacción exterior. Registrar solo `users.password-changed`, con actor igual al destinatario y los dos metadatos de credencial anteriores y posteriores. El vencimiento se representa en ISO UTC o como nulo. El cambio voluntario también genera evidencia aunque esos valores coincidan.
5. Antes de terminar, comprobar de nuevo la vigencia absoluta de la sesión y de la temporal original, incluso tras esperas al auditar. Un fallo anterior al envío del COMMIT revierte el conjunto. Si se pierde la conexión durante la confirmación, el resultado puede ser incierto. No reintentar automáticamente.
6. Solo después del COMMIT devolver `{ reauthenticationRequired: true }`. Las cookies anteriores pierden acceso y se exige un nuevo inicio de sesión. No se emiten cookies ni se convierte una sesión restringida en ordinaria. La ruta devuelve las expiraciones al navegador. Sigue pendiente el registro de eventos de seguridad fallidos.

En `password.test.ts`, el alta empresarial produce la temporal y los roles iniciales. Se comprueba el paso a una sesión ordinaria mediante nueva autenticación y la conservación de permisos. También se prueba un titular sin permisos. Tres conexiones TEST observan bloqueos mediante `pg_blocking_pids` en cambios simultáneos, revocación, inicio concurrente y vencimiento durante la auditoría. Fallos SQL inducidos solo en pruebas antes de actualizar el usuario, revocar, auditar o enviar COMMIT permiten contrastar la reversión desde otra conexión. La limpieza dirigida usa correos y UUID de las fixtures y verifica las diez tablas vacías.

## Restablecimiento administrativo de contraseña

`resetPassword({ userId })` en `password.service.ts` recibe exclusivamente el UUID del destinatario y lo normaliza a minúsculas. El servidor obtiene los encabezados y la conexión. `resetPasswordWithDatabase(db, env, requestHeaders, input)` permite inyectar TEST y rechaza transacciones anidadas. La sesión identifica al administrador. El procedimiento asistido debe comprobar por separado la identidad del solicitante antes de invocar el servicio.

1. Abrir una transacción raíz READ COMMITTED antes de consultar la sesión, pues Better Auth puede eliminar sesiones vencidas. Exigir AUTHENTICATED y `users.reset-password`. Prohibir el autorrestablecimiento.
2. Adquirir el bloqueo administrativo compartido con sincronización y alta. Buscar, sin bloquear el conjunto, usuarios activos distintos del destinatario con clave definitiva, vencimiento nulo y los diez permisos esenciales reunidos entre sus roles activos. Comprobar que existe exactamente una cuenta credential coherente y con hash del formato aprobado. Preferir al actor si satisface estas condiciones.
3. Bloquear por UUID ascendente dentro de cada grupo, primero los usuarios (actor, destinatario y como máximo un administrador adicional), después las credenciales del destinatario y del administrador seleccionado, finalmente la sesión del actor y todas las del destinatario. Las funciones de sustitución y revocación vuelven a consultar filas ya bloqueadas. El orden es compatible con el inicio y el cambio personal, que comienzan por su propio usuario sin solicitar el bloqueo administrativo.
4. Revalidar sesión, identidad, actividad y permiso del actor. Exigir otro usuario activo, con credencial íntegra. Admitir temporales vigentes, vencidas o sin fecha. La autoridad del actor debe abarcar todos los permisos efectivos reconocidos del destinatario, incluso para SYSTEM_ADMIN. Se ignoran roles inactivos y permisos obsoletos.
5. Volver a comprobar al administrador seleccionado bajo bloqueo, incluida la unión de permisos mediante `hasEssentialAdminPermissions`. Sin respaldo válido devolver conflicto y revertir. El destinatario se excluye porque su nueva clave será temporal. No se requiere sesión abierta del respaldo. La estructura del hash no demuestra que el titular conozca su clave.
6. Generar mediante `generateTemporaryPassword` una temporal de 24 caracteres base64url y 144 bits de entropía. Sustituir mediante `replaceCredential`. Fijar cambio obligatorio y vencimiento a 24 horas del instante de emisión del servidor, usado también como `updatedAt`. Registrar al actor en `updatedBy`. Conservar actividad, perfil, correo y verificación, roles, creación y último acceso.
7. Revocar solo las sesiones del destinatario y exigir una única evidencia `users.password-reset` con actor, destinatario y estados anterior y posterior de obligación y vencimiento (ISO UTC o nulo). Comprobar nuevamente los plazos de la sesión y de la temporal antes de terminar. El próximo acceso queda restringido hasta completar `changePassword`.

La garantía dura hasta el fin de la transacción. Las filas bloqueadas coordinan los cambios personales y el bloqueo asesor serializa a los escritores administrativos cooperantes. No se bloquean todas las cuentas. Los cambios de estado, permisos y asignaciones comprueban la capacidad administrativa resultante bajo el mismo protocolo. La recuperación extraordinaria sigue pendiente.

Un fallo previo al envío del COMMIT revierte el conjunto. Solo tras confirmar se devuelve `userId`, `temporaryPassword` y `temporaryPasswordExpiresAt` en ISO. La pérdida de conexión durante la confirmación puede dejar un resultado incierto. No reintentar automáticamente. Una temporal perdida tras confirmar no puede recuperarse del hash. La entrega al titular y la futura respuesta HTTP requieren canal seguro, `Cache-Control: no-store` y exclusión de registros y cachés.

En TEST se comprueba la recuperación desde una clave definitiva hasta una nueva autenticación ordinaria, pasando por una temporal y cambio obligatorio. Las pruebas usan tres conexiones, barreras y `pg_blocking_pids`. Dos restablecimientos válidos sobre el mismo destino pueden confirmarse sucesivamente y solo la última temporal funciona. También se comprueban la pérdida de autoridad o sesión, la espera de inicio, cambio y revocación, y la conservación de un administrador definitivo ante solicitudes concurrentes. Los fallos SQL inducidos en TEST antes de actualizar, revocar, auditar o enviar COMMIT se contrastan con el estado observado desde otra conexión. Las fixtures se limpian por identificadores propios y se verifican las diez tablas.

## Seguridad HTTP de autenticación

### Revisión de las versiones instaladas

En Better Auth 1.7.30, `api/to-auth-endpoints` ejecuta hooks y validaciones de endpoint. Invocar `auth.api` directamente omite el control de cuota del router y no garantiza sus defensas de origen y CSRF. El manejador HTTP aplica el limitador antes del resultado y comprueba origen o referente según método y cookies. Algunas defensas de formularios requieren un objeto Request. En TEST, con cookie y origen ajeno, se contrastaron la llamada directa sin contador y el manejador en memoria con rechazo contabilizado y posterior 429. Conservar las defensas nativas.

En `api/rate-limiter` la clave nativa combina IP y ruta con `|`. Una admisión actualiza `last_request` con el reloj de la aplicación aunque después falle la operación. El rechazo por cuota no renueva el plazo. El almacenamiento resuelve carreras de inserción mediante unicidad y relectura. El adaptador Drizzle 1.7.30 usa `incrementOne` con actualización condicional y retorno de fila. Comprueba vigencia y máximo, y condiciona el reinicio al valor temporal previo. Estas garantías por fila no cubren una ventana fija multidimensional con reloj posterior a las esperas.

### Secuencia HTTP en B.2

1. En mutaciones, exigir con `requireAuthOrigin` coincidencia exacta con el origen validado de BETTER_AUTH_URL. Rechazar origen ausente, ambiguo o externo y Fetch Metadata cross-site (403). Los encabezados de host y referente no sustituyen Origin. Sin CORS externo ni token CSRF adicional.
2. Crear un `createAuthLimiter` por solicitud con conexión raíz. Ejecutar `beforeRequest` antes del cuerpo y de resolver sesiones. Incluso una solicitud malformada consume presupuesto si supera esa etapa.
3. Cuando corresponda, `readAuthJson` admite application/json UTF-8 sin compresión (415 en otro caso). Lee hasta 8192 bytes con control por fragmento y cancela el exceso (413). Longitud inconsistente, lectura interrumpida, UTF-8 o JSON inválido producen 400. Validar después el contrato con Zod.
4. Usar `forIdentity` antes del trabajo empresarial. Para inicio, normalizar el correo sin consultar existencia. Para cambio, usar exclusivamente SessionAccess verificado por el servidor, AUTHENTICATED o PASSWORD_CHANGE_REQUIRED. Nunca deserializar esa identidad del cuerpo. Ambas etapas memorizan su promesa por solicitud.
5. Usar `authSuccess` y `authError` con no-store. Los métodos automáticos del framework quedan fuera de estos envoltorios.

| Operación | Global | IP confiable | Identidad | Ventana en segundos |
| --- | ---: | ---: | --- | ---: |
| sign-in | 100 | 30 | 5 por cuenta | 300 |
| change-password | 100 | 30 | 5 por usuario | 900 |
| session | 600 | 120 | — | 60 |
| sign-out | 120 | 30 | — | 60 |

La fuente de valores es `authLimits`. NextRequest ya no ofrece ip desde Next.js 15. El Route Handler no garantiza acceso al socket. Better Auth admite encabezados configurables y proxies confiables, pero la lista de encabezados actual está vacía. Una dirección local de desarrollo o una clave nativa de respaldo no acreditan la IP. Omitirla en DEV y por defecto en producción. TEST inyecta direcciones controladas. Exigir una fuente de servidor verificada que descarte encabezados del cliente antes de habilitarla. Canonizar IPv6 y unificar IPv4 mapeada con IPv4. Una IP suministrada inválida provoca 503. Las redes compartidas agregan usuarios y la rotación IPv6 puede eludir esta dimensión.

### Persistencia, concurrencia y mantenimiento

En `rate_limits`, la clave propia concatena `ggt:v1:`, operación, dimensión y HMAC-SHA-256 hexadecimal del dominio y valor. La clave derivada usa HMAC del secreto existente con el dominio `green-time/rate-limit/v1`. Compartir secreto entre instancias. Rotarlo separa los presupuestos y deja claves anteriores hasta su limpieza. Coordinar la rotación para evitar cuotas paralelas.

Cada etapa abre una transacción corta READ COMMITTED independiente. Un UPSERT bloquea la clave principal, luego se bloquea la IP existente. El bloqueo global por operación protege la primera inserción de IP. La identidad se trata aparte. Sin bloqueo administrativo ni trabajo empresarial bajo estos bloqueos. Se rechaza una transacción Drizzle como raíz. Un fallo de autenticación o rollback empresarial conserva los consumos confirmados.

Tras las esperas se consulta clock_timestamp() de PostgreSQL. La primera admisión fija count en 1 y last_request en el fin exclusivo en milisegundos Unix. Al alcanzar o superar ese instante empieza otra ventana. Las admisiones incrementan hasta el máximo sin mover el fin. Puede haber ráfagas entre ventanas. Si se agota el global no se consume ni crea IP. Si bloquea la IP se conserva el global admitido. Si bloquea la identidad se conserva la primera etapa. El 429 se genera tras confirmar, con Retry-After del mayor plazo bloqueado identificado en la etapa, redondeado hacia arriba en segundos, mínimo uno. Sin revelar la dimensión ni alterar usuarios. Un fallo de infraestructura devuelve 503 genérico sin alternativa en memoria. Antes de enviar COMMIT cabe revertir. Si se pierde la confirmación el resultado es incierto y no se reintenta automáticamente.

Al reiniciar una ventana, Better Auth puede purgar filas antiguas sin filtrar claves. El vencimiento propio futuro protege las vigentes con relojes sincronizados, como se comprobó en TEST. Vigilar desfase entre aplicación y PostgreSQL y revisar este contrato al actualizar Better Auth. Un reloj de aplicación muy adelantado podría purgar filas vigentes.

Antes de producción establecer pasadas periódicas de `cleanExpiredAuthLimits` y supervisar volumen y duración. Cada llamada examina hasta 100 filas propias por clave, con FOR UPDATE SKIP LOCKED. Solo elimina formatos propios vencidos tras adquirir los bloqueos. Continuar con el cursor hasta null y reiniciar en la siguiente pasada para recuperar filas omitidas. Las cuotas globales acotan altas por ventana. Sin mantenimiento efectivo se acumulan claves históricas. B.1 no instala tareas programadas.

### Contratos públicos de B.2

Cada archivo `src/app/api/auth/<operación>/route.ts` exporta un único método de aplicación. Next.js 16.5.2 ejecuta las cuatro rutas dinámicamente en Node.js. Leer los encabezados de la solicitud en GET evita prerenderizar con Cache Components. Sin exportaciones de caché ni handler nativo. Los éxitos usan `{ ok: true, data }` y los errores `{ ok: false, code, error, details? }`.

| Método y operación | Entrada | Resultado HTTP 200 |
| --- | --- | --- |
| POST sign-in | JSON estricto con email normalizado y password intacta de 1 a 256 unidades UTF-16 | `authenticated: true` tras confirmar sesión y lastLoginAt |
| GET session | Sin parámetros ni cuerpo. No requiere Origin, rechaza Sec-Fetch-Site cross-site | Estado actual y perfil mínimo solo con acceso ordinario |
| POST change-password | ChangePasswordInput estricto | `reauthenticationRequired: true` tras confirmar el cambio y la revocación total |
| POST sign-out | Sin parámetros. Se acepta flujo vacío y se cancela al detectar contenido | `authenticated: false` tras confirmar el cierre o en ausencia de sesión ordinariamente |

Los tres POST exigen origen exacto antes de cualquier consumo. En inicio, el servicio conserva los bloqueos de usuario y credencial y el trabajo criptográfico ante ausencia de cuenta. Solo el APIError 401 INVALID_EMAIL_OR_PASSWORD se traduce al rechazo uniforme por cuenta inexistente, contraseña incorrecta, inactividad o temporal inválida o vencida. Mantener separados los errores de validación, integridad e infraestructura.

GET proyecta únicamente status para UNAUTHENTICATED, DENIED y PASSWORD_CHANGE_REQUIRED. Para AUTHENTICATED consulta id, firstName, lastName y email, resuelve la unión de permisos reconocidos de roles activos y vuelve a comprobar la misma sesión y usuario. Una revocación posterior puede invalidar inmediatamente la respuesta. Los permisos son informativos. Cada operación reautoriza en servidor. En cambio personal la transacción compara la identidad y sesión contabilizadas y repite sus controles bajo bloqueo.

### Cookies y revocación

Better Auth 1.7.30 devuelve `response` y `headers` al solicitar returnHeaders. El servidor extrae las cookies con getSetCookie() de Node 24 y añade por separado solo nombres autorizados de authCookies mediante append(). El prefijo habitual es better-auth, precedido por __Secure- en HTTPS. session_token usa HttpOnly, SameSite=Lax, Path=/, sin Domain compartido, Secure según el origen y máximo de 86400 segundos sin renovación. session_data y dont_remember se incluyen en las expiraciones oficiales. La caché de cookies permanece desactivada.

En cambio personal se prepara la respuesta de expiración mediante signOut oficial sin token, antes del cambio, y solo se entrega tras el COMMIT. Si falla la entrega posterior, la cookie antigua sigue revocada en PostgreSQL. No asumir rollback ni reintentar automáticamente ante pérdida de confirmación. El cierre ordinario de Better Auth puede ocultar errores de borrado y devolver expiraciones. getSession puede ocultar o eliminar sesiones vencidas. Por eso session.service comprueba la ausencia del token firmado directamente con el adaptador, incluso para sesiones restringidas, inactivas o vencidas.

Solo tras 429 de cierre, DT-2.5.8.B-17 exige una cookie única con formato compatible y firma comprobada por verifySignedCookieValue de la dependencia directa `better-call` 1.4.9. getSessionCookie por sí sola no autentica. Una firma inválida no añade consultas de sesión ni claves. El token verificado alimenta una clave HMAC independiente. Se consumen hasta 30 admisiones globales y 3 por sesión en 60 s antes de leer la fila. Las repeticiones de firmas antiguas compiten por el mismo presupuesto agregado, incluso si cambian la codificación. Al saturar el global no se crean claves nuevas. Los intentos todavía cuestan comprobaciones de cuota. Evaluar contención global y límites de tiempo de recepción en despliegue.

La revocación excepcional bloquea únicamente la sesión presentada, comprueba vigencia absoluta y eliminación en la transacción y devuelve solo expiraciones y estado de cierre. Una sesión vencida o revocada conserva el 429. Una avería no habilita excepciones. La limpieza reconoce reserve y session. Revisar formato de token, API de firma, atributos y coexistencia de contadores al actualizar Better Auth.

### Verificación HTTPS en TEST

Tras compilar, `npm run test:http` inicia Next con un proceso hijo y un certificado efímero en memoria, sin publicar diagnósticos. El hijo valida la identidad PostgreSQL del pool que suministra a la aplicación antes de escuchar en loopback, asigna el origen al puerto efectivo y contrasta el entorno tras preparar Next. El cliente confía en ese certificado para cada solicitud y comprueba el contador TEST. Se descartan las salidas del hijo y se cierran conexiones y proceso. La limpieza dirigida usa las identidades sintéticas y claves de la prueba.

El administrador nace con credencial definitiva. Únicamente en TEST se prepara también el estado restringido autorizado. El recorrido incluye alta y restablecimiento privados, cambio obligatorio y voluntario, permisos y cierre. Next responde automáticamente 405 a métodos no admitidos, OPTIONS 204 y HEAD mediante GET. En `/api/auth/session` se verificó por HTTPS que HEAD comparte cuota y protección cross-site con GET, mantiene `no-store` y no prolonga la sesión. Las demás respuestas automáticas y 404 no garantizan el contrato JSON ni no-store de las rutas. La comprobación en Edge se documenta en el apartado de espacio privado.

## Inicialización única del primer administrador

`npm run admin:bootstrap` ejecuta `scripts/bootstrap-admin.ts` con Node, tsx y la condición `react-server`. No se debilita `server-only`. El comando fija DEV sin selector de destino. Lee de `.env.local` la configuración de conexión y Better Auth y rechaza producción y listas de secretos heredadas. La ruta de TEST exige el contexto del ejecutor de pruebas de Node y la conexión de `withTestDatabase`.

1. Exigir terminal interactiva de entrada y salida y ausencia de argumentos. Comprobar preliminarmente el destino y la disponibilidad con `withLocalDatabase`. Cerrar el cliente antes de solicitar información.
2. `scripts/lib/bootstrap-terminal.ts` usa modo crudo sin eco automático. Solicita nombres, apellidos, correo, teléfono y cargo opcionales, contraseña definitiva y repetición literal sin eco. Maneja retroceso por punto de código, cancelación y fin inesperado. Restaura el modo anterior antes de invocar el servicio. Exige la palabra exacta INICIALIZAR. No toma contraseñas de archivos, variables ni argumentos. Códigos de salida 0 para éxito, 130 para cancelación y 1 para fallo.
3. `bootstrapAdmin` valida el perfil estricto y `password` con la política Unicode existente. Rechaza transacciones externas. En la transacción raíz READ COMMITTED comprueba base, usuario efectivo y de sesión, direcciones locales, puerto 5432, esquema y search_path public. Toma el bloqueo administrativo compartido. Contrasta el historial con las migraciones locales, las columnas y su nulabilidad con Drizzle y los recuentos de restricciones e índices con la estructura aprobada. Revisar estos recuentos al evolucionar el esquema.
4. Rechazar cualquier usuario, cuenta, sesión, asignación de usuario, verificación de identidad o evidencia previa de inicialización. Exigir los permisos reconocidos con sus metadatos y todas sus concesiones en SYSTEM_ADMIN activo y protegido. No sincronizar ni reparar datos. Los códigos ajenos al catálogo no otorgan autoridad.
5. Aprovisionar con `provisionUser` y asignar solo el rol reservado. Como excepción exclusiva del primer administrador, activar con contraseña definitiva sin obligación de cambio ni vencimiento. Mantener correo sin verificar, último acceso nulo y `createdBy`, `updatedBy` y `assignedBy` nulos. Comprobar el estado persistido, la credencial única y la resolución de todos los permisos reconocidos. Registrar solo `system.admin-created`, con actor nulo y perfil permitido. No emitir sesión ni tokens.
6. Tras COMMIT devolver solo `userId`, `firstName`, `lastName`, `email` y `roleId`. La terminal muestra el identificador del usuario, nombre, correo y SYSTEM_ADMIN. Un fallo previo al envío del COMMIT revierte la operación. Si se pierde la confirmación, comprobar primero el estado persistido. No hay reintentos automáticos ni recuperación mediante este comando.

Las pruebas simulan la terminal con datos sintéticos. Oscar completó la inicialización real en una terminal interactiva de DEV. En TEST las pruebas utilizan conexiones independientes, fallos SQL inducidos y observación de bloqueos para contrastar la inicialización única, el inicio y cierre posteriores y el alta ordinaria. El comando operativo no se ejecuta contra DEV durante estas verificaciones.

## Servicio empresarial de alta

En `src/server/services/user.service.ts`, `createUser(input)` obtiene los encabezados de Next.js y la conexión de la aplicación solo al invocarse. El núcleo `createUserWithDatabase(db, env, requestHeaders, input)` recibe una conexión raíz libre de transacciones externas y rechaza transacciones Drizzle anidadas. Solo código de servidor puede proporcionar estas dependencias. TEST inyecta su propio cliente y entorno.

1. Validar el perfil estricto más `roleIds`, un arreglo no vacío de UUID únicos en minúsculas. Separar los roles del perfil. Rechazar campos adicionales, incluidos actor, permisos y contraseña. Dentro de la transacción READ COMMITTED exigir sesión habilitada y ambos permisos `users.create` y `users.assign-roles`. Un rechazo revierte también la posible eliminación de una sesión vencida por Better Auth.
2. Tomar `acquireAdministrationLock(tx)` de `administration-lock.ts`, después bloquear con FOR UPDATE al usuario actor y por último su sesión. Repetir la autenticación y el control RBAC en esa conexión y exigir la misma pareja usuario/sesión. Se aplican los límites y estados de acceso existentes.
3. Consultar de una vez los roles activos y sus concesiones. Exigir el conjunto exacto. La unión de códigos reconocidos debe ser subconjunto de los permisos actuales del actor, incluso para SYSTEM_ADMIN. El código reservado SYSTEM_ADMIN exige además `isSystem` y todos los permisos del catálogo de código, incluso si faltan concesiones persistidas. No se exige compartir rol. Un rol ordinario sin códigos vigentes es admisible.
4. Generar la temporal y aprovisionar la identidad inactiva. Insertar las asignaciones con fecha de PostgreSQL y `assignedBy` del actor. Contrastar el conjunto devuelto. Activar solo ese UUID inactivo con `createdBy` y `updatedBy` del actor, cambio obligatorio, correo sin verificar y último acceso nulo. La emisión es el instante de servidor usado como `updatedAt` al activar. Sumar las 24 horas de `temporaryPasswordLifetimeMs` para el vencimiento.
5. Registrar en la misma transacción `users.created` con perfil inicial inactivo, `users.roles-changed` de vacío a roles persistidos y `users.activated` de inactivo a activo. Las tres inserciones deben devolver identificador. Antes de confirmar, volver a verificar sesión, identidad, permisos conjuntos y autoridad delegable. El alta no necesita bloquear la credencial del actor, pues bloquea primero su usuario y luego su sesión. Un fallo de auditoría revierte el alta. Tras confirmar, la temporal vigente permite entrar solo en `PASSWORD_CHANGE_REQUIRED`.
6. Devolver tras el COMMIT únicamente `userId`, `firstName`, `lastName`, `email`, `roleIds`, `temporaryPassword` y `temporaryPasswordExpiresAt` en ISO. `POST /api/users` aplica límites de solicitudes y `Cache-Control: no-store`. Usar transporte seguro y evitar registrar la respuesta. Si se pierde tras confirmar, usar el restablecimiento autorizado. No recuperar la clave ni repetir automáticamente el alta.

Las pruebas verificaron la reversión ante fallos previos al envío del COMMIT. Si la conexión con PostgreSQL se pierde después de enviarlo y antes de recibir la confirmación, el resultado es incierto. La operación podría haberse confirmado. No se debe asumir una reversión ni repetir automáticamente el alta. La resolución de este escenario queda fuera de 2.5.6.

La sincronización comparte el bloqueo asesor transaccional del alta. Toda futura modificación de usuarios, asignaciones, roles o permisos y la inicialización del administrador deben adquirirlo antes de las lecturas definitivas y conservarlo hasta el COMMIT o ROLLBACK. La garantía de delegación depende de que todos los escritores respeten este protocolo. No esperar interacción humana ni servicios externos bajo bloqueo.

Las sesiones requieren además coordinación por fila. El inicio y la revocación global toman primero el usuario. La revocación individual elimina directamente la sesión. Si esta desapareció antes de bloquearla, el alta falla. Si ya se bloqueó, la eliminación espera al fin de la transacción.

## Auditoría transaccional

El catálogo de `src/constants/audit.constants.ts` distingue acciones ejecutadas de permisos para operar. `src/validators/audit.validation.ts` permite seleccionar atributos de instantáneas confiables con `selectAuditValues(action, before, after)`. Devuelve el par anterior y nuevo, o `null` si una edición o asignación no cambia. El selector descarta campos ajenos. El servicio `src/server/services/audit.service.ts` vuelve a validar estrictamente el registro, incluso si el llamador omite el selector. Rechaza atributos adicionales o combinaciones inválidas con un error interno sin valores de entrada.

### Contratos iniciales

Los identificadores de actor y entidad son UUID. Solo `system.admin-created` exige actor nulo. Todas las acciones de `roles` corresponden a `role`. Las demás corresponden a `user`. Los campos de texto opcionales se seleccionan únicamente cuando son relevantes.

| Acción | Valores anteriores | Valores nuevos |
| --- | --- | --- |
| `system.admin-created`, `users.created` | `null` | `firstName`, `lastName`, `isActive`. Opcionales `email`, `phone`, `jobTitle` |
| `users.updated` | Campos modificados de nombre, apellido, correo, teléfono o cargo | Los mismos campos con sus valores resultantes |
| `users.activated`, `roles.activated` | `isActive: false` | `isActive: true` |
| `users.deactivated`, `roles.deactivated` | `isActive: true` | `isActive: false` |
| `users.roles-changed` | `roleIds` anteriores | `roleIds` resultantes, UUID en minúsculas |
| `users.password-reset`, `users.password-changed` | Estado anterior o `null` si no corresponde | `mustChangePassword` y `temporaryPasswordExpiresAt` como fecha ISO UTC o `null` |
| `users.sessions-revoked` | `null` | `revokedCount`, entero no negativo |
| `roles.created` | `null` | `code`, `name`, `isActive` y opcionalmente `description` |
| `roles.updated` | Campos modificados entre `code`, `name` y `description` | Los mismos campos con sus valores resultantes |
| `roles.permissions-changed` | `permissionCodes` anteriores | `permissionCodes` resultantes, solo códigos reconocidos en ambos conjuntos |

Las listas se ordenan y deduplican. Para retirar todas las asignaciones se envía una lista vacía. En una edición se exigen las mismas claves seleccionadas a ambos lados. Omitir una clave no significa borrarla. `phone`, `jobTitle` y `description` admiten `null` y texto vacío. Las diferencias se calculan después de validar y normalizar los valores. No se almacenan campos iguales. Un cambio exitoso de contraseña puede conservar exactamente los mismos metadatos.

### Uso por un futuro servicio

Ejemplo dentro de la transacción que acaba de modificar el cargo. El actor procede de `requirePermission(PERMISSIONS.USERS_UPDATE)` y ambos valores proceden de la operación del servidor.

```ts
const action = AUDIT_ACTIONS.USERS_UPDATED;
const values = selectAuditValues(action, { jobTitle: before.jobTitle }, { jobTitle: updated.jobTitle });
if (values) {
  await recordAudit(tx, {
    actorId: actor.userId, action, entityType: AUDIT_ENTITY_TYPES.USER,
    entityId: updated.id, ...values,
  });
}
```

El resultado `recorded: false` identifica una edición o asignación sin diferencias. Con `recorded: true` se devuelven el UUID y el instante de inserción generado por PostgreSQL. El resultado aún depende de que el llamador confirme la transacción. No entregar éxito al cliente antes del COMMIT.

## Aislamiento de las pruebas de integración

DEV usa `green_time_dev` con `green_time_app` y conserva sus scripts y configuración de Drizzle Kit. TEST usa `green_time_test` con `green_time_test_app`. Ambos comparten los archivos versionados de `drizzle/` y mantienen historiales independientes.

Los scripts de comprobación y migración de TEST y las pruebas de `tests/integration/*.test.ts` usan `withTestDatabase` de `scripts/lib/test-db.ts`. La operación recibe el mismo cliente verificado. El ayudante espera su finalización y cierra la sesión incluso ante errores. Cada módulo debe usar ese cliente para sus consultas. Las pruebas de `tests/unit/` solo ejercitan las funciones puras con datos sintéticos cuando prueban estas protecciones.

Node.js y tsx ejecutan un archivo de integración por vez. Mantener las pruebas internas secuenciales hasta definir aislamiento. La suite requiere TEST migrado. `auth.test.ts` importa la fábrica sin inicializar DEV y usa la configuración exclusiva de TEST. Abre una transacción en el cliente verificado. Las operaciones del adaptador usan transacciones anidadas mediante puntos de guardado. Un fallo deliberado al finalizar, o cualquier excepción anterior, revierte exclusivamente la fixture, incluidas las filas auxiliares. Se contrastan los conteos antes y después. Solo la fixture activa una identidad con clave definitiva. Ver [comandos](../README.md).

La suite de integración activa la condición de Node.js `react-server` para importar el servicio protegido por `server-only`. En `audit.test.ts` dos clientes TEST verificados comprueban la visibilidad antes y después de un COMMIT real. La limpieza de la prueba elimina primero sus evidencias identificadas por UUID, actor y entidad y después su usuario por UUID y correo sintético. Se comprueba la ausencia de ambas clases de registros. Esta excepción solo existe en TEST.

En `provisioning.test.ts` dos conexiones independientes comprueban visibilidad, reversión, bloqueo controlado de inserción de credenciales y concurrencia. La limpieza identifica al usuario por el correo sintético único y su UUID, elimina su credencial antes del usuario y comprueba las diez tablas vacías. El generador se prueba en un proceso aislado con `react-server` para no alterar las condiciones de las pruebas unitarias de Next.js.

En `user.test.ts` tres clientes verificados observan esperas mediante `pg_blocking_pids` con tiempo acotado. Un bloqueo de tabla en TEST detiene la auditoría para verificar invisibilidad y revocación concurrente. Un intermediario exclusivo de pruebas sustituye el envío de una sentencia elegida por una división por cero real en PostgreSQL, incluso antes de enviar COMMIT. La conexión independiente contrasta el estado anterior y posterior. Con las tablas inicialmente vacías, la limpieza en `finally` usa correos sintéticos, UUID y códigos del catálogo de prueba y verifica las diez tablas.

La verificación general (`npm run verify`) encadena los scripts de pruebas unitarias, lint, tipos y compilación. La verificación de integración (`npm run verify:integration`) encadena la comprobación de TEST y su suite. Cada prueba vuelve a validar su sesión. npm ejecuta los pasos en orden y se detiene ante un fallo. Las migraciones permanecen separadas de ambas verificaciones.

## Acceso público en /login · 2.6.3.B y 2.6.4.B

La página y `AuthShell` siguen en servidor. `LoginAccess` inicia una consulta tras el montaje, también en recargas. La microtarea inicial descarta el montaje de comprobación de Strict Mode. Se aprobó separar la coordinación en `login-flow.ts` para aislar las transiciones de la presentación y comprobar las operaciones concurrentes y respuestas tardías sin navegador. Cada instancia tiene su propio coordinador. Un único `AbortController` activo bloquea operaciones concurrentes antes de actualizar React. Al desmontar, cancela la petición y descarta resultados tardíos. No hay sondeo, caché de identidad ni proveedor global.

`src/services/auth.service.ts` usa fetch relativo con modo y credenciales del mismo origen, `cache: "no-store"`, sin seguir redirecciones. Se aprobaron el rechazo de redirecciones y un tiempo máximo inicial de 20 segundos por solicitud. Agotar el plazo o interrumpir la espera del cliente no demuestra que la transacción se haya cancelado o revertido en el servidor. Solo acepta JSON, sobres estrictos y éxito HTTP 200. Valida con Zod el discriminante y los campos antes de usarlos. El navegador administra las cookies HttpOnly.

| Operación | Contrato y transición |
| --- | --- |
| `GET /api/auth/session` | Sin cuerpo. Solo AUTHENTICATED incluye el perfil público y permisos únicos reconocidos por `isPermissionCode`. La vista conserva únicamente el estado. |
| `POST /api/auth/sign-in` | Solo correo y contraseña validados en JSON. Tras `authenticated: true` se mantiene el bloqueo hasta consultar la sesión. |
| `POST /api/auth/sign-out` | Sin cuerpo. Tanto en sesión normal como restringida, solo `authenticated: false` permite volver directamente al formulario. |
| `POST /api/auth/change-password` | Solo `currentPassword` y `newPassword` literales. Se exige `ok: true` con `data` que contenga exclusivamente `reauthenticationRequired: true`. |

Se contrasta cada código con `ERROR_STATUS`. Se traducen localmente 400, 401, 403, 413, 415, 429, 500 y 503. En el inicio solo los detalles de validación de email y password reciben mensajes de campo locales. No se presentan textos arbitrarios ni datos de excepciones. Para 429 se admiten segundos enteros o fecha HTTP válida, incluidas formas históricas. Si la cabecera falta o no es válida se mantiene el mensaje general.

Ante un POST de resultado incierto (transporte, tiempo agotado, error del servidor o respuesta incoherente), un cierre fallido o una consulta fallida, el usuario puede consultar de nuevo únicamente con GET. No se repite el POST. Una consulta posterior al inicio fallida no implica rechazo de credenciales. Tras perder la respuesta de cierre, UNAUTHENTICATED permite volver al formulario sin atribuir éxito al POST y DENIED no prueba revocación. La validación y la autorización definitivas corresponden al servidor.

### Cambio obligatorio en el cliente

`SessionStatus` monta `ChangePasswordForm` únicamente tras confirmar PASSWORD_CHANGE_REQUIRED. `LoginAccess` delega en el coordinador existente. CHANGING_PASSWORD es una operación local dentro de ese estado. El mismo bloqueo impide solapar cambios, consultas y cierres. La concurrencia entre clientes sigue protegida por las transacciones del servidor.

No se presentan campos antes de hidratar. Se conserva `method="dialog"` fuera de un diálogo y se ejecuta `preventDefault()` antes de validar. Se restituyen los atributos `name` de las dos contraseñas del contrato para identificar los controles. La confirmación no tiene nombre ni sale del formulario. Se conservan los atributos de autocompletado. El servicio construye el JSON mediante una lista explícita de dos campos, sin serializar el formulario.

| Resultado | Datos y transición |
| --- | --- |
| Error local | Conservar los tres campos. |
| 400 VALIDATION_ERROR con detalles exclusivos de un campo reconocido | Si es `currentPassword`, borrar solo la actual. Si es `newPassword`, conservar los tres campos para corrección. |
| 400 ambiguo u otro rechazo sin campo identificable | Borrar todo. La actual incorrecta y la nueva criptográficamente equivalente producen el mismo código sin detalles. Nunca interpretar textos para distinguirlas. |
| 429 RATE_LIMIT_EXCEEDED | Borrar todo y bloquear el cambio hasta vencer el plazo válido de Retry-After. El cierre sigue disponible. |
| 401 UNAUTHORIZED o 403 FORBIDDEN | Borrar todo y volver al inicio con aviso de sesión inválida o de acceso denegado, respectivamente. |
| Cambio confirmado | Borrar todo y solicitar nueva autenticación con aviso de éxito transitorio. |
| Resultado incierto | Borrar todo y ofrecer solo la consulta explícita de sesión. |
| Cierre | Borrar todo antes de solicitar el cierre. |

**Tratamiento aprobado en 2.6.4.B.** En TEST, una contraseña actual incorrecta y una nueva criptográficamente equivalente a la actual produjeron el mismo `400 VALIDATION_ERROR` sin detalles diferenciadores. En ambos casos se borran los tres campos, se restablece su visibilidad oculta y se muestra una orientación general. Se conserva el contrato HTTP vigente sin interpretar los mensajes textuales del servidor. Para estos dos rechazos, la limpieza selectiva de la tabla se comprobó únicamente con respuestas simuladas que identificaban el campo.

Al limpiar un control se restablece su visibilidad oculta. Las contraseñas quedan en los controles locales y en la operación que las necesita. No se guardan en el estado global, navegación o almacenamiento persistente.

En recuperación, un GET fallido mantiene la opción de consultar. UNAUTHENTICATED muestra un aviso neutral y PASSWORD_CHANGE_REQUIRED devuelve el formulario vacío con aviso de incertidumbre. AUTHENTICATED y DENIED siguen el tratamiento normal. La consulta describe la sesión observada en ese instante. No prueba el resultado de un cambio anterior, que aún podría estar procesándose.

## Espacio privado · 2.6.5 y 2.6.6

Tras confirmar AUTHENTICATED, `/login` reemplaza la entrada de navegación por `/home`. La página `src/app/(private)/home/page.tsx` valida cada solicitud en el servidor. Aplica la cuota de sesión y reutiliza `sessionProfile` dentro de Suspense. La parte prerenderizada solo muestra el estado de verificación. Una sesión ausente, denegada o restringida vuelve a `/login` para recibir el tratamiento existente. Un error de verificación ofrece una nueva consulta sin contenido privado.

Cada página privada llama a `requirePrivatePage` con su ruta fija antes de leer o mostrar datos privados. Este control de servidor reutiliza la cuota y `sessionProfile` para obtener la sesión y los permisos efectivos. Las sesiones sin acceso ordinario vuelven a `/login`. Para una sesión normal, `authorizePage` rechaza mediante `notFound()` tanto las rutas sin regla como las que requieren un permiso desconocido o ausente. No se infiere autorización por el nombre del rol.

`privateRoutes` en `src/server/auth/page-access.ts` registra solo destinos implementados. Cada entrada exige indicar un permiso del catálogo o `null` para acceso con sesión normal, como en `/home`. El servidor aplica la misma regla para filtrar el menú de escritorio y móvil. `PrivateLayout` recibe el nombre, el contenido autorizado y enlaces con ruta y etiqueta, sin la lista de permisos. Las operaciones siguen comprobando su propia autorización en el servidor.

El cierre utiliza `signOut` y vuelve a `/login` tras la confirmación. Si falla, se oculta el espacio privado y se ofrece consultar la sesión sin repetir el cierre. Al restaurar una página desde la caché de navegación del navegador se fuerza una recarga para volver a validar la sesión.

Se amplió el caso HTTPS existente para revisar la entrega de HTML de `/home` con sesión normal, ausente y restringida, y la directiva `no-store`. En Edge aislado con TEST se comprobaron también la denegación, el cierre efectivo, el acceso directo tras salir, el plegado de la barra y la navegación móvil con Escape y retorno del foco.

**Comprobación complementaria de 2.6.8.** Con la compilación que incluye la protección de 2.6.6, Edge aislado en HTTPS local y una identidad sintética de TEST, el acceso anónimo a `/home` volvió a `/login`. Tras autenticarse, el navegador registró la cookie con HttpOnly, Secure, SameSite=Lax, alcance `/` y vencimiento a 24 horas. No fue visible en `document.cookie`. La recarga mantuvo el vencimiento y la opción activa. El cierre eliminó la cookie y un nuevo acceso directo volvió a `/login`. TEST terminó vacío. Se verificaron los atributos almacenados y la eliminación al salir, sin esperar 24 horas ni simular navegación entre sitios.

## Gestión de usuarios

En 2.7, `/admin/users` y el enlace Administración / Usuarios requieren `users.read`. El listado consulta PostgreSQL por nombre o correo con una pausa de 350 ms, estado y rol. La búsqueda es literal y sin distinción de mayúsculas. La paginación de 20 filas ordena por nombre e identificador. La lectura usa una instantánea consistente y excluye credenciales y sesiones.

`POST /api/users` utiliza JSON estricto con la operación en `action`, origen exacto, límite de cuerpo y respuestas `no-store`. La búsqueda también va en el cuerpo para evitar incluir datos personales en la URL. Los contadores PostgreSQL se separan por operación mediante HMAC. Se reutiliza el límite global de consulta de sesión para listar y el global de cambio personal para cada escritura, sin consumir los contadores de autenticación.

| Acción | Autorización y efecto |
| --- | --- |
| list | `users.read`. Incluye las asignaciones y opciones de filtro. |
| create | `users.create` y `users.assign-roles`. Reutiliza el alta transaccional. |
| update | `users.update`. Perfil limitado a nombres, apellidos, correo, teléfono y cargo. Cambiar el correo elimina su verificación. |
| status | `users.change-status`. Activar exige credencial coherente y rol activo. Inactivar conserva la cuenta y revoca sus sesiones. |
| roles | `users.assign-roles`. Conserva asignaciones sin cambios, admite retirar roles y solo añade roles activos delegables. |
| revoke | `users.revoke-sessions`. Revoca todas las sesiones y audita la cantidad. |
| reset | `users.reset-password`. Reutiliza la recuperación asistida tras verificar externamente la identidad. |

El servidor comprueba cada permiso y la autoridad sobre el destinatario. Las nuevas escrituras usan el bloqueo administrativo compartido y revalidan al actor bajo bloqueo. Los cambios de estado y asignaciones evalúan la capacidad administrativa resultante, incluida la vigencia y consistencia de la credencial. La auditoría se confirma en la misma transacción. El alta y el restablecimiento muestran la temporal una sola vez tras confirmar la transacción. Debe entregarse por un canal seguro. Si se pierde la respuesta, comprobar el resultado antes de solicitar otra emisión.

La prueba selectiva `node --import tsx --test tests/http/users.test.ts` invoca los manejadores en TEST migrado y vacío, sin otros escritores. Incluye paginación, denegación de autoescalamiento, auditoría, revocación y bajas simultáneas. Usa la limpieza dirigida de la infraestructura HTTP.

## Gestión de roles y permisos

En 2.7, `/admin/roles` y su enlace requieren `roles.read`. El listado incluye los permisos reconocidos asignados, busca por código o nombre y pagina de 20 en 20. El catálogo completo requiere `permissions.read` y procede del código. El código del rol queda fijo al crearlo. El nombre y la descripción son editables.

`POST /api/roles` valida cada operación y exige su permiso específico. Asignar permisos, incluso durante el alta, requiere consultar el catálogo y tener `roles.assign-permissions`. La transacción revalida al actor bajo el bloqueo administrativo, protege SYSTEM_ADMIN y comprueba la autoridad sobre los permisos anteriores, los propuestos y los efectivos de los destinatarios afectados. Antes de confirmar cambios de estado o permisos, comprueba que queda un administrador disponible. La auditoría se confirma o revierte con la operación.

La prueba selectiva `node --import tsx --test tests/http/roles.test.ts` requiere TEST migrado y vacío, sin otros escritores. Incluye dos desactivaciones concurrentes, retirada de capacidad administrativa, autoescalamiento y reversión de auditoría.

## Criterio de integridad de DEV tras 2.6.3.B

Mantener el aislamiento estricto entre DEV y TEST. Ejecutar las pruebas automatizadas exclusivamente en TEST. Comparar la huella completa de DEV mediante consultas de solo lectura antes y después de cada intervención con posible impacto en los datos o el aislamiento. En cierres exclusivamente documentales sin operaciones sobre los entornos, reutilizar la evidencia histórica según la [metodología de implementación](ROADMAP.md#metodología-de-implementación). Si la huella difiere, comparar por tabla y localizar los registros y atributos afectados.

Exigir la conservación exacta de información empresarial, usuarios, credenciales, roles, permisos y auditoría salvo operaciones expresamente autorizadas. Investigar y justificar por separado cada variación operativa de sesiones y contadores. No restaurar artificialmente datos operativos para reproducir una huella histórica. La aceptación del caso documentado en [2.6.3.B](DECISIONES.md) no concede permiso para escribir en DEV.

## Fase 03

Diseño para implementar por actividad, siguiendo el [modelo](MODELO_DATOS.md#fase-03) y los [recorridos aprobados](DISENO_VISUAL.md#fase-03). Mantener el monolito modular. Incorporar modelos en src/server/models y exportarlos desde src/server/db/schema.ts cuando corresponda a cada entrega.

### Páginas, servicios y contratos

- Registrar en privateRoutes las entradas disponibles de Gestión operativa. Proteger en el servidor /catalogs y /catalogs/[catalog] con catalogs.read, /products y /products/[id] con products.read. Resolver el grupo y la ficha contra su entrada protegida, sin confiar en el menú. Usar una lista cerrada de grupos (units-of-measure, product-categories, warehouses, supplier-categories, currencies, expense-categories). Las ubicaciones se gestionan dentro de la bodega.
- Componer en src/app/(private) las páginas con PrivateLayout y componentes de src/components/catalogs y src/components/products. Reutilizar controles de Usuarios y Roles. Separar listado, alta y formularios por pestaña. Los clientes de src/services consumen los contratos HTTP sin acceder a Drizzle.
- Seguir el patrón POST de /api/roles en /api/catalogs y /api/products. Separar /api/products/boms y /api/products/files para sus ciclos propios. Usar origen validado, sesión ordinaria, límites por operación, errores comunes y respuestas privadas no-store. Validar en src/validators con uniones discriminadas Zod estrictas por acción y catálogo. Nunca aceptar nombres de tabla, SQL, actor ni campos de auditoría del cliente.
- En src/server/services, catalog.service y product.service coordinan autorización, validación de relaciones, escritura y auditoría. Separar product-file.service y product-bom.service por sus requisitos transaccionales. Compartir las funciones pequeñas de consulta y validación necesarias. Cada comando actualiza exclusivamente su sección. Usar UUID para relaciones y verificar de nuevo cada selección al guardar.
- Listar con filtros parametrizados, búsqueda literal y orden estable. Exportar mediante POST /api/products/export con products.read y los mismos filtros y campos autorizados del listado completo, sin limitarse a la página visible. Generar CSV UTF-8 con escape de comillas, delimitadores y saltos de línea, y neutralizar fórmulas en celdas de texto. Diferir importación.

### Autorización y auditoría

Ampliar src/constants/permissions.ts y sincronizar explícitamente con el mecanismo existente a medida que se habiliten las operaciones. Al completar la fase, SYSTEM_ADMIN tendrá los 13 permisos nuevos además de los 13 iniciales. Conservar las capacidades esenciales de administración y los roles configurables. Verificar permisos efectivos en cada solicitud y revalidarlos dentro de la transacción de escritura después de adquirir los bloqueos. Denegar por defecto.

| Permiso | Alcance exclusivo de la operación |
| --- | --- |
| catalogs.read | Consultar los seis grupos y sus ubicaciones |
| catalogs.create | Crear registros, incluida la ubicación General automática |
| catalogs.update | Editar datos, código, superior y configuración de moneda base |
| catalogs.change-status | Activar o inactivar registros |
| products.read | Consultar ficha, listados, selectores de producto, imágenes, documentos, versiones y CSV |
| products.create | Alta básica con código inicial y capacidades |
| products.update | Editar datos generales, capacidades, mínimo y especificaciones |
| products.change-status | Activar o inactivar la referencia |
| products.change-code | Sustituir el código vigente de una referencia existente |
| products.manage-prices | Establecer, modificar o retirar el precio junto con moneda e impuestos |
| products.manage-files | Adjuntar, retirar y elegir imagen principal |
| products.manage-boms | Crear, copiar y editar borradores y sus componentes |
| products.publish-boms | Publicar un borrador existente y archivar automáticamente la versión anterior |

Cada escritura requiere conjuntamente el permiso de lectura del dominio y el de la acción. Publicar solo acepta el identificador del borrador, sin editarlo. El alta y la actualización general rechazan campos ajenos, incluso anidados. El servidor determina el estado inicial. Rechazar solicitudes mixtas que intenten modificar estado, precio, código u otros datos protegidos fuera del contrato correspondiente.

Con products.read, resolver etiquetas vinculadas y las opciones mínimas necesarias para la ficha mediante proyecciones del servicio de productos (id, código, nombre y datos de unidad o moneda requeridos). Ofrecer componentes desde la lectura de productos. No exponer la administración de catálogos ni exigir catalogs.read para diligenciar productos. Validar la relación y su vigencia en la operación, conservando la visualización histórica.

Extender audit.constants y audit.validation con acciones y campos permitidos por entidad. Llamar a recordAudit en la misma transacción con actor del servidor, UUID, acción y diferencias relevantes de catálogos, ubicaciones, moneda base, referencias, códigos, estados, capacidades, mínimos, precios, especificaciones, adjuntos, borradores, publicación y archivo de versión. Vincular detalles a su cabecera. Registrar solo metadatos necesarios de los archivos, sin contenido ni rutas privadas. Revertir al fallar la auditoría. Excluir consultas y búsquedas.

### Implementación de 3.3

La ruta opcional `/catalogs/[[...group]]` protege tanto el índice como cada grupo con requirePrivatePage y rechaza rutas desconocidas. El cliente consulta `POST /api/catalogs` mediante las acciones list, create, update, status y base. Las ubicaciones exigen warehouseId y no admiten traslado implícito. Las categorías incluyen la proyección mínima del árbol para reconstruir rutas y excluir descendientes. Los listados usan una instantánea repetible y paginan de 20 en 20.

Las escrituras comparten el bloqueo administrativo con RBAC y el inicializador. El servicio revalida la sesión y los permisos bajo bloqueo y registra cada cambio con recordAudit dentro de la transacción. La acción técnica catalogs.initialized admite actor nulo. Las demás acciones de catálogo identifican al usuario. El cambio de base registra las dos monedas afectadas.

### Inicialización de catálogos

En 3.3, [el script de inicialización](../scripts/init-catalogs.ts) es explícito e idempotente, separado de migraciones, arranque y sincronización de permisos. Reutilizar la comprobación de identidad y aislamiento del destino. No ampliar los comandos DEV para operar en producción. Para PROD usar exclusivamente el [procedimiento operativo](DESPLIEGUE.md).

Usar una transacción bajo el bloqueo de moneda base. Cargar por código unidades habituales (unidad, kilogramo, gramo, metro, centímetro, milímetro, metro cuadrado, metro cúbico, litro y hora) con símbolo, magnitud y fraccionamiento explícitos, y COP, USD y EUR con metadatos ISO. Aplicar COP solo como base inicial configurable. Conservar UUID, ediciones y base ya elegida. Omitir coincidencias, informar conflictos semánticos sin sobrescribir ni duplicar registros y auditar solo altas o cambios efectivos con origen técnico identificable. Excluir datos empresariales ficticios.

### Implementación de 3.4

La ruta `/products/[[...path]]` sirve el listado y la ficha por UUID. Solo se presenta General. Tanto esta entrada como Catálogos y Administración usan requirePrivatePage bajo Suspense. El helper espera `io()` de next/cache antes de leer encabezados y evaluar sesión, límites, hora y permisos en la petición.

`POST /api/products` valida contratos estrictos para list, detail, create, update, code y status. La consulta entrega las etiquetas de categorías y unidades necesarias con products.read. Para altas y nuevas selecciones se exige vigencia. Una relación inactiva existente sigue visible. Al editar se conservan relaciones sin cambios. Cada escritura exige también su permiso específico. Se revalida la sesión bajo bloqueo y se audita en la transacción. La actualización general incluye las capacidades y excluye código y estado. La reserva y el cambio de código siguen el [modelo de productos](MODELO_DATOS.md#34--referencias-y-códigos).

La búsqueda literal incluye reservas históricas sin duplicar resultados. Las capacidades seleccionadas se exigen conjuntamente. `POST /api/products/export` aplica los mismos filtros y permiso de consulta a todo el resultado, sin paginación. Genera CSV UTF-8 con comillas duplicadas, campos entrecomillados y prefijo de texto para posibles fórmulas. Mantener la exportación sencilla en memoria mientras el volumen lo permita.

### Archivos privados

La actividad 3.5 usa `POST /api/products/information` con contratos estrictos independientes para mínimo, precio, alta o edición de especificación, eliminación de especificación, selección de principal y retirada de archivo. El servicio bloquea la referencia, verifica la pertenencia de cada detalle y exige lectura y el permiso específico. Las secciones no aceptan campos de otras operaciones.

**Almacenamiento.** [Configuración local](../README.md#ficha-y-archivos-privados). Las funciones de src/server/storage aceptan un identificador físico UUID generado en el servidor. Se comprueba la ruta real, se rechazan enlaces simbólicos y no se permite almacenar dentro del proyecto. PROD exige una raíz privada fija existente y credenciales de ejecución verificadas. DEV y TEST conservan subdirectorios independientes y rechazan la raíz operativa. El servidor HTTPS de pruebas establece `GREEN_TIME_HTTP_TEST=1` después de validar su conexión porque el proceso hijo no hereda el contexto de `node:test`. El almacenamiento exige además la identidad exacta de la base y el usuario TEST. La prueba de persistencia utiliza una raíz temporal exclusiva para los dos procesos sucesivos.

1. `POST /api/products/files?productId=…` exige origen, sesión, lectura y gestión antes de consumir el flujo binario. Se recibe un archivo por petición, nombre original codificado en X-File-Name y MIME en Content-Type. Se cuentan los bytes reales del temporal incluso sin Content-Length. Los límites son 10 × 1024² bytes por imagen y 25 × 1024² por PDF. Se contrastan extensión, tipo y contenido. Sharp verifica JPEG, PNG y WebP con un máximo de 40 millones de píxeles. En PDF se comprueban cabecera, objetos, posición de referencias y final. Esta comprobación básica no detecta todo contenido malicioso.
2. Reautorizar al confirmar, insertar metadatos y auditoría, enlazar temporal y destino sin sobrescribir y retirar el temporal antes del COMMIT. Si falla tras la promoción, comprobar la clave desde otra consulta antes de retirar el archivo. Ante incertidumbre conservar el binario para conciliación.
3. `GET /api/products/files/[id]?productId=…` exige sesión, lectura y asociación a la referencia. Responde con no-store, nosniff y contenido restringido al mismo origen. Los PDF se descargan. Las imágenes admiten vista, descarga y miniatura WebP generada al solicitarla. Cambiar la principal bloquea el producto y sustituye la marca en una sola transacción.
4. Retirar primero los metadatos con auditoría y eliminar el binario tras confirmar. Una interrupción o un fallo de disco puede dejar temporales o binarios huérfanos. No se publican al quedar sin asociación.

**Respaldo y restauración conjunta**

1. Detener escrituras y esperar a que terminen las cargas. Copiar la base PostgreSQL completa y la raíz privada del mismo entorno como un solo conjunto identificado por fecha, entorno y migración. Proteger ambos con los mismos controles de acceso y retención. Nunca mezclar datos operativos con DEV o TEST.
2. Restaurar ambos componentes del mismo punto en un destino aislado y autorizado. Verificar identidad, permisos de la carpeta e historial de migraciones antes de habilitar acceso.
3. Con las escrituras aún detenidas, comparar `product_files.storage_key` y `size_bytes` con los nombres físicos y tamaños. Recuperar faltantes desde la copia correspondiente. Separar temporales .part y archivos sin fila, verificar que no hay operaciones pendientes y solicitar autorización antes de eliminarlos. Revisar avisos de conciliación tras errores.
4. Probar lectura autorizada de una imagen, su miniatura y un PDF, además del rechazo anónimo. Reabrir las escrituras solo tras reconciliar el conjunto. Ensayar este procedimiento antes del despliegue operativo.

### Composiciones de productos

`POST /api/products/boms` exige `products.read`. El servidor separa la consulta de versiones, la administración de borradores y la publicación. Al publicar se releen las referencias y cantidades, se comprueba el grafo vigente sustituyendo las aristas del producto por sus componentes propuestos y se congelan las unidades de cabecera y detalle. El archivado anterior, la publicación y su auditoría se confirman juntos. Ver [modelo de composición](MODELO_DATOS.md#36--composición-teórica).

### Ayuda integrada

La ruta privada opcional `/help/[[...slug]]` verifica primero la sesión normal con la política de `/help`. Admite el índice o un solo artículo conocido. La ayuda general contiene únicamente explicaciones aptas para cualquier usuario, sin consultar datos de negocio ni conceder acceso a operaciones. No enlazar operaciones sin comprobar su autorización. Durante el cambio obligatorio de contraseña solo se reutilizan los textos pertinentes en el propio formulario.

[El contenido](../src/content/help) conserva los grupos generales y añade cinco grupos temáticos de Inventarios. Las pantallas de Inventarios reutilizan el mismo contenido mediante el panel contextual, que se monta fuera del formulario y no lo reemplaza. Las guías explican permisos y criterios económicos con ejemplos ficticios. Los datos económicos operativos siguen protegidos por las rutas y servicios existentes. Cada entrada tiene como clave un slug estable en inglés y como identidad permanente un código GT seguido de guion y tres cifras. Los apartados ordenados alimentan el artículo, el panel y los textos breves. La búsqueda local exige todos los términos normalizados y da prioridad al título y después a palabras clave. Las relaciones apuntan a slugs. Las fuentes funcionales se conservan como metadatos internos. Una futura herramienta consultiva podrá leer artículos y apartados por identidad y procedencia. No hay integración con modelos ni ejecución de acciones.

**Mantenimiento**

1. Contrastar la decisión o regla vigente con la pantalla real. Actualizar el artículo correspondiente o añadir uno al grupo adecuado, sin cambiar ni reciclar identificadores o slugs. Si se crea un grupo, incorporarlo en `index.ts`.
2. Completar `id`, `group`, `title`, `summary`, `keywords`, `sources`, `related` y `sections`. Incluir criterios de elección, procedimientos y errores útiles. Identificar reglas, sugerencias y ejemplos ficticios. Evitar jerga interna, datos privados y promesas de funciones futuras. Enlazar el artículo desde otro tema accesible.
3. Vincular la guía con `<Help topic="composition" />` y el texto breve con `<Help hint={["composition", "Cantidad de salida"]} />` o la misma propiedad en `FormField`. Usar una sección breve con título único dentro del artículo. TypeScript comprueba cada pareja.
4. Ejecutar `node --import tsx --test tests/unit/help.test.ts tests/unit/page-access.test.ts` y verificar tipos. Al modificar la interacción, comprobar foco, cierre, conservación del formulario y ancho móvil. Aplicar las [decisiones de ayuda](DECISIONES.md#37--sistema-de-ayuda-integrado).

### Verificación incremental

En TEST priorizar cambios simultáneos de superior y base monetaria, inicialización repetida, colisiones de códigos, denegación de campos protegidos, archivos inválidos y fallos entre disco y transacción, publicación concurrente con ciclos y conservación de versiones. Probar cada riesgo en su entrega. Para comprobar persistencia después de compilar, ejecutar `node --import tsx --test tests/http/persistence.test.ts` en exclusiva con TEST vacío. El ensayo inicia dos procesos sucesivos, conserva la sesión, compara los originales descargados y exige el mismo BUILD_ID. Antes de operar con datos reales ensayar restauración y satisfacer los controles de producción de fase 02.
