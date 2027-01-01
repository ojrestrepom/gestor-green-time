# Registro de decisiones técnicas

## Aprobadas

| Área | Decisión |
| --- | --- |
| Aplicación | Next.js con App Router y TypeScript estricto |
| Persistencia | PostgreSQL como base de datos y Drizzle como ORM |
| Validación | Zod para validar entradas |
| Organización | Monolito modular con separación de responsabilidades |
| Idioma | Inglés en el código y español en la interfaz y la documentación |
| Evolución del esquema | Migraciones versionadas y revisadas antes de aplicarse |
| Inventario | Gestión de existencias mediante movimientos trazables |

### Administración y seguridad · Actividad 2.2.2

Tras la evaluación 2.2.1 se aprobó integrar `better-auth@1.7.30` y `@better-auth/drizzle-adapter@1.7.30` con versiones exactas. La integración sigue pendiente de pruebas. Quedan fuera de la primera etapa el plugin administrativo, OAuth, Redis y los servicios de correo.

- **Identidad.** Autenticación por correo y contraseña. La instancia pública mantiene el registro deshabilitado permanentemente. Solo operaciones autorizadas del servidor pueden crear cuentas mediante una instancia privada sin handler HTTP, con `autoSignIn` desactivado. Ambas comparten configuración base, esquema y políticas de seguridad.
- **Autorización.** Green Time mantiene su propio RBAC. Los roles se configuran en el aplicativo y los permisos se definen en código y se sincronizan con PostgreSQL. Cada usuario puede tener varios roles. Sus permisos efectivos son la unión de los permisos de sus roles activos asignados, limitada a los que reconoce el código vigente.
- **Aprovisionamiento.** Crear la cuenta inactiva y activarla únicamente tras completar credenciales, roles y auditoría. Comprobar la identidad y la persistencia efectiva antes de declarar el alta exitosa, incluso ante un correo existente. Usar el flujo oficial sin escribir credenciales directamente.
- **Contraseñas y correo.** Exigir entre 15 y 128 caracteres y aplicar el hash oficial de Better Auth. Exigir el cambio de contraseña inicial. La verificación del correo es opcional en esta etapa. Solo una verificación real permite marcar `emailVerified` como verdadero.
- **Sesiones.** Persistir en PostgreSQL y permitir sesiones simultáneas. Aplicar un máximo absoluto de 24 horas desde la emisión, sin renovación automática ni caché de sesión en cookies. Usar cookies `HttpOnly` y exigir `Secure` y HTTPS en producción.
- **Limitación de solicitudes.** Persistir los contadores en PostgreSQL. Aplicar las políticas de B.1 en las futuras rutas que invoquen `auth.api` directamente.

- **Ciclo de acceso.** El cambio inicial y el posterior a un restablecimiento administrativo son obligatorios. Las claves temporales vencen en un máximo de 24 horas desde su emisión. Validar también su vigencia en solicitudes protegidas. Limitar el acceso al cambio o cierre de sesión, limpiar el vencimiento al completar el cambio y exigir nueva autenticación. Revocar todas las sesiones tras cambio, restablecimiento o inactivación. El restablecimiento será administrativo, con identidad verificada y entrega segura sin correo.
- **Integridad.** Conservar una identidad única sin borrado físico ordinario. Comprobar actividad, estado de contraseña y permisos por solicitud, sin cachés compartidas de datos privados. Proteger los roles esenciales y el último administrador efectivo incluso bajo concurrencia. Aplicar las [reglas de delegación y auditoría](REGLAS_NEGOCIO.md) sobre el [modelo aprobado](MODELO_DATOS.md).
- **Primer administrador.** La inicialización se implementó en `scripts/bootstrap-admin.ts` mediante `npm run admin:bootstrap`. Usar un script independiente e interactivo con entrada oculta, sin contraseñas predeterminadas ni secretos en argumentos. Garantizar identidad, credencial, rol, asignación y auditoría consistentes. Impedir altas iniciales simultáneas o repetidas. La recuperación extraordinaria debe diseñarse y probarse por separado antes de producción.

#### Antecedentes sustituidos

La evaluación estática 2.2.1 fue favorable. No demostró una integración en ejecución. Esta decisión sustituye las propuestas anteriores.

| Propuesta anterior | Decisión vigente |
| --- | --- |
| Mínimo de 12 caracteres | Mínimo de 15 y máximo de 128 |
| Ocho tablas de identidad y RBAC | Diez al incluir `rate_limits` y `audit_logs` |
| Limitador inicial en memoria | Contadores persistentes en PostgreSQL |
| Una instancia con registro bloqueado para todas las altas | Dos instancias. En 1.7.30 `disableSignUp` también bloquea `signUpEmail` en servidor. La vía privada usa el aprovisionamiento oficial sin exponer registro HTTP. |

#### Pruebas de integración pendientes

1. Comprobar que el registro público permanece cerrado y el alta privada conserva la sesión del administrador. Probar correos duplicados y reintentos concurrentes.
2. Verificar que Better Auth y Drizzle comparten una transacción que revierte el alta ante fallos en credenciales, roles o auditoría. Solo si las pruebas descartan esa vía, aplicar un proceso recuperable e idempotente que mantenga la cuenta incompleta inactiva y permita reanudarla sin duplicados.
3. Confirmar la expiración absoluta con actividad continua, la coexistencia de sesiones y la persistencia de los límites entre reinicios. Verificar los controles aplicados a cada vía de acceso.

4. Tras instalar, comprobar resolución real de dependencias y ejecutar `npm audit` y `npm audit --omit=dev`. Mantener separado el seguimiento de esbuild.
5. Contrastar la salida del generador con el modelo lógico, los nombres físicos y lógicos, UUID, TIMESTAMPTZ y la posible unicidad de proveedor y cuenta. Verificar el esquema real del limitador y su concurrencia, expiración y limpieza.
6. Probar revocación efectiva en varias sesiones, vencimiento de temporales con sesión vigente y bloqueo de endpoints propios y nativos durante el cambio obligatorio. Verificar caché, precarga y navegación de Next.js al cerrar sesión o cambiar de usuario.
7. Probar scripts independientes con tsx en Windows y PowerShell, cancelación y cierre del pool, exclusión concurrente del alta inicial y conservación del último administrador frente a cambios simultáneos. Acordar el conjunto de permisos que acredita capacidad administrativa y ensayar la recuperación extraordinaria.

### Instalación y configuración inicial · Actividad 2.3.1

Se instalaron exactamente `better-auth@1.7.30` y `@better-auth/drizzle-adapter@1.7.30` con npm 11.9.0 y Node.js 24.14.0. Comparten Drizzle ORM 0.45.4 y una sola copia del adaptador. El lockfile conserva las versiones anteriores. npm advirtió sobre las dependencias pares de los plugins de ESLint import, jsx-a11y y react. No se forzó la resolución.

| Auditoría | Antes | Después |
| --- | --- | --- |
| `npm audit` | 4 moderadas | 4 moderadas |
| `npm audit --omit=dev` | 0 | 4 moderadas |

**Cambio de alcance de la deuda de esbuild.** Better Auth declara Drizzle Kit como dependencia par opcional. npm lo incluye ahora en el árbol sin desarrollo. Los mismos cuatro avisos corresponden a `drizzle-kit`, `@esbuild-kit/esm-loader`, `@esbuild-kit/core-utils` y `esbuild`. Esta clasificación no demuestra que se ejecute el servidor de desarrollo vulnerable. Revisar el artefacto de producción y una resolución compatible antes del despliegue. No se aplicaron correcciones automáticas.

**Opciones contrastadas con los tipos y el código de 1.7.30.** Correo y contraseña con hash nativo, 15 a 128 caracteres y sin exigencia de correo verificado. Registro deshabilitado por defecto, sin inicio automático en el alta. El modo privado solo prepara opciones. El adaptador PostgreSQL usa pluralización, UUID y transacciones. La sesión persiste en base de datos, admite simultaneidad y combina `expiresIn` de 86 400 segundos con `disableSessionRefresh` para impedir renovación por actividad. Sin caché de sesión en cookies. Se solicita revocación en el restablecimiento nativo.

**Seguridad y límites.** Origen explícito, CSRF y validación de origen activos, cookies HttpOnly y Secure bajo HTTPS obligatorio en producción. Sin confianza en cabeceras de proxy. El limitador está habilitado con almacenamiento en base de datos. Con `ipAddressHeaders: []` puede compartir un contador por ruta entre clientes. B.2 protege explícitamente las llamadas a `auth.api` y aplica límites por cuenta. La dimensión IP queda desactivada hasta verificar su fuente.

Al cierre de 2.3.1 el esquema permanecía vacío. No hay instancias operativas ni endpoints. Activar transacciones en el adaptador no prueba atomicidad con el RBAC. Siguen pendientes el contraste del esquema en 2.3.2 y las pruebas funcionales de 2.2.2, incluidos aprovisionamiento, revocación y vencimiento efectivo. Ninguna regla se considera implementada por configurar opciones.

### Generación y revisión del esquema · Actividad 2.3.2

El CLI oficial temporal `auth@1.7.30` generó una referencia Drizzle, sin instalar dependencias permanentes. Comando ejecutado desde la raíz:

```powershell
npx.cmd --yes auth@1.7.30 generate --config ./gt-auth-generator.ts --output ./gt-auth-reference.ts --yes
```

Los dos archivos eran temporales. Para repetir el contraste, preparar una entrada aislada sin handler que exporte `auth` con el adaptador PostgreSQL de Drizzle, pluralización, UUID, credenciales locales sin registro público, `getUserFields("public")`, sesiones y limitador en base de datos. La referencia no requiere servir solicitudes ni conectarse a PostgreSQL. El aviso de URL base ausente se limitó a la generación. La configuración de ejecución sigue exigiendo origen y secreto válidos.

- El [diccionario](MODELO_DATOS.md) recoge las cinco tablas oficiales y las cinco propias. La comparación estática de columnas, nulabilidad, valores iniciales, claves e índices y la inspección del adaptador en ambos modos no detectaron incompatibilidades. Se adaptaron instantes a TIMESTAMPTZ y se conservó el BIGINT en milisegundos del limitador.
- El esquema central suministra las diez tablas a Drizzle. Se tiparon las autorreferencias para evitar inferencia circular. El modo público no admite escritura de campos adicionales. El privado admite nombres, teléfono y cargo. Los dos reservan los atributos administrativos al servidor. La protección de campos nativos como name y email requiere además controles de las futuras operaciones.
- El CLI no exige UNIQUE sobre proveedor y cuenta. Se mantiene fuera del modelo hasta probarlo con persistencia. Los CHECK de correo y nombre requieren pruebas de altas, edición y normalización, incluidas diferencias de idioma y espacios. Probar además valores predeterminados, actualización de fechas, cascadas, restricciones, revocación, concurrencia y limpieza del limitador. La auditoría de solo inserción y la protección del último administrador requieren servicios y privilegios.
- No se generaron migraciones. Siguen abiertas las pruebas funcionales y la deuda de esbuild de 2.3.1.

### Primera migración de administración · Actividad 2.3.3.A

Tras aprobar los modelos y su compatibilidad estática en 2.3.2, se ejecutó `npm run db:generate -- --name=initial_administration` con Drizzle Kit 0.31.11, Drizzle ORM 0.45.4 y la configuración existente. Se generaron [0000_initial_administration.sql](../drizzle/0000_initial_administration.sql), el [snapshot inicial](../drizzle/meta/0000_snapshot.json) y el [historial local](../drizzle/meta/_journal.json). Los tres archivos deben versionarse juntos. En la intervención A solo se generaron archivos.

- **Generación (A).** PostgreSQL 18.3 en desarrollo, esquema public vacío y sin historial de migraciones. Las 78 columnas coinciden con el diccionario (53 obligatorias y 25 opcionales). El SQL crea 10 tablas con 10 PK, dos de ellas compuestas, 4 restricciones UNIQUE y 2 CHECK. Después añade 13 FK y 7 índices explícitos. No hay operaciones de datos, privilegios, extensiones ni triggers.
- **Contraste estático.** La sección de tablas del snapshot coincide con la representación de los diez modelos de Drizzle Kit. El historial local de formato 7 tiene una única entrada de índice 0. `drizzle-kit check` finalizó correctamente. Los 21 valores DEFAULT de PostgreSQL no incluyen los mecanismos de actualización de Drizzle. En particular, `accounts.updated_at` y `sessions.updated_at` son obligatorios sin DEFAULT SQL.
- **Revisión (B).** El responsable del proyecto revisó y aprobó la generación, el SQL y los metadatos antes de la ejecución.
- **Ejecución (C).** El responsable ejecutó manualmente `npm run db:migrate` en desarrollo. Verificó el resultado en PostgreSQL y comprobó las diez tablas vacías mediante `npm run db:studio` en [Drizzle Studio](https://local.drizzle.studio). Los resultados fueron aprobados.
- **Entorno.** El responsable confirmó que los dos validadores de Better Auth pasan tras guardar los cambios pendientes de `.env.local`. El incidente anterior queda resuelto sin modificar la configuración. Se mantiene el seguimiento de esbuild de 2.3.1.

### Cierre de la actividad 2.3.3

La comprobación independiente de solo lectura en PostgreSQL 18.3 confirmó `green_time_dev`, usuario y propietario `green_time_app`, `search_path` igual a `"$user", public`, esquema actual `public` y privilegio CREATE. Se verificaron [10 tablas, 78 columnas, 21 índices y cero filas empresariales](MODELO_DATOS.md). No se volvió a ejecutar la migración.

El único registro de `drizzle.__drizzle_migrations` tiene ID 1. Su hash coincide con el SHA-256 del SQL local, `9fc86d41b61320966790138b31b89f38cb64499c0f73827e7af09fc6288240f4`. El valor `created_at` es `1797461058709`, igual a `when` de la entrada local de índice 0 con etiqueta `0000_initial_administration`.

Para las siguientes migraciones se conserva la separación entre generación, revisión y aprobación, ejecución autorizada y comprobación de catálogo e historial según el [procedimiento del proyecto](../README.md). Conservar juntos el SQL aprobado y sus metadatos sin reescribir los archivos ya aplicados.

Al cierre de 2.3.3 quedaban pendientes la integración funcional de Better Auth con PostgreSQL, las actualizaciones de `updated_at` por Drizzle, las pruebas de correo normalizado y nombre coherente, la posible unicidad de `accounts(provider_id, account_id)`, el aprovisionamiento transaccional, la persistencia y concurrencia del limitador, la inmutabilidad de auditoría y el RBAC con protección del último administrador. Se conserva la deuda de esbuild.

### Infraestructura transversal · Actividad 2.4

Decisiones aprobadas para las [API JSON propias](CONVENCIONES.md). El 17 de diciembre de 2026, el responsable del proyecto revisó y aprobó la implementación de las actividades 2.4.1 a 2.4.4, las decisiones técnicas adicionales y los resultados de las 40 pruebas unitarias. Se cierra la actividad 2.4.

Se mantiene el seguimiento de `esbuild`, de la API `unstable_rethrow` y de los tres paquetes que npm identificó como `extraneous` (`@emnapi/runtime`, `@img/sharp-wasm32` y `tslib`).

1. Representar errores controlados mediante `AppError`.
2. Usar la unión discriminada `ApiResponse<T>`.
3. Expresar los detalles de validación mediante `field` y `message`.
4. Devolver HTTP 400 ante errores Zod.
5. Incluir `data: null` en éxitos sin datos.
6. Clasificar errores PostgreSQL por SQLSTATE.
7. Restringir los diagnósticos internos para impedir la divulgación de datos sensibles.
8. Concentrar las funciones HTTP en `src/server/api/`.
9. Ejecutar pruebas unitarias con Node.js Test Runner y tsx.
10. Incorporar validadores y códigos específicos con cada módulo.

Se usa la API estándar Request/Response, sin endpoints. Se separa la lectura del análisis JSON. La traducción de errores de pg exige la clase del controlador y examina hasta ocho causas, con detección de ciclos. El límite también protege la propagación de señales de Next.js mediante `unstable_rethrow` de su versión 16.5.2. Revisar esta API inestable cuando se actualice Next.js. No se agregó logging ni se escriben errores técnicos en auditoría.

**Longitud Unicode.** La discrepancia entre Zod y Better Auth se resolvió en DT-2.5.1.C-03.

## Pendientes

- **Diseño de dominio.** El modelo físico de Inventarios quedó aprobado en 4.2. El método operativo se resolvió en 4.1, según el [diseño funcional](../DISENO_FUNCIONAL_INVENTARIOS.md), dentro de los [principios de arquitectura](ARQUITECTURA.md).
- **Dependencias de desarrollo.** Dar seguimiento al aviso moderado [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) de `esbuild` 0.18.20, dependencia transitiva de Drizzle Kit a través de `@esbuild-kit/esm-loader` y `@esbuild-kit/core-utils`. La auditoría de producción registrada como antecedente reportó cero vulnerabilidades. Evaluar la compatibilidad de la actualización y repetir la auditoría antes de cerrar el seguimiento. No ejecutar `npm audit fix --force` sin evaluación previa.

### Infraestructura de integración · 2.5.1.B

Se aprobó dividir 2.5 en ocho intervenciones, separar la base de pruebas, asignarle un usuario propio, separar las suites unitarias y de integración y posponer tanto el primer administrador como los endpoints de autenticación.

En 2.5.1.A el responsable creó y verificó manualmente `green_time_test` con su propietario `green_time_test_app` sin privilegios administrativos especiales. Confirmó el bloqueo mutuo de conexiones con DEV y el estado inicial vacío, sin historial. La base preexistente `green_time` queda excluida.

- Con NODE_ENV=test, @next/env prioriza process.env, luego .env.test.local, .env.test y .env. Omite .env.local. Para eliminar respaldos y precedencia heredada usamos node:util.parseEnv exclusivamente sobre .env.test.local sin modificar process.env.
- Se acepta solo postgres o postgresql con contraseña explícita, localhost, puerto 5432, base y usuario de TEST. Se construye el cliente con campos explícitos y se rechazan parámetros de URL. La sesión fija search_path en public para el SQL sin calificar. Se comprueban la base, ambos usuarios, el esquema activo y la ruta efectiva configurada antes de entregar el cliente.
- El migrador oficial de drizzle-orm/node-postgres usa ese cliente y el journal compartido. Compara las marcas temporales con el último registro en drizzle.__drizzle_migrations para omitir migraciones ya aplicadas en ejecuciones sucesivas. No detecta por sí solo modificaciones del SQL ya aplicado. Mantener inmutables los archivos versionados.

**Cierre aprobado de 2.5.1.B.** El responsable corrigió los archivos locales y aplicó la migración inicial en TEST. Una segunda ejecución manual no duplicó el registro. DEV y TEST mantienen una migración con SHA-256 `9fc86d41b61320966790138b31b89f38cb64499c0f73827e7af09fc6288240f4` y `created_at` igual a `1797461058709`. Se confirmaron en TEST 10 tablas vacías, 78 columnas, 10 PK, 13 FK, 4 UNIQUE, 2 CHECK y 21 índices. La aprobación incluye 57 pruebas unitarias y una de integración satisfactorias, sin fallos ni omisiones.

**Mejora pendiente.** Durante la configuración, `.env.local` llegó a apuntar a TEST. Proteger la identidad de destino de los comandos de desarrollo, especialmente `db:migrate`, antes de operar y en la misma sesión que ejecutará la operación. Las verificaciones consolidadas no sustituyen esta protección.

### Integración funcional de Better Auth · 2.5.1.C

- **DT-2.5.1.C-01 · Configuración compartida.** Dos instancias de Better Auth 1.7.30 usan las mismas tablas, políticas y adaptador Drizzle. Solo la privada permite registro, sin inicio automático. El alta deriva el nombre, normaliza el correo y preserva los valores iniciales de inactividad y cambio obligatorio. Ante duplicados, comprobar la persistencia porque la biblioteca puede devolver una identidad sintética.
- **DT-2.5.1.C-02 · Aislamiento.** Inyectar la transacción del cliente TEST comprobado y los valores explícitos de `.env.test.local`. Rechazar una lista de rotación heredada que pueda prevalecer sobre el secreto. Revertir los datos sintéticos y comprobar los conteos de usuarios, cuentas, sesiones, verificaciones y límites. La [arquitectura](ARQUITECTURA.md) describe el aislamiento.
- **DT-2.5.1.C-03 · Contraseñas.** El hook oficial previo usa `passwordSchema` sobre la entrada intacta en alta, establecimiento, cambio y restablecimiento. Se exigen 15 a 128 puntos de código. El límite interno de 256 unidades UTF-16 admite 128 caracteres suplementarios. Zod rechaza cualquier exceso de puntos de código. El responsable autorizó NFKC exclusivamente dentro del hash oficial scrypt y su verificación. Por ello dos representaciones equivalentes bajo NFKC pueden autenticar la misma credencial. Revisar los hooks al incorporar nuevas rutas o actualizar Better Auth.
- **DT-2.5.1.C-04 · Exposición diferida.** Se utiliza solo la API programática. Se posponen los endpoints hasta 2.5.8. La autenticación nativa no aplica por sí sola las reglas empresariales de acceso.

En TEST se verificaron INT-AUTH-001 a 012, los ocho límites ASCII y Unicode y las vías alternativas de establecimiento y restablecimiento. Se recuperó la sesión persistida y se comprobó la reversión ante fallo. Quedan fuera de esta prueba la concurrencia, el limitador HTTP y el alta empresarial con roles y auditoría.

### Gestión de sesiones · 2.5.2

- **DT-2.5.2-01 · Dos controles.** El hook oficial anterior a la creación de sesión consulta y bloquea la fila del usuario en la transacción de inicio. La inactividad y las temporales sin vigencia comprobable producen el mismo rechazo que las credenciales incorrectas. En cada uso se verifica la cookie con Better Auth y se consulta la sesión unida al usuario. Un fallo de infraestructura se propaga e impide conceder acceso.
- **DT-2.5.2-02 · Duración absoluta.** PostgreSQL conserva sesiones simultáneas con caducidad máxima de 24 horas. Se exige tanto la vigencia almacenada como el tope desde la creación. Sin renovación por actividad. En Better Auth 1.7.30 ambas variantes de `rememberMe` duran como máximo un día en la base. Con `false` la cookie es de sesión del navegador.
- **DT-2.5.2-03 · Revocación.** Drizzle elimina por UUID de sesión o usuario para aceptar una transacción del llamador sin depender de la cookie de un administrador ni manejar tokens. Sin almacenamiento secundario ni caché de cookies, Better Auth deja de reconocer la sesión eliminada. La revocación global bloquea la misma fila de usuario que el inicio. El cierre actual usa Better Auth y comprueba que la cookie anterior ya no recupera una sesión. Las operaciones internas carecen de autorización administrativa implícita.
- **DT-2.5.2-04 · Restricción.** Si hay cambio obligatorio, solo una temporal con vencimiento futuro permite autenticación restringida. El titular puede consultar el estado, cambiar la contraseña mediante el servicio personal y salir. Los hooks permiten únicamente las operaciones previstas para cada instancia y bloquean incluso cambios nativos de contraseña con entradas válidas. Cerrar sesión sigue disponible tras perder acceso.
- **DT-2.5.2-05 · Sin caché compartida.** Ni las sesiones ni las decisiones de acceso se reutilizan entre solicitudes. La decisión refleja la lectura actual. No bloquea cambios posteriores durante una operación empresarial. Las operaciones sensibles deberán coordinar su propia comprobación transaccional.
- **DT-2.5.2-06 · Último acceso.** Se ejecuta el inicio oficial con un adaptador ligado a la transacción Drizzle. Tras el éxito se actualiza `lastLoginAt`, se vuelve a comprobar la elegibilidad y solo al confirmar se entregan las cabeceras. Un error revierte ambas escrituras. Se probó la reversión conjunta en TEST. La entrega efectiva de la cookie al navegador queda fuera de la transacción.

Las pruebas secuenciales cubren el límite absoluto, los cambios de estado y la revocación entre usuarios. No demuestran todas las intercalaciones concurrentes. Revocar sesiones no impide por sí solo un nuevo inicio posterior. La futura inactivación deberá cambiar el estado y revocar en la misma transacción. La equivalencia NFKC se verificó con dos representaciones válidas y una contraseña diferente, sin normalización adicional.

### Catálogo de permisos y rol administrador · 2.5.3

- **DT-2.5.3-01 · Fuente de autoridad.** El código define 13 permisos en los módulos técnicos `users`, `roles` y `permissions`. Los nombres y descripciones pueden evolucionar sin cambiar la identidad del permiso.
- **DT-2.5.3-02 · Transacción e idempotencia.** Antes de leer el catálogo se adquiere `pg_advisory_xact_lock(1196708436, 253)`. Esta clave común serializa sincronizaciones cooperantes en la misma base, incluso desde procesos distintos. Usar el aislamiento predeterminado READ COMMITTED para leer el estado confirmado tras la espera. El bloqueo no impide escrituras ajenas al protocolo. Solo se insertan filas faltantes y se corrigen metadatos distintos. En TEST se compararon versiones físicas de filas y se observó la espera en PostgreSQL entre dos conexiones que revirtieron sus cambios.
- **DT-2.5.3-03 · Obsolescencia.** Informar códigos desconocidos y conservar registros y vínculos, incluso los del administrador. No reutilizar sus códigos con otra semántica. Desde 2.5.4 se excluyen de la resolución efectiva.
- **DT-2.5.3-04 · Rol reservado.** Crear únicamente `SYSTEM_ADMIN` y completar sus permisos reconocidos. Mantener UUID y asignaciones. Si es del sistema, restaurar nombre, descripción y actividad. Si es configurable, abortar y revertir incluso los cambios previos del catálogo para impedir escalamiento. Queda pendiente la protección ante modificaciones administrativas ordinarias.
- **DT-2.5.3-05 · Capacidad administrativa.** Las diez capacidades de `ESSENTIAL_ADMIN_PERMISSIONS` pueden provenir de la unión de varios roles activos. RN-ADM-019 deberá considerar permisos efectivos, estado de usuario, credenciales y concurrencia. El código del rol por sí solo no acredita esa capacidad.
- **DT-2.5.3-06 · Ejecución explícita.** El [comando DEV](../README.md) usa un destino fijo, sin variables heredadas de conexión y con verificación antes de escribir. La prueba del servicio en TEST no inicializa DEV. Se mantiene pendiente la protección de los comandos DEV anteriores.

**Cierre de 2.5.3.** El responsable aprobó la implementación técnica y ejecutó manualmente la sincronización autorizada en DEV. Se insertaron los 13 permisos, se creó `SYSTEM_ADMIN` y se le asignaron los 13 permisos. La comprobación de solo lectura confirmó la coincidencia exacta de códigos, metadatos, atributos y asignaciones, sin permisos obsoletos, usuarios ni vínculos en `user_roles`. TEST permaneció vacío. Ambos entornos conservaron la estructura y el historial de migraciones.

### Autorización RBAC · 2.5.4

- **DT-2.5.4-01 · Resolución.** Una consulta con JOIN y DISTINCT obtiene la unión de roles activos. Se filtra mediante `isPermissionCode` y se ordenan los códigos reconocidos. Sin aportes válidos se devuelve una lista vacía. La resolución por identificador no autoriza operaciones.
- **DT-2.5.4-02 · Denegación por defecto.** Sesión ausente o inválida produce `UNAUTHORIZED` (401). Acceso denegado, cambio obligatorio o permisos insuficientes producen `FORBIDDEN` (403). Solo `AUTHENTICATED` permite continuar. Los errores de infraestructura se propagan al tratamiento seguro existente.
- **DT-2.5.4-03 · Contrato interno.** Se comprueba el requisito completo antes de consultar la sesión. Un código desconocido, incluso mezclado con válidos, o una lista vacía en los requisitos múltiples indica un error de programación. Se lanza `TypeError` y el manejador HTTP responde con un 500 genérico. Los requisitos se definen en el servidor, no desde entradas del cliente. Cada comprobación válida consulta una vez el acceso y, si procede, una vez los permisos.
- **DT-2.5.4-04 · Vigencia.** No se almacenan permisos en cookies, tokens, sesiones ni cachés. Los cambios confirmados se aplican en la siguiente comprobación. Un actor refleja una lectura puntual. Cada futura escritura sensible deberá coordinar lecturas, comprobaciones y cambios dentro de la transacción empresarial, con el control de concurrencia apropiado.
- **DT-2.5.4-05 · Sin privilegios implícitos.** La resolución efectiva aplica las mismas reglas a `SYSTEM_ADMIN`. Su asignación en el alta tiene el control adicional aprobado en 2.5.8.A. La autorización no concede permisos por nombre o código de rol ni repara asignaciones. La sincronización sigue siendo independiente.
- **DT-2.5.4-06 · Delegación.** Una solicitud vacía no concede capacidades y es un subconjunto válido. Se ignoran repeticiones, se rechazan códigos desconocidos como argumentos inválidos y se deniega con 403 cualquier capacidad reconocida que el actor no posea. Queda pendiente evaluar efectos directos e indirectos para el actor y terceros en cada modificación.
- **DT-2.5.4-07 · Capacidades esenciales.** Se usa `ESSENTIAL_ADMIN_PERMISSIONS` sin contar duplicados ni códigos obsoletos. Las capacidades pueden proceder de varios roles activos. Para preservar el último administrador aún deben evaluarse la actividad, las credenciales utilizables, los cambios propuestos y la concurrencia.

### Auditoría · 2.5.5

- **DT-2.5.5-01 · Catálogo.** Catorce acciones para dos tipos de entidad con constantes, tipos y reconocimiento en ejecución. Los [contratos por acción](ARQUITECTURA.md) se validan en código. Un permiso no acredita que se haya realizado una operación.
- **DT-2.5.5-02 · Éxitos.** La evidencia atribuye un cambio confirmado a su responsable. La trazabilidad de procesos pertenece al dominio empresarial. Reservar los intentos fallidos y denegaciones para eventos de seguridad independientes y los errores de infraestructura para diagnóstico técnico. No registrar consultas ordinarias ni solicitudes completas.
- **DT-2.5.5-03 · Consistencia.** `recordAudit` exige una transacción Drizzle de node-postgres. No abre conexiones ni confirma por su cuenta. El servicio empresarial debe esperar la inserción y dejar que los fallos aborten la transacción. PostgreSQL genera el ID y `created_at`. Su valor predeterminado `now()` corresponde al inicio de la transacción, no necesariamente al instante de confirmación.
- **DT-2.5.5-04 · Selección.** Selección explícita y validación estricta antes del INSERT. Quedan fuera contraseñas, hashes, tokens, cookies, secretos, cadenas de conexión, encabezados, cuentas y sesiones completas. Un texto permitido podría contener un secreto introducido deliberadamente. El origen confiable y la minimización de datos personales son responsabilidad del llamador.
- **DT-2.5.5-05 · Cambios.** Omitir ediciones sin diferencias y reordenamientos. Conservar eventos reales de credenciales incluso con metadatos iguales. El servicio empresarial debe acreditar el éxito sin copiar la credencial.
- **DT-2.5.5-06 · Actor.** Usar la identidad RBAC del servidor, nunca un identificador recibido del cliente. El cambio propio obligatorio usará la identidad validada del flujo restringido. Solo el alta inicial del administrador exige actor nulo y señala al usuario creado como entidad. El UUID y la FK acreditan formato y referencia, no autenticación ni autorización. La auditoría no repite RBAC ni lee sesiones.
- **DT-2.5.5-07 · Solo inserción.** La aplicación no expone edición ni eliminación de evidencias. El propietario de DEV aún puede modificar la tabla. Antes de producción separar propietario, cuenta de migración y cuenta de ejecución, limitar los privilegios de auditoría y comprobar que la cuenta ordinaria no pueda alterar ni borrar evidencia.
- **DT-2.5.5-08 · Alcance.** Infraestructura para integrar progresivamente en servicios futuros. Sin auditoría retroactiva del catálogo, consultas de usuario final, exportaciones, retención, interfaz, permisos adicionales ni registro de fallos. En TEST se verificaron confirmación conjunta de múltiples eventos, reversión por validación, FK o fallo posterior y limpieza específica.

### Creación controlada de usuarios · 2.5.6

El responsable aprobó las diez decisiones siguientes, aplicadas en el alta. Tras aprobar el aprovisionamiento técnico de 2.5.6.A, revisó y aprobó el servicio empresarial de 2.5.6.B y la actividad completa 2.5.6.

| Decisión | Alcance y estado |
| --- | --- |
| DT-2.5.6-01 · Contrato estricto | A valida nombres, apellidos, correo, teléfono y cargo sin campos protegidos. B exige además `roleIds` no vacío con UUID únicos normalizados. |
| DT-2.5.6-02 · Autorización | B exige al inicio y dentro de la transacción `users.create` y `users.assign-roles`. |
| DT-2.5.6-03 · Roles | B comprueba roles activos y la unión de permisos reconocidos contra la autoridad vigente. |
| DT-2.5.6-04 · Transacción privada | A usa Better Auth 1.7.30 y el adaptador Drizzle oficial en una transacción exterior. B controla su COMMIT. Registro público cerrado y alta privada sin inicio automático. |
| DT-2.5.6-05 · Clave temporal | A genera 24 caracteres ASCII mediante `randomBytes(18)` y base64url, con 144 bits de aleatoriedad. B fija 24 horas desde la emisión al activar. |
| DT-2.5.6-06 · Correo único | A combina normalización, comprobación previa, UNIQUE y verificación de la persistencia. B preserva el mismo `CONFLICT` 409 solo ante duplicado confirmado, incluso concurrente. |
| DT-2.5.6-07 · Activación | A conserva la identidad inactiva y con cambio obligatorio. B completa responsabilidades, vencimiento, roles y activación. |
| DT-2.5.6-08 · Evidencia | B registra creación, asignaciones y activación en la misma transacción. |
| DT-2.5.6-09 · Concurrencia | A verificó la competencia por correo. B serializa alta y sincronización y bloquea actor y sesión antes de revalidar. |
| DT-2.5.6-10 · Resultado seguro | A devuelve el perfil mínimo comprobado sin secretos. B solo entrega la temporal tras confirmar la transacción. |

**Resultados de A.** Con `autoSignIn: false`, Better Auth puede responder con un usuario sintético ante duplicados y traducir errores de inserción a `FAILED_TO_CREATE_USER`. Ante esa señal o una respuesta ambigua, se revierte primero el punto de guardado y se comprueba la existencia del correo. Si no hay duplicado confirmado, se propaga el fallo. Los errores de validación del contrato producen 400. No se completan ni modifican cuentas preexistentes.

Dos conexiones TEST verificadas mostraron que identidad y credencial solo se hicieron visibles juntas tras el COMMIT exterior. El ROLLBACK posterior y el fallo de inserción de cuenta por espera de bloqueo no dejaron filas. Con READ COMMITTED, una segunda transacción esperó a la primera por el mismo correo normalizado. Tras confirmar la primera, la segunda recibió 409 y la identidad y credencial ganadoras permanecieron intactas. No se observaron sesiones nuevas ni envíos externos durante el alta. La protección integral del último administrador sigue pendiente.

**Resultados de B.** En TEST, dos altas concurrentes del mismo correo produjeron una creación y un conflicto. La pérdida de permisos, la desactivación del rol solicitado y la revocación confirmada durante la espera impidieron el alta. Una revocación posterior al bloqueo de sesión esperó al COMMIT. Los fallos en asignación, activación y auditoría revirtieron el conjunto. La coordinación se liberó tanto al confirmar como al revertir. Ver [protocolo y pruebas](ARQUITECTURA.md).

### Gestión de contraseñas · 2.5.7

El responsable aprobó las catorce decisiones de diseño y revisó y aprobó la infraestructura transaccional de 2.5.7.A y el cambio obligatorio y voluntario de contraseña de 2.5.7.B.

**Línea base aprobada al cierre de 2.5.7.B.** Las 103 pruebas unitarias y 92 pruebas de integración suman 195 pruebas distintas. Se verificó el ciclo empresarial completo de incorporación de usuarios, desde el alta y el acceso restringido con contraseña temporal hasta el cambio obligatorio y la nueva autenticación con los permisos asignados.

El responsable revisó y aprobó el restablecimiento administrativo (2.5.7.C) y la gestión de contraseñas (2.5.7) en su conjunto. A implementó la verificación y sustitución transaccional de credenciales. B unificó el cambio obligatorio y voluntario. C incorporó el restablecimiento autorizado con control de autoridad delegable y disponibilidad administrativa. Ambos servicios integran la actualización del usuario, la revocación de sesiones y la auditoría en la misma transacción.

**Línea base aprobada al cierre de 2.5.7.** Las 105 pruebas unitarias y 110 de integración suman 215 pruebas distintas. La suite de integración se ejecutó satisfactoriamente dos veces. Se verificaron los ciclos empresariales completos de incorporación y recuperación asistida de usuarios en el servidor.

La protección de disponibilidad administrativa cubre los restablecimientos y depende del protocolo compartido de bloqueos. En 2.7 se extendió a los cambios de estado, asignaciones y permisos que pueden reducir la capacidad administrativa. El procedimiento de recuperación asistida debe verificar la identidad del solicitante. Quedan pendientes la recuperación extraordinaria del administrador, la exposición HTTP administrativa, la entrega segura de contraseñas temporales, la validación en navegador, los eventos de seguridad fallidos y el endurecimiento de privilegios de PostgreSQL antes de producción.

| Decisión | Diseño aprobado | Estado |
| --- | --- | --- |
| DT-2.5.7-01 | Usar mecanismos oficiales de Better Auth sin algoritmos propios ni plugin administrativo. | A usa `better-auth/crypto` y Drizzle. |
| DT-2.5.7-02 | Confirmar en conjunto credencial, estado, revocación y auditoría. | A exige transacción exterior. B y C integran los cuatro efectos. |
| DT-2.5.7-03 | Aceptar solo `currentPassword` y `newPassword`. Resolver identidad y estado en servidor. | Implementada en B. |
| DT-2.5.7-04 | Validar 15 a 128 puntos Unicode intactos. Solo el proveedor aplica NFKC. Rechazar equivalencia con la clave vigente. Sin historial ni caducidad periódica de definitivas. | Aplicada en A. |
| DT-2.5.7-05 | Admitir AUTHENTICATED y PASSWORD_CHANGE_REQUIRED con clave actual, sin permiso adicional. Revalidar identidad, sesión, actividad y vigencia temporal en la transacción. | Implementada en B. |
| DT-2.5.7-06 | Al cambiar, desactivar `mustChangePassword`, limpiar `temporaryPasswordExpiresAt`, revocar todas las sesiones y exigir autenticación nueva. | Implementada en B. |
| DT-2.5.7-07 | Unificar cambio obligatorio y voluntario sin devolver datos de credenciales. | Implementada en B. |
| DT-2.5.7-08 | Exigir `users.reset-password` y autoridad delegable sobre todos los permisos efectivos reconocidos del destinatario. Prohibir el autorrestablecimiento. Verificar identidad mediante recuperación asistida. | Autoridad implementada en C. La comprobación de identidad es externa. |
| DT-2.5.7-09 | Admitir únicamente otro usuario activo, incluso con temporal vencida. Nunca activar al restablecer. | Implementada en C, incluso con temporal sin vencimiento. |
| DT-2.5.7-10 | Conservar al menos un administrador activo con capacidades esenciales y credencial definitiva utilizable. Reutilizar `hasEssentialAdminPermissions`. Recuperación extraordinaria independiente. | Implementada en C para restablecimientos. Protección de otras operaciones pendiente. |
| DT-2.5.7-11 | Recibir solo `userId`. Usar `generateTemporaryPassword` y `temporaryPasswordLifetimeMs` para emitir por 24 horas, exigir cambio y revocar todas las sesiones. Entregar tras COMMIT. Conservar roles, actividad y verificación del correo. | Implementada en C. Entrega al destinatario pendiente de integración. |
| DT-2.5.7-12 | Coordinar lectura, sustitución y revocación bajo bloqueos ordenados. Evitar sesiones nuevas con la clave sustituida. | A coordina el inicio y la escritura. B y C incluyen la revocación. |
| DT-2.5.7-13 | Registrar una sola evidencia por éxito, `users.password-changed` o `users.password-reset`, con metadatos permitidos. La revocación forma parte del evento. | B registra un cambio incluso con metadatos iguales. C registra únicamente el restablecimiento. |
| DT-2.5.7-14 | Mantener operaciones privadas, sin rutas alternativas, formularios, recuperación autónoma por correo ni recuperación extraordinaria. | A, B y C conservan el cierre de vías nativas. |

#### Evaluación de Better Auth y adaptador Drizzle 1.7.30

Se revisaron las implementaciones y tipos instalados en `dist/api/routes`, `dist/db/internal-adapter`, `dist/crypto` y el adaptador. Con `transaction: true` el adaptador llama a la transacción de la conexión inyectada. Sobre una transacción Drizzle puede usar puntos de guardado. Esto permite composición SQL, pero no elimina los requisitos y efectos propios de cada operación.

- `changePassword` exige sesión sensible. Busca una cuenta por usuario, proveedor credential e identificador de cuenta igual al usuario. Genera el hash nuevo, verifica la clave vigente y actualiza por ID. Devuelve usuario y token nullable. Con `revokeOtherSessions` elimina sesiones y emite otra con token y cookie. Sin esa opción conserva las sesiones. Ninguna variante comprueba por sí sola unicidad y equivalencia ni cubre el caso administrativo.
- `setPassword` requiere sesión y solo establece una credencial ausente. `resetPassword` consume un token de recuperación y puede vincular una cuenta o actualizarla y revocar sesiones. El flujo de solicitud requiere envío configurado. `setUserPassword` requiere el plugin administrativo y su autorización, ajenos al RBAC aprobado.
- Se eligen las exportaciones públicas `hashPassword` y `verifyPassword` con actualización selectiva mediante Drizzle. Permiten comprobar cardinalidad, rechazar equivalencias y sustituir una credencial existente sin token, sesión nueva, cookies ni dependencia de adaptadores internos. La compatibilidad se prueba mediante inicio nativo. Al actualizar el proveedor revisar el formato persistido, los límites y el orden de autenticación descritos en [arquitectura](ARQUITECTURA.md).

### Primer administrador e integración · 2.5.8

El responsable aprobó las quince decisiones de diseño y la división en tres intervenciones. Tras revisar la implementación, aprobó el cierre de 2.5.8.A y las dos correcciones complementarias de `user.service.ts`.

**Línea base aprobada al cierre de 2.5.8.A.** Las 111 pruebas unitarias y 126 de integración suman 237 pruebas distintas, 22 más que en la línea base anterior. Las dos ejecuciones definitivas de la suite de integración fueron satisfactorias. En TEST se verificaron la inicialización única, la autenticación posterior del primer administrador y la creación de otro usuario mediante el servicio empresarial ordinario.

La interacción de terminal se comprobó mediante simulaciones. La posterior ejecución interactiva en DEV se completó en C.2.

| Decisión | Alcance aprobado | Estado |
| --- | --- | --- |
| DT-2.5.8-01 | Comando independiente `npm run admin:bootstrap`, sin registro público, web ni cuenta predeterminada. | Implementada en A. |
| DT-2.5.8-02 | Rechazar usuarios de cualquier estado, evidencia previa e identidades relacionadas incompatibles. Sin reparación. | Implementada en A. |
| DT-2.5.8-03 | Comando solo para DEV local verificado. TEST únicamente mediante pruebas automatizadas. Excluir producción. | Implementada en A. |
| DT-2.5.8-04 | Perfil interactivo, contraseña oculta dos veces, confirmación literal INICIALIZAR y rechazo de argumentos y redirección. | Implementada con pruebas simuladas. |
| DT-2.5.8-05 | Excepción inicial de contraseña definitiva validada, cuenta activa, sin cambio obligatorio, vencimiento, verificación de correo ni último acceso. | Implementada en A. |
| DT-2.5.8-06 | Reutilizar `provisionUser` y el mecanismo oficial. | Implementada en A. |
| DT-2.5.8-07 | Validar catálogo y concesiones completas del rol reservado activo y protegido. Sin sincronización automática. | Implementada en A. |
| DT-2.5.8-08 | Asignar solo SYSTEM_ADMIN y verificar con RBAC todos los permisos reconocidos. | Implementada en A. |
| DT-2.5.8-09 | Una transacción raíz para identidad, credencial, asignación, estado y evidencia. | Implementada en A. |
| DT-2.5.8-10 | Exclusión mediante bloqueo administrativo y comprobaciones definitivas tras la espera. | Implementada en A. |
| DT-2.5.8-11 | Solo `system.admin-created`. Actor, creador, actualizador y asignador nulos. | Implementada en A. |
| DT-2.5.8-12 | Sin sesión, cookies, tokens ni devolución de contraseña. | Implementada en A. |
| DT-2.5.8-13 | Rutas empresariales de inicio, cierre, consulta de sesión y cambio personal en B. Alta y restablecimiento HTTP en 2.7. | Cuatro rutas implementadas en B.2. |
| DT-2.5.8-14 | CSRF, origen, cookies, límites, respuestas sin enumeración ni caché. Límites definidos en B.1. | Integrada en B.2. |
| DT-2.5.8-15 | La inicialización no permite recuperación, reactivación, cambios de roles ni altas posteriores. | Separación implementada. Recuperación extraordinaria pendiente antes de producción. |

**Correcciones del alta ordinaria completadas y aprobadas en 2.5.8.A**

1. Asignar `SYSTEM_ADMIN` exige que el rol esté protegido mediante `isSystem` y que el actor posea todos los permisos reconocidos del catálogo de código, aunque falten concesiones persistidas. Se conserva la comprobación de autoridad delegable para todos los roles.
2. Las comprobaciones de sesión que pueden producir escrituras se realizan dentro de la transacción empresarial desde la primera autorización. Así, un rechazo revierte también la eliminación de sesiones vencidas por Better Auth. Se revalidan identidad, sesión y autoridad tras los bloqueos y al finalizar el alta.

## Seguridad HTTP y limitación de solicitudes (2.5.8.B)

El responsable revisó y aprobó la implementación y verificación de 2.5.8.B.1. La [arquitectura](ARQUITECTURA.md#seguridad-http-de-autenticación) describe los controles internos, las cuotas y la persistencia. B.2 integra las rutas, la gestión HTTP de cookies y los servicios.

**Línea base aprobada al cierre de 2.5.8.B.1.** Las 121 pruebas unitarias y 137 de integración suman 258 pruebas distintas. Se conservaron las 237 anteriores y se añadieron 21. Las dos ejecuciones definitivas de integración fueron satisfactorias.

| Identificador | Decisión |
| --- | --- |
| DT-2.5.8.B-01 | **Exposición HTTP explícita.** Exponer exclusivamente `POST /api/auth/sign-in`, `POST /api/auth/sign-out`, `GET /api/auth/session` y `POST /api/auth/change-password`. Excluir rutas catch-all nativas de Better Auth. |
| DT-2.5.8.B-02 | **Contrato de inicio de sesión.** Aceptar exclusivamente `email` y `password`, sin `rememberMe`. Normalizar el correo. Conservar la contraseña sin recortarla ni normalizarla en la frontera HTTP. En caso de éxito, devolver `authenticated: true` y enviar las cookies mediante encabezados. |
| DT-2.5.8.B-03 | **Errores de autenticación no enumerables.** Responder de forma uniforme con HTTP 401 ante correo inexistente, contraseña incorrecta, usuario inactivo o credencial temporal inválida o vencida. Conservar el tratamiento diferenciado de errores internos y las mitigaciones temporales existentes. |
| DT-2.5.8.B-04 | **Consulta segura del estado de sesión.** Devolver HTTP 200 con `UNAUTHENTICATED`, `DENIED`, `PASSWORD_CHANGE_REQUIRED` o `AUTHENTICATED`. Solo en `AUTHENTICATED` incluir `user` con `id`, `firstName`, `lastName` y `email`, además de los `permissions` reconocidos. Excluir tokens, identificadores de sesión y objetos internos de Better Auth. |
| DT-2.5.8.B-05 | **Cierre de sesión.** Reutilizar el servicio existente para un cierre idempotente con `authenticated: false`. No comunicar éxito si la sesión que debía revocarse sigue siendo válida. |
| DT-2.5.8.B-06 | **Cambio personal de contraseña.** Reutilizar `ChangePasswordInput` y el servicio empresarial existente. Tras confirmar el `COMMIT`, devolver `reauthenticationRequired: true` y eliminar las cookies sin crear sesiones automáticamente. |
| DT-2.5.8.B-07 | **Gestión segura de cookies.** Usar mecanismos compatibles con Better Auth 1.7.30 y propagar cada `Set-Cookie` por separado. Exigir `HttpOnly`, `Secure` bajo HTTPS, `SameSite=Lax`, alcance restringido y duración absoluta máxima de sesión de 24 horas. |
| DT-2.5.8.B-08 | **Protección CSRF y validación de origen.** Exigir el `Origin` autorizado exacto en los tres POST. Rechazar orígenes ausentes, nulos o distintos y solicitudes explícitamente cross-site. No confiar en `Host` ni en encabezados de proxy. Mantener las protecciones nativas sin habilitar CORS externo. |
| DT-2.5.8.B-09 | **Validación y tamaño de solicitudes.** Aplicar un límite real de 8192 bytes, JSON estricto y validación Zod. Contemplar respuestas HTTP 400, 403, 413, 415 y 429. |
| DT-2.5.8.B-10 | **Limitación independiente de la transacción empresarial.** Contabilizar explícitamente en PostgreSQL en transacciones independientes. Conservar los consumos aunque la operación empresarial falle o ejecute `ROLLBACK`. |
| DT-2.5.8.B-11 | **Límites iniciales por operación.** Sin bloqueos permanentes de cuentas. En `sign-in`, 5 por cuenta, 30 por IP confiable y 100 globales en 300 s. En `change-password`, 5 por usuario, 30 por IP confiable y 100 globales en 900 s. En `session`, 120 por IP confiable y 600 globales en 60 s. En `sign-out`, 30 por IP confiable y 120 globales en 60 s. |
| DT-2.5.8.B-12 | **Identificación segura de direcciones IP.** Usar solo fuentes explícitamente confiables. Ignorar encabezados de IP suministrados por clientes. Sin IP confiable, conservar las demás dimensiones. Verificar la infraestructura antes de habilitar proxies en producción. |
| DT-2.5.8.B-13 | **Persistencia y concurrencia de contadores.** Usar contadores atómicos en PostgreSQL separados por operación y dimensión, espacio de nombres independiente, identificadores protegidos con HMAC, ventanas fijas y limpieza dirigida de registros vencidos. |
| DT-2.5.8.B-14 | **Respuesta ante límites y fallos.** Devolver HTTP 429 con `RATE_LIMIT_EXCEEDED` y `Retry-After`, o HTTP 503 si el limitador está indisponible. Evitar detalles internos y mecanismos automáticos de evasión. La excepción para `sign-out` se limita a DT-2.5.8.B-17. |
| DT-2.5.8.B-15 | **Respuestas sin caché ni información sensible.** Aplicar `Cache-Control: no-store` en éxitos y errores. No registrar contraseñas, cookies, tokens, hashes, encabezados completos ni cuerpos de autenticación. |
| DT-2.5.8.B-16 | **Verificación de la frontera HTTP.** B.1 cubrió pruebas unitarias, integración con PostgreSQL y concurrencia. B.2 comprueba los Route Handlers y solicitudes HTTPS reales. C conserva la validación integral en DEV. |

**Alcance del cierre.** B.1 implementó la infraestructura de origen, lectura acotada, respuestas protegidas y limitación persistente. B.2 aplica estos controles a las cuatro rutas públicas. Antes de producción quedan pendientes la ejecución periódica de `cleanExpiredAuthLimits`, el registro de eventos de seguridad fallidos, la recuperación extraordinaria y el endurecimiento de privilegios de PostgreSQL.

La coexistencia con los contadores nativos depende de la semántica de limpieza comprobada y de la sincronización de relojes. Revalidar ambas al actualizar Better Auth. Las ventanas fijas permiten ráfagas cerca de sus límites. Rotar el secreto cambia el espacio efectivo de contadores y exige coordinación entre instancias. Distinguir los fallos anteriores al envío de `COMMIT` de los resultados inciertos durante su confirmación. No reintentar automáticamente estos últimos.

**DT-2.5.8.B-17 — Protección de la capacidad de revocación de sesiones.** El cierre ordinario admite 120 solicitudes globales y 30 por IP confiable en 60 segundos. Solo un HTTP 429 ordinario habilita la vía excepcional. Tras verificar criptográficamente la cookie, se aplica una reserva global independiente de 30 solicitudes y un presupuesto de 3 por sesión en ventanas de 60 segundos. Ambas cuotas preceden a la consulta de la sesión. Los identificadores se protegen con HMAC. Los contadores se actualizan atómicamente bajo concurrencia en una transacción independiente y conservan el consumo aunque falle la revocación.

Solo se permite revocar la sesión presentada y vigente, incluso restringida, sin consultar permisos. Exigir confirmación persistente antes de comunicar éxito. Conservar el 429 si falta una identidad verificable, se agotó el presupuesto o la sesión ya no está vigente. Ante indisponibilidad devolver HTTP 503 sin excepción. Las cookies antiguas con firma válida pueden consumir la reserva y cada comprobación de cuota tiene un coste. La saturación o indisponibilidad de PostgreSQL puede impedir el cierre incluso con esta protección.

### Cierre aprobado de 2.5.8.B.2 y 2.5.8.B

El responsable revisó y aprobó el informe técnico de B.2 y la implementación de las 17 decisiones DT-2.5.8.B-01 a DT-2.5.8.B-17. Al cerrar B, C y 2.6 seguían pendientes.

| Categoría | Nuevas respecto de B.1 | Línea base aprobada |
| --- | ---: | ---: |
| Unitarias | 4 | 125 |
| Integración PostgreSQL y Route Handlers | 12 | 149 |
| HTTPS reales | 7 | 7 |
| Total | 23 | 281 |

Se conservaron las 258 pruebas de B.1. Node Test Runner contabilizó 281 pruebas distintas, incluidas las principales que coordinan subpruebas. Las dos ejecuciones definitivas de integración y la verificación HTTPS fueron satisfactorias. El informe registró cero pruebas fallidas u omitidas.

El servidor compilado completó el recorrido de alta, cambios de contraseña, recuperación asistida y cierre ordinario y excepcional. La inicialización del primer administrador conserva la contraseña definitiva aprobada en 2.5.8.A. El estado restringido adicional se preparó únicamente en TEST con autorización del responsable. DEV conservó su huella y TEST quedó vacío.

**Procedimiento verificado.** Ejecutar en orden `npm run verify`, `npm run verify:integration` y `npm run test:http`. El mecanismo HTTPS actual requiere OpenSSL, disponible con Git para Windows. El proceso hijo verifica en privado la identidad PostgreSQL de TEST antes de escuchar exclusivamente en loopback. Comprueba el entorno tras preparar Next.js. Al finalizar se cierra el servidor, se verifica la terminación del proceso y se comprueba la limpieza dirigida de los datos sintéticos. Consultar el [procedimiento de aislamiento](ARQUITECTURA.md#verificación-https-en-test).

**Revisiones posteriores.** Estos puntos requieren seguimiento y no constituyen defectos confirmados.

- Revalidar las exportaciones de `better-call` y la compatibilidad de las firmas al actualizar Better Auth.
- Revisar las respuestas automáticas del framework que puedan quedar fuera del contrato JSON o de `Cache-Control: no-store`.
- Evaluar la portabilidad del mecanismo HTTPS. Durante 2.6 validar cookies, formularios, redirecciones y navegación en navegador.
- Antes de producción, verificar la infraestructura de IP confiable, establecer límites de tiempo de recepción y evaluar la contención de los contadores globales. Se mantienen las responsabilidades de limpieza, recuperación extraordinaria, registro de eventos fallidos y endurecimiento de privilegios indicadas en el alcance del cierre.

### Ajuste técnico previo a 2.5.8.C completado y aprobado

Se declara `better-call` 1.4.9 como dependencia directa de producción porque `session.service.ts` importa `parseCookies` y `verifySignedCookieValue`. Es la versión que ya resolvían la aplicación y `@better-auth/core` 1.7.30. La copia anidada 1.4.6 fijada por `better-auth` 1.7.30 permanece intacta y no exporta `verifySignedCookieValue`. La única diferencia en el lockfile es la declaración raíz. Se conservan todos los paquetes resueltos.

**Auditoría de cierre.** Tanto `npm audit` como `npm audit --omit=dev` finalizaron con código 1 y cuatro hallazgos moderados. Corresponden a un único aviso, [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99), sobre el servidor de desarrollo de `esbuild` hasta 0.24.2 inclusive. npm contabiliza la copia vulnerable y los tres paquetes que dependen de ella.

La ruta es `better-auth@1.7.30` → `drizzle-kit@0.31.11` → `@esbuild-kit/esm-loader@2.6.5` → `@esbuild-kit/core-utils@3.3.2` → `esbuild@0.18.20`. Las copias 0.25.12 y 0.28.2 quedan fuera del rango afectado. El proyecto declara Drizzle Kit para desarrollo y Better Auth lo declara como dependencia par opcional. Por ello npm incluye la cadena instalada en el árbol de producción. El resultado anterior de cero con `--omit=dev` precede a esa relación. El ajuste de `better-call` conserva la situación ya documentada tras incorporar Better Auth.

El aviso afecta a la lectura de respuestas del servidor de desarrollo de esbuild desde sitios externos. La presencia del paquete en el árbol no acredita que ese servidor se ejecute en producción. Antes del despliegue, revisar el artefacto para excluir las herramientas de desarrollo o evaluar una versión compatible de Drizzle Kit que elimine la cadena vulnerable. La corrección forzada propuesta por npm retrocedería a Drizzle Kit 0.18.1, fuera del rango admitido por Better Auth. No se aplicaron correcciones.

La prueba HTTPS de `HEAD /api/auth/session` verificó el comportamiento automático de Next.js sin cambiar el Route Handler. Una solicitud cross-site obtuvo 403 sin consumir cuota. HEAD consumió la última admisión de GET y ambos métodos devolvieron 429 al agotar el contador. Las respuestas HEAD conservaron `Cache-Control: no-store`, sin cuerpo, cookies nuevas ni identificadores sensibles en los encabezados comprobados. La sesión persistida conservó su vigencia original.

**Línea base aprobada.** Las 281 pruebas aprobadas de B.2 más una nueva prueba HTTPS suman 282 pruebas distintas según Node Test Runner, distribuidas en 125 unitarias, 149 de integración y 8 HTTPS. La verificación del ajuste confirmó la conservación de la huella de los 27 registros de DEV y la limpieza de las diez tablas de TEST. Se conserva el cierre aprobado de B y B.2. En ese momento la inicialización de DEV seguía pendiente de autorización.

## Plantilla empresarial reutilizable

Gestor Base v1.0.0 se completó y publicó como proyecto independiente tras la fase 02. Green Time continúa con su propio código e identidad visual, sin incorporar automáticamente cambios de Gestor Base.

## Validación privada del administrador · 2.5.8.C

El responsable aprobó el dictamen de C.1, la inicialización interactiva por Oscar en C.2 y la conformidad persistente de C.3.1. Los 27 registros originales permanecieron intactos y se añadieron un administrador, una cuenta, una asignación a SYSTEM_ADMIN y un evento system.admin-created. La consistencia de la credencial no acredita que el titular pueda autenticarse.

| Decisión | Alcance aprobado |
| --- | --- |
| DT-2.5.8.C-01 | Cliente HTTP interactivo independiente y reutilizable mediante `npm run auth:verify`. |
| DT-2.5.8.C-02 | Solo DEV local. Confirmar la identidad de PostgreSQL, el origen local y la respuesta anónima antes de pedir datos. |
| DT-2.5.8.C-03 | Reutilizar la captura de terminal sin eco y restaurar su estado. |
| DT-2.5.8.C-04 | Conservar credenciales y cookies solo en memoria, sin persistirlas ni imprimirlas. JavaScript no garantiza borrado físico inmediato. |
| DT-2.5.8.C-05 | Usar los endpoints reales de inicio, consulta y cierre, con origen exacto en POST, no-store y el catálogo reconocido. |
| DT-2.5.8.C-06 | Comprobar el cierre sin cookie y reutilizar una vez la cookie previa para verificar que perdió acceso. |
| DT-2.5.8.C-07 | Excluir cambios de contraseña y modificaciones administrativas. |
| DT-2.5.8.C-08 | Ante un fallo posterior al inicio con cookie disponible, intentar el cierre una sola vez. No reintentar el login ni afirmar revocación sin evidencia. |
| DT-2.5.8.C-09 | Codex implementa y prueba con datos sintéticos. La ejecución real queda reservada a Oscar previa autorización. |
| DT-2.5.8.C-10 | Comprobar posteriormente en solo lectura las sesiones, el último acceso, los contadores, el perfil, la credencial, RBAC y la auditoría inicial. |

El cliente obtiene la identidad esperada de la evidencia de inicialización y el rol protegido. Contrasta el contador global de sesión en DEV antes y después del GET anónimo. El tráfico concurrente puede interrumpir la comprobación. Esta correlación no autentica criptográficamente al servidor. Usar exclusivamente el proceso local de confianza. Se fija una dirección de loopback para todas las solicitudes, sin redirecciones y con un máximo de 15 segundos por petición. Ver [ejecución y diagnóstico](../README.md#validación-privada-del-primer-administrador).

**Línea base aprobada de C.3.2.A.** Se conservaron las 282 pruebas y se añadieron 8 unitarias con terminal simulada y servidor local controlado. El recuento de Node Test Runner es de 290 pruebas distintas (133 unitarias, 149 de integración y 8 HTTPS). Las suites de integración y HTTPS usaron TEST. La huella de los 31 registros de DEV coincidió antes y después y TEST terminó vacío. Durante C.3.2.A no se utilizó la cuenta real.

### Cierre de 2.5 — Autenticación y autorización

C.3.2.A (instrumento de diagnóstico), C.3.2.B (ejecución funcional real) y C.3.2.C (verificación persistente y cierre) se registran como completadas y aprobadas. Concluyen también 2.5.8.C.3, 2.5.8.C, 2.5.8 y 2.5. Oscar confirmó la aprobación y publicación de 2.5 en GitHub.

**Evidencia funcional de Oscar.** La ejecución real de `npm run auth:verify` terminó con código 0. Se comprobó la ausencia de sesión inicial, el inicio con la contraseña definitiva, la identidad autenticada y los 13 permisos. Tras el cierre se confirmó la ausencia de acceso sin cookie y al presentar la cookie anterior. La validación manual no incrementa las 290 pruebas automatizadas aprobadas.

**Verificación persistente independiente.** Las transacciones de solo lectura confirmaron 35 registros en DEV y cero en TEST. El único administrador sigue activo, sin cambio obligatorio ni vencimiento temporal y con correo sin verificar. El último acceso y la actualización del usuario coinciden con la autenticación. La huella de los 27 registros de configuración se conservó. Para contrastar la huella conjunta de los 31 registros de C.3.2.A, se excluyeron los contadores nuevos y se reconstruyeron en una consulta los valores previos de las dos fechas del usuario. Se usó último acceso nulo y se evaluaron instantes de actualización a precisión de milisegundos durante los diez segundos posteriores a la creación. La coincidencia de la huella completa confirma la conservación de la cuenta y credencial, perfil, metadatos restantes, asignación y evento único `system.admin-created`. No se escribió el estado reconstruido.

El rol SYSTEM_ADMIN sigue activo y protegido con los 13 permisos efectivos. No quedan sesiones ni verificaciones. Las diez tablas, 78 columnas, 10 PK, 13 FK, 4 UNIQUE, 2 CHECK, 21 índices e historial de migración coinciden con las referencias comprobadas en ambos entornos.

| Contador de DEV | Dimensión | Consumo | Ventana |
| --- | --- | ---: | ---: |
| session | Global | 4 | 60 s |
| sign-in | Global | 1 | 300 s |
| sign-in | Cuenta | 1 | 300 s |
| sign-out | Global | 1 | 60 s |

Las cuatro consultas de sesión incluyen la anónima inicial, la autenticada y las dos posteriores al cierre. Un único inicio consumió dos dimensiones. Las claves coincidieron con las derivadas por HMAC en el espacio propio. Las ventanas resultaron coherentes con el último acceso. No hubo cuota por IP ni reserva excepcional. Los contadores se conservaron.

**Seguimiento posterior.** La validación de autenticación, cookies y rutas privadas quedó registrada en 2.6 y 2.7. Antes de producción verificar el proxy y la fuente de IP, organizar la limpieza periódica de contadores, evaluar límites, concurrencia y tiempos máximos de recepción, coordinar la rotación de secretos, preparar la recuperación extraordinaria de administradores, registrar eventos de seguridad fallidos y asegurar los privilegios e integridad de la auditoría en PostgreSQL. Resolver los cuatro hallazgos moderados asociados a GHSA-67mh-4wv8-2f99 antes del despliegue.

## Diseño visual, identidad gráfica y experiencia de usuario · 2.6.1

Oscar aprobó el diseño conceptual y las siguientes decisiones. La [guía oficial de diseño visual](DISENO_VISUAL.md) concreta su aplicación. Tras la revisión final de la documentación, la actividad 2.6.1 queda completada y aprobada. La implementación se divide en las tres intervenciones de 2.6.2.

| Código | Decisión aprobada |
| --- | --- |
| DT-2.6.1-01 | Conservar el logotipo original de Green Time. |
| DT-2.6.1-02 | Adoptar la paleta corporativa propuesta. |
| DT-2.6.1-03 | Utilizar Geist Sans como tipografía principal. |
| DT-2.6.1-04 | Centralizar los colores mediante variables CSS. |
| DT-2.6.1-05 | Utilizar Tailwind CSS para la implementación visual. |
| DT-2.6.1-06 | Adoptar inicialmente un tema claro con navegación oscura. |
| DT-2.6.1-07 | Login con composición institucional y funcional. |
| DT-2.6.1-08 | Layout privado con encabezado y sidebar plegable. |
| DT-2.6.1-09 | Diseño responsive con prioridad al escritorio. |
| DT-2.6.1-10 | Navegación condicionada por permisos y módulos disponibles. |
| DT-2.6.1-11 | Componentes compactos y visualmente consistentes. |
| DT-2.6.1-12 | Incorporar criterios de accesibilidad, contraste y navegación por teclado. |
| DT-2.6.1-13 | Separar la identidad corporativa de los componentes reutilizables. |
| DT-2.6.1-14 | Utilizar Lucide React como biblioteca de iconos. |
| DT-2.6.1-15 | No incorporar inicialmente una biblioteca completa de componentes UI. |

Se mantienen las decisiones de autenticación y autorización de 2.5 y la línea base de 290 pruebas automatizadas (133 unitarias, 149 de integración y 8 HTTPS). La validación real de Oscar se conserva como evidencia independiente.

## Componentes visuales y estilos transversales · 2.6.2

Oscar aprobó las siguientes decisiones y la división en A (identidad gráfica), B (fundamentos visuales) y C (componentes básicos).

| Código | Decisión |
| --- | --- |
| DT-2.6.2-01 | Conservar el archivo original del logotipo. |
| DT-2.6.2-02 | Preparar un símbolo compacto y favicon derivados de su identidad gráfica. |
| DT-2.6.2-03 | Centralizar la información corporativa en branding.ts. |
| DT-2.6.2-04 | Actualizar los metadatos y eliminar la identidad visual predeterminada de Next.js. |
| DT-2.6.2-05 | Definir variables CSS semánticas e integrarlas con Tailwind CSS 4. |
| DT-2.6.2-06 | Conservar Geist Sans y las dependencias existentes. |
| DT-2.6.2-07 | Incorporar Lucide React con versión exacta. |
| DT-2.6.2-08 | Utilizar elementos HTML nativos siempre que resulte apropiado. |
| DT-2.6.2-09 | Preferir Server Components y limitar los Client Components a necesidades de interactividad. |
| DT-2.6.2-10 | Implementar componentes visuales únicamente según necesidades concretas. |
| DT-2.6.2-11 | Incorporar estados de foco, error, procesamiento y deshabilitación accesibles. |
| DT-2.6.2-12 | Mantener los componentes visuales independientes de la lógica empresarial. |
| DT-2.6.2-13 | Conservar íntegramente la infraestructura de autenticación y las 290 pruebas anteriores. |

**2.6.2.A · Completada y aprobada.** Oscar aprobó la implementación, incluido el símbolo compacto y el favicon. Se aplicaron las decisiones 01 a 04 y se conservaron Geist, las dependencias, la autenticación y la línea base. La [guía visual](DISENO_VISUAL.md) detalla el PNG original, el símbolo, el favicon y las constantes. La portada pública provisional es un Server Component sin datos de sesión.

**Verificación.** Pasaron `npm run verify` (133 unitarias, lint, TypeScript y compilación), `npm run verify:integration` (137 de PostgreSQL y 12 de rutas) y `npm run test:http` (8 HTTPS). Total de 290 pruebas sin fallos ni omisiones. Se verificaron los metadatos compilados, la huella del PNG, las tres entradas ICO y la legibilidad en la comparativa gráfica. Las consultas de solo lectura confirmaron la misma huella de los 35 registros de DEV antes y después y cero registros en las diez tablas de aplicación de TEST.

**2.6.2.B · Completada y aprobada.** Oscar aprobó las 16 variables CSS semánticas, su integración con Tailwind CSS 4 mediante `@theme inline`, la dependencia Lucide React fijada en la versión exacta 1.94.0 y la presentación institucional en escritorio y móvil. Se aplicaron DT-2.6.2-05 a 07 y se mantuvo DT-2.6.2-13. La [guía visual](DISENO_VISUAL.md) conserva las restricciones de contraste y las dimensiones de referencia flexibles. La intervención C se documenta a continuación.

Se añadió únicamente `lucide-react@1.94.0` (ISC), compatible con React 19.3.1 y sin dependencias de ejecución adicionales. npm clasificó `@types/react` y `csstype` como `devOptional` y retiró la marca `peer` de `@better-auth/utils` y `better-call`. Se conservaron las versiones e integridades existentes. Persisten avisos de compatibilidad entre ESLint 10 y los plugins de importaciones, accesibilidad JSX y React. Tanto `npm audit` como `npm audit --omit=dev` mantienen cuatro hallazgos moderados de GHSA-67mh-4wv8-2f99 en la cadena de drizzle-kit, sin nuevos avisos.

Pasaron `npm run verify`, `npm run verify:integration` y `npm run test:http` con 133 unitarias, 137 de PostgreSQL, 12 de rutas y 8 HTTPS (290 distintas). La comparación de solo lectura conservó la huella de los 35 registros de DEV y confirmó las diez tablas de aplicación de TEST vacías al finalizar.

## Componentes básicos · 2.6.2.C

**2.6.2.C y 2.6.2 · Completadas y aprobadas.** Oscar aprobó las trece decisiones siguientes, los componentes `Button`, `Input`, `PasswordInput`, `FormField` y `Alert`, y su presentación en escritorio y móvil. La aprobación incluye la composición de `FormField` mediante `useId` y `cloneElement`, limitada a un único control directo, y los fondos semánticos `--success-soft`, `--danger-soft`, `--warning-soft` e `--info-soft`. La primera intervención de 2.6.3 se documenta a continuación.

| Código | Decisión |
| --- | --- |
| DT-2.6.2.C-01 | Implementar exclusivamente los cinco componentes básicos identificados. |
| DT-2.6.2.C-02 | Utilizar elementos HTML nativos y conservar sus propiedades estándar. |
| DT-2.6.2.C-03 | Preferir Server Components cuando no exista interactividad propia. |
| DT-2.6.2.C-04 | Definir variantes y tamaños mediante tipos explícitos de TypeScript. |
| DT-2.6.2.C-05 | Utilizar las variables semánticas y utilidades existentes de Tailwind. |
| DT-2.6.2.C-06 | Utilizar type="button" por defecto en Button. |
| DT-2.6.2.C-07 | Impedir activaciones repetidas durante el estado de procesamiento. |
| DT-2.6.2.C-08 | Garantizar asociaciones accesibles entre etiquetas, campos, ayudas y errores. |
| DT-2.6.2.C-09 | Conservar el valor exacto de las contraseñas y permitir gestores de credenciales. |
| DT-2.6.2.C-10 | Diferenciar mensajes informativos y errores mediante semántica accesible apropiada. |
| DT-2.6.2.C-11 | Mantener los componentes independientes de la lógica empresarial y de validación. |
| DT-2.6.2.C-12 | No incorporar nuevas dependencias ni bibliotecas completas de componentes. |
| DT-2.6.2.C-13 | Incorporar pruebas específicas para los comportamientos implementados y conservar las 290 anteriores. |

**Verificación de 2.6.2.C.** La [guía visual](DISENO_VISUAL.md#componentes-básicos-de-262c) documenta las propiedades, las asociaciones accesibles, los fondos y el alcance de la comprobación independiente en Edge. Las 13 pruebas de `tests/unit/ui.test.ts` usan Node y `react-dom/server` para comprobar el HTML de los cinco componentes. Se conservaron las 290 pruebas anteriores. La línea base aprobada comprende 303 pruebas automatizadas permanentes y satisfactorias (146 unitarias, 137 de integración PostgreSQL, 12 de Route Handlers y 8 HTTPS reales), sin fallos ni omisiones. Las comprobaciones adicionales en navegador quedan fuera de ese total. Siguen pendientes las validaciones con lectores de pantalla y gestores de credenciales reales. Las comprobaciones realizadas no acreditan conformidad integral con WCAG 2.2 AA.

Pasaron `npm run verify` (incluidos lint, TypeScript y compilación), `npm run verify:integration` y `npm run test:http`. No se modificaron dependencias, portada, recursos de identidad ni infraestructura de seguridad. Las consultas de solo lectura confirmaron la misma huella de los 35 registros de DEV y las diez tablas de aplicación de TEST vacías al finalizar.

## Formulario de inicio de sesión · 2.6.3

**2.6.3.A · Completada y aprobada.** Oscar aprobó la [presentación en escritorio y móvil](DISENO_VISUAL.md#6-diseño-del-inicio-de-sesión), el Route Group `(auth)` y la separación entre `page.tsx` (composición y metadatos), `AuthShell.tsx` (identidad y distribución) y `LoginForm.tsx` (interacción local). Se reutilizan `BRANDING`, `Button`, `Input`, `PasswordInput`, `FormField` y `Alert`. La validación reutiliza `signInSchema` sin duplicar reglas y conserva exactamente el contenido de la contraseña.

| Código | Decisión |
| --- | --- |
| DT-2.6.3-01 | Utilizar /login como ruta pública de autenticación. |
| DT-2.6.3-02 | Conservar el diseño institucional aprobado, adaptado a dispositivos móviles. |
| DT-2.6.3-03 | Reutilizar los cinco componentes básicos implementados. |
| DT-2.6.3-04 | Separar la presentación estática del formulario interactivo. |
| DT-2.6.3-05 | Utilizar estado local de React, sin bibliotecas adicionales de formularios. |
| DT-2.6.3-06 | Reutilizar los esquemas Zod compatibles con el cliente, sin duplicar reglas de validación. |
| DT-2.6.3-07 | Consumir exclusivamente POST /api/auth/sign-in para autenticar. |
| DT-2.6.3-08 | Consultar el estado efectivo mediante GET /api/auth/session. |
| DT-2.6.3-09 | No almacenar tokens, credenciales ni permisos en localStorage o sessionStorage. |
| DT-2.6.3-10 | Respetar los mensajes seguros del servidor y evitar enumeración de usuarios. |
| DT-2.6.3-11 | Gestionar errores de validación, autenticación, conexión, disponibilidad y limitación de solicitudes. |
| DT-2.6.3-12 | Bloquear envíos simultáneos durante el procesamiento, incluyendo activaciones mediante teclado. |
| DT-2.6.3-13 | Permitir gestores de credenciales y conservar exactamente el valor de la contraseña. |
| DT-2.6.3-14 | No incorporar registro público, recuperación por correo ni opción de recordar sesión. |
| DT-2.6.3-15 | Resolver de manera controlada los estados de acceso cuyas interfaces definitivas todavía no existen. |
| DT-2.6.3-16 | Validar primero con usuarios sintéticos en TEST y reservar la autenticación real en DEV para una intervención expresamente autorizada. |
| DT-2.6.3-17 | Conservar las 303 pruebas anteriores e incorporar pruebas específicas del formulario. |

- **A · Presentación.** DT-01 a 06, 09, 13, 14 y 17 se aplican al formulario local. De DT-11 y 12 se cubren la presentación de errores y el bloqueo visual. El envío permanece deshabilitado. No hay peticiones, almacenamiento persistente ni gestión de sesiones desde la página.
- **B · Integración completada y aprobada.** DT-07, 08, 10 y 15, junto con los errores remotos de DT-11 y el control de concurrencia de DT-12. Mantener los límites de DT-09, 13 y 14.
- **C · Validación integral pendiente.** DT-16 rige la secuencia de B y C. Usar primero identidades sintéticas en TEST y reservar la autenticación real en DEV para una autorización expresa.

**Navegador.** En Edge se verificaron las etiquetas, el orden de foco con Tab y Mayús+Tab, la alternancia con Intro y Espacio y la conservación exacta de una contraseña sintética con espacios y Unicode. No hubo solicitudes de autenticación desde la página ni envío de credenciales en la URL, incluso con JavaScript desactivado. Una demostración en memoria permitió verificar los errores asociados mediante Zod, la alerta general, el procesamiento, los colores forzados y la reducción de movimiento. Sin rutas adicionales. Estas comprobaciones no forman parte del recuento automatizado. Siguen pendientes lectores de pantalla, gestores de credenciales reales y teclado virtual en dispositivos físicos. No se declara conformidad integral con WCAG 2.2 AA.

**Verificación de A.** Pasaron `npm run verify`, `npm run verify:integration` y `npm run test:http`. A las 303 pruebas anteriores se suman seis de HTML y metadatos en `tests/unit/login.test.ts`. La línea base aprobada comprende 309 pruebas automatizadas permanentes satisfactorias (152 unitarias, 137 de integración PostgreSQL, 12 de Route Handlers y 8 HTTPS reales), sin fallos ni omisiones. El renderizado estático comprueba el contrato inicial y los estados de error general y procesamiento. Los eventos y la validación al interactuar se comprobaron aparte en Edge. Las consultas de solo lectura conservaron la huella de los 35 registros de DEV y confirmaron las diez tablas de aplicación de TEST vacías al finalizar.

## Integración funcional del inicio de sesión · 2.6.3.B

**2.6.3.B · Completada y aprobada.** Oscar aprobó las quince decisiones complementarias y la implementación de `LoginAccess.tsx`, `SessionStatus.tsx`, `auth.service.ts` y `login-flow.ts`. La aprobación abarca la consulta inicial de sesión, el envío seguro, la autenticación, los estados provisionales, la recuperación ante resultados inciertos y el cierre efectivo de sesiones normales y restringidas.

| Código | Decisión |
| --- | --- |
| DT-2.6.3.B-01 | Centralizar el consumo HTTP de autenticación en un servicio cliente específico, sin crear una infraestructura HTTP genérica. |
| DT-2.6.3.B-02 | Utilizar fetch nativo y solicitudes al mismo origen. |
| DT-2.6.3.B-03 | Verificar la estructura de las respuestas antes de utilizarlas. |
| DT-2.6.3.B-04 | Validar nuevamente el formulario completo antes del envío. |
| DT-2.6.3.B-05 | Bloquear envíos simultáneos mediante una protección síncrona, además del estado visual de procesamiento. |
| DT-2.6.3.B-06 | No realizar reintentos automáticos de autenticación. |
| DT-2.6.3.B-07 | Limpiar la contraseña del estado del formulario después de una solicitud efectiva, sin interferir innecesariamente con los gestores de credenciales. |
| DT-2.6.3.B-08 | Interpretar Retry-After cuando esté disponible, sin reintentos automáticos. |
| DT-2.6.3.B-09 | Diferenciar un fallo de autenticación de un fallo posterior en la consulta de sesión. |
| DT-2.6.3.B-10 | Consultar el estado real de acceso al ingresar o recargar /login, sin almacenar sesiones en el navegador fuera de las cookies existentes. |
| DT-2.6.3.B-11 | Utilizar estados informativos provisionales dentro de AuthShell, sin crear rutas privadas anticipadamente. |
| DT-2.6.3.B-12 | Permitir el cierre efectivo de sesión mediante POST /api/auth/sign-out, tanto para sesiones normales como restringidas. |
| DT-2.6.3.B-13 | No informar que la sesión se ha cerrado hasta obtener una respuesta satisfactoria del servidor. |
| DT-2.6.3.B-14 | Garantizar que el formulario no pueda transmitir credenciales mediante URL, incluso antes de la hidratación. |
| DT-2.6.3.B-15 | Realizar todas las pruebas funcionales con usuarios sintéticos en TEST y conservar las 309 pruebas existentes. |

**Estrategia.** Se revisó `method="dialog"` y se conservó fuera de un diálogo. En Edge permitió el evento de envío controlado con Intro sin navegación nativa. El HTML del servidor no contiene campos y sin JavaScript nunca se montan. El bloqueo provisional se sustituyó por exclusión síncrona y controles deshabilitados durante cada operación. Véanse la [guía visual](DISENO_VISUAL.md#6-diseño-del-inicio-de-sesión) y los [contratos y recuperación](ARQUITECTURA.md#acceso-público-en-login--263b-y-264b).

**Alcance permanente.** Se adaptaron las seis pruebas de A en `login.test.ts`. El título inicial ahora corresponde a la comprobación de sesión. Los campos, errores y procesamiento se verifican en el formulario una vez disponible. La expectativa obsoleta de botón siempre deshabilitado se sustituyó por ausencia de credenciales antes de hidratar y protección frente a GET nativo. Las 16 nuevas pruebas de `auth-client.test.ts` verifican transporte, respuestas, mensajes, espera, concurrencia, limpieza, cancelación y recuperación sin reenvío.

**Navegador, fuera del recuento permanente.** Con identidad TEST verificada y HTTPS local se probaron en Edge usuarios sintéticos, validación previa, rechazo uniforme de credenciales incorrectas, cuenta inexistente, inactiva y temporal vencida, inicio normal y restringido, DENIED, recarga, envíos rápidos, 429 real y cierre en ambos estados. Se comprobó la ausencia persistente de sesiones del usuario tras el cierre y el rechazo de una cookie revocada. El navegador no transmitió credenciales en la URL. Se comprobaron teclado, asociaciones de error, foco, escritorio, móvil, ampliación, colores forzados y movimiento reducido.

**Fallos simulados.** En el navegador aislado se interrumpieron consultas y se descartaron respuestas tras POST reales de TEST. Se verificaron desconexión inicial, fallo de confirmación tras autenticación, pérdida de respuesta de inicio y cierre, y cierre que no llegó al servidor. La recuperación explícita solo consultó la sesión. Se cerraron los procesos, se retiraron los perfiles temporales y el fixture limpió sus propios datos. Quedan pendientes lectores de pantalla, gestores de credenciales y teclados virtuales físicos. No se acredita conformidad integral con WCAG 2.2 AA. No se realizaron autenticaciones automatizadas en DEV.

**Resultados de B.** Pasaron `npm run verify` (incluidos lint, TypeScript y compilación), `npm run verify:integration` y `npm run test:http`. La línea base aprobada comprende 325 pruebas automatizadas permanentes satisfactorias, sin fallos ni omisiones (168 unitarias, 137 de integración PostgreSQL, 12 de Route Handlers y 8 HTTPS reales). Se sumaron 16 pruebas a las 309 anteriores, que incluyen las seis adaptadas para conservar su intención de seguridad. TEST terminó con las diez tablas de aplicación vacías.

**Variación de DEV aceptada por Oscar.** Se conservaron 35 registros, sin sesiones, pero la huella global cambió de `14a4622aac13a06870820b5d5ef560f04abdeb88143648c3d0b2dd4bea4d58a4` a `15822802d22f4dbcd0f02481268a29435a2dc97cf1c90a009e3e4d699b35fc95`. El único cambio fue el contador global de `session` en `rate_limits`. El atributo `count` pasó de 4 a 1 y el fin de ventana (`last_request`) pasó de `2026-12-18 16:54:52.974` a `2026-12-18 18:36:39.337` UTC. Se reprodujo exactamente la huella aprobada sustituyendo solo esos dos valores en memoria, sin escribirlos. Las consultas de verificación fueron de solo lectura. Los otros 34 registros y los demás atributos del contador permanecieron intactos. La variación es compatible con una consulta de sesión durante una nueva ventana de limitación, incluso sin autenticación. No se pudo identificar el proceso que originó la solicitud. No se restauraron ni modificaron contadores para reproducir la huella anterior.

La huella final observada se acepta únicamente como referencia histórica del cierre de 2.6.3.B. No se volvió a consultar DEV durante el cierre ni se presupone que esa huella represente su estado actual. Esta aceptación puntual no autoriza escrituras en DEV.

## Validación integral y cierre del inicio de sesión · 2.6.3.C

**2.6.3.C y 2.6.3 · Completadas y aprobadas.** Dictamen final aprobado **VALIDACIÓN INTEGRAL CONFORME**. Se conservan las 17 decisiones generales y las 15 complementarias.

**Recorrido manual (2.6.3.C.2).** El 18 de diciembre de 2026 Oscar realizó satisfactoriamente las siete comprobaciones antes de 2.6.3.C.1.

1. Accedió a `http://localhost:3000/login`.
2. Se autenticó con su cuenta real de administrador de DEV.
3. Vio el estado «Sesión iniciada».
4. Comprobó que la sesión seguía activa al recargar.
5. Cerró la sesión.
6. Volvió al formulario de inicio de sesión.
7. Recargó y confirmó que la sesión no se recuperaba.

**Secuencia y dictamen original.** El informe de 2.6.3.C.1 emitió el dictamen **NO APTO PARA VALIDACIÓN REAL EN NAVEGADOR** porque quedaba por aclarar la actividad de autenticación observada. Oscar reconoció esa actividad y confirmó el recorrido previo, lo que resolvió la objeción. Se aprobó el informe como evidencia persistente posterior para 2.6.3.C.3, sin repetir el recorrido ni intervenir de nuevo en PostgreSQL.

**Evidencia directa de 2.6.3.C.1.** No se obtuvo una huella inmediatamente anterior a la autenticación manual. Se comparó la referencia histórica del cierre de 2.6.3.B (`15822802d22f4dbcd0f02481268a29435a2dc97cf1c90a009e3e4d699b35fc95`) con la observada en DEV durante C.1 (`d67183804b3689856072644b702b2a7f03283d46952cdbb720df52925d670f2f`). Ambas son referencias históricas sin presunción de vigencia actual.

- DEV conservó 35 registros y quedó sin sesiones persistentes. Solo variaron `users.last_login_at`, `users.updated_at` y valores operativos de los cuatro contadores existentes en `rate_limits`. La reconstrucción de los valores anteriores exclusivamente en memoria reprodujo exactamente la huella de B. No se restauraron contadores en la base de datos.
- Se conservaron la identidad, la credencial y el estado del administrador, el rol `SYSTEM_ADMIN`, sus trece permisos efectivos, las asignaciones y la auditoría.
- DEV y TEST conservaron su estructura e historial de migraciones. Las diez tablas de aplicación de TEST permanecieron vacías.

**Interpretación aprobada.** La confirmación de Oscar permite reconocer como legítima la actualización de las dos marcas de tiempo del administrador. Las variaciones de los contadores son compatibles con el recorrido, pero por sí solas no permiten determinar el resultado de cada solicitud de autenticación.

**Línea base.** Se mantienen las 325 pruebas automatizadas permanentes aprobadas en B (168 unitarias, 137 de integración PostgreSQL, 12 de Route Handlers y 8 HTTPS reales), sin fallos ni omisiones. Las siete comprobaciones manuales se contabilizan por separado. Siguen pendientes las validaciones con lectores de pantalla y gestores de credenciales reales y con teclados virtuales en dispositivos físicos. No se acredita conformidad integral con WCAG 2.2 AA.

## Cambio obligatorio de contraseña · 2.6.4

**2.6.4.A · Completada y aprobada.** Oscar aprobó la implementación visual en escritorio y móvil. Se conservan las dieciocho decisiones técnicas y la división en tres intervenciones.

| Decisión | Acuerdo | Aplicación |
| --- | --- | --- |
| DT-2.6.4-01 | Reutilizar AuthShell y conservar la identidad visual aprobada. | A |
| DT-2.6.4-02 | Integrar inicialmente el formulario dentro del flujo existente de /login, sin crear una ruta independiente. | A |
| DT-2.6.4-03 | Mostrar el formulario únicamente cuando el servidor confirme PASSWORD_CHANGE_REQUIRED. | A |
| DT-2.6.4-04 | Crear un componente reutilizable ChangePasswordForm.tsx. | A |
| DT-2.6.4-05 | Solicitar contraseña actual, nueva contraseña y confirmación. | A |
| DT-2.6.4-06 | Reutilizar changePasswordSchema y la política de contraseñas existente. | A |
| DT-2.6.4-07 | Validar la confirmación exclusivamente en el cliente y no enviarla al servidor. | A |
| DT-2.6.4-08 | Conservar exactamente las contraseñas, sin recortes ni normalizaciones adicionales. | A |
| DT-2.6.4-09 | Reutilizar Button, Input, PasswordInput, FormField y Alert, según corresponda. | A |
| DT-2.6.4-10 | Conservar los mecanismos de envío seguro y bloqueo de solicitudes simultáneas aprobados en 2.6.3. | A bloquea el envío. B gestionará la concurrencia. |
| DT-2.6.4-11 | Ampliar posteriormente el servicio cliente de autenticación existente, sin crear un cliente HTTP paralelo. | B |
| DT-2.6.4-12 | Utilizar exclusivamente POST /api/auth/change-password para modificar la credencial durante la integración funcional. | B |
| DT-2.6.4-13 | Exigir una nueva autenticación después del cambio satisfactorio. | B |
| DT-2.6.4-14 | Gestionar los resultados inciertos mediante la consulta de sesión, sin repetir automáticamente el cambio. | B |
| DT-2.6.4-15 | Permitir cerrar sesión sin completar el cambio obligatorio. | A |
| DT-2.6.4-16 | No persistir contraseñas en almacenamiento del navegador, URL, registros ni estados globales. | A |
| DT-2.6.4-17 | Ejecutar las pruebas funcionales con identidades sintéticas exclusivamente en TEST. | A, B y C |
| DT-2.6.4-18 | No modificar dependencias, modelos, migraciones ni infraestructura de seguridad, salvo necesidad demostrada y autorización independiente. | A, B y C |

**Alcance aprobado de A.** Oscar aprobó `ChangePasswordForm.tsx` y su integración en `SessionStatus.tsx` exclusivamente para la sesión restringida confirmada por el servidor. Se conservaron sin cambios `LoginAccess.tsx`, `login-flow.ts` y `auth.service.ts`. La aprobación incluye la reutilización de los componentes visuales y de `changePasswordSchema`, las validaciones locales, la conservación literal de las contraseñas y la acción secundaria de cierre de sesión. La comprobación definitiva de equivalencia corresponde al servidor.

**Protecciones provisionales aprobadas.** El formulario cancela el envío nativo y carece de destino y de acción de cambio. El botón permanece inhabilitado incluso con datos válidos. La vista de procesamiento se comprobó de forma aislada. La revisión del envío y de los atributos `name` se documenta en B. La comprobación con gestores de credenciales reales sigue pendiente.

**Línea base aprobada de A.** Se conservaron las 325 pruebas anteriores y se añadieron ocho unitarias. Pasaron 333 pruebas automatizadas permanentes (176 unitarias, 137 de integración PostgreSQL, 12 de Route Handlers y 8 HTTPS reales), sin fallos ni omisiones. ESLint, TypeScript y compilación satisfactorios. Las comprobaciones de navegador descritas en la [guía visual](DISENO_VISUAL.md#cambio-obligatorio-de-contraseña) son adicionales.

**Evidencia histórica de integridad de A.** Se verificaron las identidades de ambos entornos. DEV se consultó en modo de solo lectura y tenía 35 registros al inicio y al final, sin sesiones ni variaciones de contadores. Las huellas completas inicial y final coincidieron en `d67183804b3689856072644b702b2a7f03283d46952cdbb720df52925d670f2f`. TEST recuperó sus diez tablas vacías tras retirar los datos sintéticos, con huella final `1c2de76611bbc02ff70d3591239a41ea0bfc0fa1d3439d27552e2050c4b02b42`. Ambos entornos conservaron el esquema y el historial de migraciones. No se modificaron credenciales reales. Las huellas corresponden exclusivamente a la intervención y no acreditan el estado actual de los entornos.

## Integración funcional del cambio obligatorio · 2.6.4.B

**2.6.4.B · Completada y aprobada.** Oscar aprobó la integración funcional y la presentación en escritorio y móvil. Se conservan las 18 decisiones generales y las 18 complementarias con su numeración original.

La aprobación incluye la reutilización de los componentes, validadores, servicio de autenticación y coordinador existentes, el bloqueo de acciones incompatibles y la recuperación mediante consulta explícita de sesión, sin reintentos automáticos ni mensajes de éxito sin confirmación. Un cambio confirmado revoca las sesiones anteriores y exige una nueva autenticación.

**DT-2.6.4.B-01.** Habilitar el formulario únicamente dentro del estado restringido confirmado por el servidor.

**DT-2.6.4.B-02.** Reutilizar el servicio cliente de autenticación e incorporar la operación changePassword().

**DT-2.6.4.B-03.** Conservar el contrato HTTP existente, enviando únicamente currentPassword y newPassword.

**DT-2.6.4.B-04.** Reutilizar la estrategia de envío seguro aprobada en 2.6.3.B, revisando expresamente method="dialog", tipos de botones, atributos name y cancelación nativa.

**DT-2.6.4.B-05.** Permitir el envío intencional mediante el botón y el teclado, sin transmisiones accidentales antes de la hidratación o ante fallos de JavaScript.

**DT-2.6.4.B-06.** Reutilizar la coordinación de operaciones existente, sin incorporar un segundo coordinador.

**DT-2.6.4.B-07.** Impedir envíos simultáneos de cambio, cierre y consulta de sesión desde la misma interfaz.

**DT-2.6.4.B-08.** Conservar el límite inicial de comunicación de 20 segundos y el rechazo de redirecciones aprobados anteriormente.

**DT-2.6.4.B-09.** Validar estrictamente la respuesta satisfactoria, incluyendo reauthenticationRequired: true.

**DT-2.6.4.B-10.** Presentar errores mediante los componentes y mecanismos existentes, sin exponer respuestas internas del servidor.

**DT-2.6.4.B-11.** Respetar las restricciones temporales de solicitudes y Retry-After, sin realizar reintentos automáticos.

**DT-2.6.4.B-12.** Limpiar las contraseñas ante éxito, resultado incierto, pérdida de sesión o salida del formulario.

**DT-2.6.4.B-13.** Regresar al inicio de sesión con un mensaje de éxito únicamente cuando el cambio haya sido confirmado.

**DT-2.6.4.B-14.** Gestionar resultados inciertos mediante consultas de sesión, sin inferir que la modificación fue exitosa.

**DT-2.6.4.B-15.** Conservar el cierre funcional de sesión cuando no exista una operación de cambio en curso.

**DT-2.6.4.B-16.** Mantener las contraseñas exclusivamente en el ámbito local necesario, sin almacenamiento persistente, registros ni parámetros de navegación.

**DT-2.6.4.B-17.** Realizar todas las pruebas funcionales y de concurrencia con identidades sintéticas en TEST.

**DT-2.6.4.B-18.** Conservar la infraestructura del servidor, dependencias, modelos, migraciones y configuración existentes.

**Estrategia definitiva de envío aprobada.** Se mantiene `method="dialog"` con cancelación nativa. El botón de cambio admite envío intencional por clic e Intro. Se recuperan los nombres de los dos campos del contrato y la confirmación sigue sin nombre. Se conserva el autocompletado. La compatibilidad con gestores reales queda pendiente. El [tratamiento de resultados](ARQUITECTURA.md#cambio-obligatorio-en-el-cliente) recoge la aceptación expresa de la limpieza conservadora ante rechazos ambiguos, sin modificar el backend.

**Línea base automatizada aprobada de 2.6.4.B.** Pasaron `npm run verify`, `npm run verify:integration` y `npm run test:http`. Se mantienen las 333 pruebas de A, incluida la adaptación del caso de bloqueo provisional al envío intencional seguro. Se añadieron 16 unitarias. Total aprobado de 349 pruebas distintas (192 unitarias, 137 de integración PostgreSQL, 12 de Route Handlers y 8 HTTPS reales), sin fallos ni omisiones. ESLint, TypeScript y compilación satisfactorios.

**Comprobaciones adicionales de navegador.** En Edge aislado sobre HTTPS local y TEST, el usuario sintético creado mediante el servicio empresarial accedió con su temporal. Se verificaron la sesión restringida, el cambio, la confirmación, la revocación de las dos sesiones anteriores, el rechazo de la temporal, el acceso normal con la definitiva y el cierre sin sesiones residuales. Se comprobaron la sustitución de la credencial, el fin de la obligación y del vencimiento temporal, el autor de la actualización y un único evento `users.password-changed` del usuario. También se probaron la contraseña actual incorrecta, una nueva equivalente bajo NFKC, el límite 429 real y una sesión revocada. No había campos antes de hidratar. El envío nativo directo y la tecla Intro con JavaScript deshabilitado no transmitieron credenciales.

**Simulaciones aisladas.** Se retuvo el envío para observar el bloqueo de controles y se simularon detalles de validación por campo. Se interrumpió el transporte antes del envío y se descartó la respuesta de otro cambio confirmado en TEST. La consulta posterior mostró respectivamente el formulario vacío y el inicio con aviso neutral, sin repetir el cambio. Estas comprobaciones quedan fuera del recuento permanente.

**Integridad histórica de B.** Las lecturas inicial y final del 18 de diciembre de 2026 verificaron las identidades y el aislamiento de DEV y TEST. DEV conservó 35 registros, cero sesiones, los cuatro contadores intactos y la misma huella completa `d67183804b3689856072644b702b2a7f03283d46952cdbb720df52925d670f2f`. TEST comenzó y terminó con las diez tablas vacías y huella `1c2de76611bbc02ff70d3591239a41ea0bfc0fa1d3439d27552e2050c4b02b42`. Ambos entornos terminaron sin sesiones activas y conservaron la estructura y el historial de migraciones. Las huellas inicial y final coincidieron en cada entorno y solo acreditan el estado observado durante la intervención. No hubo escrituras en DEV ni se utilizaron credenciales reales.

## Validación integral y cierre de 2.6.4.C y 2.6.4

**Dictamen favorable. Ambas actividades quedan completadas y aprobadas.** La revisión estática del formulario, el coordinador, el cliente HTTP, la ruta y el servicio transaccional concuerda con las evidencias aprobadas de A y B. El servidor confirma la restricción de acceso. El formulario valida los datos y solo envía las dos contraseñas autorizadas al endpoint existente. En TEST se comprobó la revocación de las dos sesiones previas y la nueva autenticación con la contraseña definitiva.

Se mantienen las protecciones de envío, el bloqueo de operaciones incompatibles y la limpieza conservadora ante rechazos ambiguos. Las simulaciones de pérdida de respuesta comprobaron la recuperación mediante consulta de sesión sin reenvío ni éxito inferido. No se detectaron problemas críticos ni carencias que exigieran nuevas ejecuciones.

Se conservan las 36 decisiones y la línea base de 349 pruebas satisfactorias de B, sin fallos ni omisiones. Las comprobaciones en navegador siguen siendo adicionales. En C no se repitieron pruebas ni se consultaron bases de datos. Las huellas anteriores son históricas. Siguen pendientes las validaciones con lectores de pantalla, gestores de credenciales reales y teclados virtuales en dispositivos físicos. No se acredita conformidad integral con WCAG 2.2 AA.

Este cierre adopta la [metodología incremental basada en riesgos](ROADMAP.md#metodología-de-implementación).

## Fase 03

### 3.3 · Administración de catálogos

- **DT-3.3-01.** Reutilizar el bloqueo administrativo para las escrituras breves de los siete catálogos. Serializa también cambios simultáneos de jerarquía y moneda sin introducir otro protocolo. Revisar la granularidad si se observa contención.
- **DT-3.3-02.** Identificar las altas iniciales con una clave interna estable. Omitir las ya inicializadas aunque cambie su código. Ante colisión con un registro manual cancelar la transacción sin sobrescribirlo.
- **DT-3.3-03.** Validar los códigos monetarios en servidor contra las monedas ISO 4217 disponibles en Intl de Node.js. PostgreSQL garantiza el formato y la unicidad. Los códigos de catálogo, nombres y símbolos admiten hasta 200 caracteres, salvo el código ISO de tres letras.
- **DT-3.3-04.** Actualizar el control de esquema del primer administrador a 17 claves primarias, 30 foráneas, 6 restricciones únicas, 16 CHECK y 41 índices, conservando la comprobación de columnas e historial.

### 3.4 · Administración de productos

- **DT-3.4-01.** Diferir la FK compuesta del código vigente en el SQL de la migración. Permite crear la referencia y reservar el código antes de confirmar. El registro único arbitra colisiones y se conservan los códigos de cada UUID incluso tras inactivar.
- **DT-3.4-02.** Usar el modo compartido del bloqueo administrativo para las escrituras de productos. Permite altas simultáneas y excluye cambios concurrentes de permisos y catálogos. Bloquear la referencia al editarla.
- **DT-3.4-03.** Con cacheComponents, iniciar la autorización privada con `await io()` dentro de Suspense. El registro de desarrollo mostró una lectura de fecha durante el prerenderizado de Monedas. La protección común se aplica en tiempo de petición sin cachear decisiones de acceso.
- **DT-3.4-04.** Los cinco permisos de productos se añaden al catálogo de 17 permisos. Precios, archivos y composiciones conservan el alcance de las entregas posteriores.

### 3.5 · Información técnica, comercial y documental

- **DT-3.5-01.** Conservar los decimales como cadenas hasta PostgreSQL. Validar fraccionamiento y decimales de moneda bajo el bloqueo compartido con Catálogos. Impedir reducir la precisión si invalida valores existentes. Antes de cambiar la unidad base, retirar el mínimo y el precio para que los responsables vuelvan a definirlos sin conversión implícita.
- **DT-3.5-02.** Declarar directamente sharp 0.35.6, ya instalado con Next.js, para decodificar imágenes y generar miniaturas privadas con límite de píxeles. Se mantiene la versión resuelta. Los PDF se validan estructuralmente de forma básica y se sirven como adjuntos.
- **DT-3.5-03.** Una solicitud por archivo permite acotar el cuerpo binario y confirmar cada alta de forma independiente. Se evita sobrescribir destinos mediante enlace físico en el mismo volumen y se retira el temporal antes de confirmar. Véase [recuperación](ARQUITECTURA.md#archivos-privados).
- **DT-3.5-04.** Las escrituras de ficha reutilizan autorización y transacción del producto. Los cambios técnicos, comerciales y documentales se auditan por referencia. Para adjuntos se registran identificador, tipo, tamaño e indicador de principal sin contenido, nombre original ni clave física.

### 3.6 · Composición de productos

- **DT-3.6-01.** Reutilizar el bloqueo transaccional de catálogos y productos en modo exclusivo para escrituras de composiciones. Serializar estas operaciones breves evita que dos publicaciones válidas por separado cierren un ciclo al coincidir. Los índices únicos parciales protegen el límite de un borrador y una versión vigente por referencia.
- **DT-3.6-02.** Interpretar los borradores con las unidades actuales y las versiones publicadas con sus instantáneas. Rechazar copias con unidades incompatibles y proteger las unidades usadas en composiciones vigentes. La publicación comprueba la actividad del resultado y sus componentes sin imponer capacidades adicionales.

### 3.7 · Sistema de ayuda integrado

Decisiones aprobadas por Oscar para la ayuda de Gestor Green Time.

- **AYU-01.** Ofrecer explicaciones de campo, guías contextuales y Centro de ayuda.
- **AYU-02.** Reutilizar una fuente común de conocimiento funcional en los tres niveles.
- **AYU-03.** Versionar los contenidos junto al aplicativo.
- **AYU-04.** Escribir en español comprensible para el usuario final.
- **AYU-05.** Explicar los conceptos, los criterios de negocio y los procedimientos.
- **AYU-06.** Distinguir las obligaciones de las recomendaciones y de los ejemplos ilustrativos.
- **AYU-07.** Incluir primeros pasos y una secuencia recomendada de carga inicial.
- **AYU-08.** Permitir consultas sin perder datos de formularios en curso.
- **AYU-09.** Buscar localmente por título, resumen, contenido y términos alternativos, ignorando mayúsculas y acentos.
- **AYU-10.** Permitir la navegación directa entre artículos relacionados.
- **AYU-11.** Conservar identificadores permanentes y rutas estables.
- **AYU-12.** Dar acceso a toda sesión normal sin permisos administrativos y sin exponer datos restringidos.
- **AYU-13.** Mantener la ayuda al actualizar las funciones que explica, conforme a AGENTS.md.
- **AYU-14.** Estructurar el contenido para su futura consulta por un asistente inteligente.
- **AYU-15.** Resolver la entrega inicial sin nuevas tablas, dependencias ni servicios externos.
- **AYU-16.** Validar la utilidad mediante el registro autónomo de referencias y composiciones ficticias.

### D.2 · Primer despliegue operativo

- Separar identidad de entorno y modo de Next. PROD requiere indicador explícito, origen HTTPS y raíz privada fija. Reservar la cuenta propietaria para operaciones seleccionadas desde consola. La cuenta web solo puede insertar y consultar auditoría.
- Reutilizar migraciones, sincronización, semillas y terminal protegida. Separar el alta nueva de la actualización. Conservar las rutas locales de DEV y TEST.
- Proponer Next en loopback y Caddy como único acceso LAN con autoridad privada. Usar una interrupción controlada para respaldar datos y archivos del mismo punto. Confirmar nombre, confianza, servicios, retención y destino externo en el servidor.
- Mantener el bloqueo actual. El [procedimiento central](DESPLIEGUE.md) registra el riesgo de esbuild ya conocido, el nuevo aviso de minimatch limitado al árbol de desarrollo y las verificaciones previas a la apertura.

### Criterios de la solución manufacturera

- DM-01 · Green Time será la primera implementación y entorno de validación empresarial de la solución manufacturera.
- DM-02 · Modelar conceptos generales de empresas manufactureras.
- DM-03 · Representar las particularidades de Green Time preferentemente mediante datos y configuración, no mediante código específico.
- DM-04 · No implementar funcionalidades especulativas únicamente por razones de reutilización.
- DM-05 · Realizar entregas incrementales cuando exista utilidad operativa independiente.
- DM-06 · El aplicativo también debe orientar la formalización de procesos e información empresarial.
- DM-07 · Mantener la información operativa real separada de DEV y TEST.
- DM-08 · Evaluar la extracción de una plantilla manufacturera reutilizable después de validar la solución mediante su utilización real.

La posible extracción de DM-08 es distinta de Gestor Base. Esta fase se limita a Green Time. El [modelo propuesto](MODELO_DATOS.md#fase-03) y la [arquitectura](ARQUITECTURA.md#fase-03) desarrollan las [reglas aprobadas](REGLAS_NEGOCIO.md#fase-03).

## Cierre funcional de Inventarios

Oscar aprobó los bloques A a F del [diseño de 4.1](../DISENO_FUNCIONAL_INVENTARIOS.md). Prevalece el contenido normativo aunque conserve expresiones de propuesta. Prototipos y cifras son ilustrativos. Oscar aprobó las [18 decisiones técnicas DT-INV-01 a DT-INV-18](PROPUESTA_TECNICA_INVENTARIOS.md#decisiones-técnicas-aprobadas). Se conserva allí su texto normativo. El [modelo físico](MODELO_DATOS.md#persistencia-de-inventarios) recoge las concreciones de 4.3.A. La aprobación no habilita cambios operativos.

- Un solo núcleo documental para iniciales, ajustes de entrada y salida y transferencias inmediatas. Existencias propias por ubicación, historial inalterable, series individuales y custodia externa. Sin reservas, tránsito, lotes, vencimientos, automatización de códigos o etiquetas, garantías ni planificación de abastecimiento.
- Promedio móvil global para referencias ordinarias y costo individual por unidad serializada, en moneda base. Separar costo, precio de venta y costo teórico de composición. La valoración es operativa. Los informes contables oficiales requieren validación del contador. Quedan diferidos métodos alternativos, cambio de divisas, revalorización histórica y efectos contables.
- Las siete funciones comparten autorización efectiva y ayuda. Sin permisos individuales por bodega, tablero independiente, aplicación móvil separada, PDF a medida ni Excel especializado.

## Terceros y operaciones posteriores

Decisiones aprobadas para orientar las fases siguientes, sin anticipar entidades ni procesos en 04.

- **05**. Centralizar la identidad de cada tercero y admitir perfiles independientes y simultáneos de cliente, proveedor y distribuidor. La asociación cliente–distribuidor es preferencial y no exclusiva. Conservar contacto y ubicación suficientes para despachos. Vincular posteriormente cada ubicación de distribuidor en la bodega virtual de consignación sin reemplazar su identidad ni perder historial.
- **06 y 07**. Incorporar adquisiciones, transformaciones externas, consumos, resultados, identificación de fabricación y costos reales en los procesos que los originan. Mantener separados custodia y transformación.
- **08**. Admitir ventas directas de Green Time, descuentos preferenciales configurables y ajustes comerciales autorizados y auditados. Distinguir comprador, distribuidor asociado y beneficiario de comisión. Modalidades de contado y crédito. Habilitar crédito cuando el comprador sea distribuidor y exigir vencimiento futuro al confirmar la venta a crédito. Distinguir esa venta de una entrega en consignación, que conserva la propiedad de Green Time y por sí sola no genera venta, cartera ni comisión.
- **08 y 09**. Separar venta, despacho, recaudo, facturación y liquidación de comisiones. Priorizar la operación sobre un sistema contable completo. Resolver en gestión financiera el tratamiento de períodos anteriores.
