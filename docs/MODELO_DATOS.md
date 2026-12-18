# Modelo de datos de Gestor Green Time

## Administración y seguridad · Cierre de la actividad 2.3.3

**Diseño lógico aprobado.** Este documento evolutivo cubre únicamente administración y seguridad. Los diez modelos Drizzle tienen estructuras físicas en el esquema `public` de `green_time_dev` tras aplicar la [primera migración SQL](../drizzle/0000_initial_administration.sql). Véanse las [decisiones](DECISIONES.md) y las [reglas de negocio](REGLAS_NEGOCIO.md).

## Verificación física en desarrollo

PostgreSQL 18.3 confirmó que `green_time_app` es propietario de las diez tablas. Los recuentos al cierre excluyen el historial interno de Drizzle.

| Tabla | Columnas | Índices físicos | Filas |
| --- | ---: | ---: | ---: |
| accounts | 13 | 2 | 0 |
| audit_logs | 8 | 3 | 0 |
| permissions | 4 | 1 | 0 |
| rate_limits | 4 | 2 | 0 |
| role_permissions | 4 | 2 | 0 |
| roles | 10 | 2 | 0 |
| sessions | 8 | 3 | 0 |
| user_roles | 4 | 2 | 0 |
| users | 17 | 2 | 0 |
| verifications | 6 | 2 | 0 |
| **Total** | **78** | **21** | **0** |

El catálogo confirma 10 claves primarias (2 compuestas), 13 claves foráneas, 4 restricciones UNIQUE, 53 NOT NULL y los CHECK `users_email_normalized` y `users_name_derived`. Las claves primarias y UNIQUE aportan 14 índices y hay 7 índices explícitos.

La verificación inicial confirmó la estructura sin probar escrituras. Posteriormente se verificaron en TEST la infraestructura RBAC y la inserción transaccional de auditoría. Siguen pendientes la protección del último administrador y los privilegios de auditoría en PostgreSQL. Ver las [decisiones técnicas](DECISIONES.md).

## Lectura del modelo

- Tablas en plural y columnas en snake_case. Las propiedades TypeScript se expresan en camelCase. Se usan UUID nativos para identidades, códigos técnicos estables para permisos y claves compuestas para asociaciones.
- Los instantes son TIMESTAMPTZ. Drizzle Kit usará el esquema revisado para futuras migraciones versionadas. PostgreSQL impone claves, unicidad, obligatoriedad y restricciones de integridad. Las PK y restricciones UNIQUE ya aportan índices.
- **Inicial** distingue valores predeterminados de PostgreSQL (PG), valores de Better Auth (BA) y valores gestionados por Drizzle (ORM). «Entrada» requiere un valor al insertar, sin predeterminado. NULL significa opcional sin otro valor inicial. Un valor inicial de PG no actualiza por sí solo la fecha de modificación.
- Todas las FK tienen ON UPDATE RESTRICT. Las acciones de borrado se detallan por tabla. Los índices adicionales son B-tree. Los UUID de PK usan defaultRandom() de Drizzle, equivalente a gen_random_uuid() de PostgreSQL.
- El generador auth@1.7.30 produjo cinco modelos con `usePlural`. El adaptador usa las claves TypeScript del esquema de Drizzle. Las otras cinco tablas son propias de Green Time.

| Modelo lógico | Exportación | Tabla |
| --- | --- | --- |
| user | users | users |
| account | accounts | accounts |
| session | sessions | sessions |
| verification | verifications | verifications |
| rateLimit | rateLimits | rate_limits |

El generador usa TIMESTAMP sin zona. Creación, modificación, último acceso y vencimientos de tokens, credenciales, verificaciones y sesiones representan instantes. Se conservan como Date en TypeScript y se almacenarán con zona horaria. Verificar la ida y vuelta con PostgreSQL. Se normalizaron los nombres de índices y se hizo explícita la restricción de actualización de las FK. Se conservan las FK físicas sin exportar los auxiliares de navegación `relations` del CLI. No se han habilitado consultas relacionales de Better Auth.

## Identidad y autenticación

### users

Identidad única compartida. Better Auth gestiona los campos base. El servicio de usuarios de Green Time gestiona el perfil, la actividad, la política de acceso y la auditoría.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | UUID | Sí | PG gen_random_uuid() | PK de usuario |
| `name` | `name` | TEXT | Sí | Entrada | Nombre completo derivado |
| `email` | `email` | TEXT | Sí | Entrada | Correo normalizado, UNIQUE |
| `email_verified` | `emailVerified` | BOOLEAN | Sí | PG false | Verificación real del correo |
| `image` | `image` | TEXT | No | NULL | Referencia de imagen |
| `created_at` | `createdAt` | TIMESTAMPTZ | Sí | PG now() | Creación |
| `updated_at` | `updatedAt` | TIMESTAMPTZ | Sí | PG now() | Modificación, actualización por ORM |
| `first_name` | `firstName` | TEXT | Sí | Entrada | Nombres obligatorios |
| `last_name` | `lastName` | TEXT | Sí | Entrada | Apellidos obligatorios |
| `phone` | `phone` | TEXT | No | NULL | Teléfono |
| `job_title` | `jobTitle` | TEXT | No | NULL | Cargo |
| `is_active` | `isActive` | BOOLEAN | Sí | PG false | Acceso habilitado solo al completar el alta |
| `last_login_at` | `lastLoginAt` | TIMESTAMPTZ | No | NULL | Último inicio de sesión correcto |
| `must_change_password` | `mustChangePassword` | BOOLEAN | Sí | PG true | Cambio obligatorio pendiente |
| `temporary_password_expires_at` | `temporaryPasswordExpiresAt` | TIMESTAMPTZ | No | NULL | Vencimiento de la contraseña temporal |
| `created_by` | `createdBy` | UUID | No | NULL | FK a users.id, responsable del alta |
| `updated_by` | `updatedBy` | UUID | No | NULL | FK a users.id, responsable de la modificación |

Derivar `name` de `firstName` y `lastName` en cada escritura de nombres. Prohibir su edición independiente. Normalizar el correo eliminando espacios externos y convirtiéndolo a minúsculas. El CHECK `users_email_normalized` exige minúsculas y excluye espacios en los extremos. Better Auth convierte el correo a minúsculas. El flujo privado deberá recortarlo previamente y enviar el nombre completo. El CHECK `users_name_derived` exige nombres, un espacio y apellidos concatenados. Comprobar la equivalencia de normalización y las escrituras reales antes de habilitar altas. La búsqueda por correo aprovecha el índice único.

Las referencias al propio usuario admiten NULL para el arranque. Se usa RESTRICT ante eliminación para conservar responsables. No permitir edición directa desde el cliente de identidad, controles de seguridad ni auditoría. No guardar hashes aquí. El vencimiento es opcional para la entidad, pero debe constar al emitir una clave temporal.

### accounts

Better Auth gestiona el vínculo con el proveedor y la credencial. La referencia local usa `providerId = credential` y representa el identificador del usuario como texto en `accountId`.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | UUID | Sí | PG gen_random_uuid() | PK de cuenta |
| `account_id` | `accountId` | TEXT | Sí | Entrada | Identidad textual ante el proveedor |
| `provider_id` | `providerId` | TEXT | Sí | Entrada | Identificador del proveedor |
| `user_id` | `userId` | UUID | Sí | Entrada | FK a users.id |
| `access_token` | `accessToken` | TEXT | No | NULL | Token de acceso externo |
| `refresh_token` | `refreshToken` | TEXT | No | NULL | Token de renovación externo |
| `id_token` | `idToken` | TEXT | No | NULL | Token de identidad externo |
| `access_token_expires_at` | `accessTokenExpiresAt` | TIMESTAMPTZ | No | NULL | Vencimiento del acceso externo |
| `refresh_token_expires_at` | `refreshTokenExpiresAt` | TIMESTAMPTZ | No | NULL | Vencimiento de la renovación |
| `scope` | `scope` | TEXT | No | NULL | Alcances del proveedor |
| `password` | `password` | TEXT | No | NULL | Solo hash oficial de Better Auth, necesario para la credencial local |
| `created_at` | `createdAt` | TIMESTAMPTZ | Sí | PG now() | Creación |
| `updated_at` | `updatedAt` | TIMESTAMPTZ | Sí | ORM al insertar y actualizar, sin DEFAULT PG | Última modificación |

Índice en `user_id` para buscar credenciales del usuario. FK con ON DELETE CASCADE según el núcleo. La PK es la única unicidad confirmada. Validar técnicamente UNIQUE sobre `(provider_id, account_id)` antes de incorporarla. Mantener los campos opcionales del proveedor aunque OAuth quede fuera del alcance. Excluir hashes y tokens de toda respuesta y auditoría.

### sessions

Better Auth administra las sesiones persistentes. Green Time coordina su revocación y comprueba el acceso en cada solicitud.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | UUID | Sí | PG gen_random_uuid() | PK de sesión |
| `expires_at` | `expiresAt` | TIMESTAMPTZ | Sí | BA al emitir | Vencimiento absoluto desde la emisión |
| `token` | `token` | TEXT | Sí | BA al emitir | Token de sesión, UNIQUE |
| `created_at` | `createdAt` | TIMESTAMPTZ | Sí | PG now() | Emisión |
| `updated_at` | `updatedAt` | TIMESTAMPTZ | Sí | ORM al insertar y actualizar, sin DEFAULT PG | Última modificación |
| `ip_address` | `ipAddress` | TEXT | No | NULL | IP asociada |
| `user_agent` | `userAgent` | TEXT | No | NULL | Identificación del cliente |
| `user_id` | `userId` | UUID | Sí | Entrada | FK a users.id |

Índice en `user_id` para consultar o revocar todas las sesiones del usuario. FK con ON DELETE CASCADE según el núcleo. El índice único de token permite localizar una sesión. Proteger token, IP y agente de usuario. No registrar tokens ni usar sesiones en cachés compartidas. Las cascadas de cuentas y sesiones no autorizan el borrado ordinario de usuarios.

### verifications

Better Auth conserva comprobaciones temporales independientes, aunque inicialmente no se exija verificar el correo.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | UUID | Sí | PG gen_random_uuid() | PK de verificación |
| `identifier` | `identifier` | TEXT | Sí | Entrada | Identificador de la comprobación |
| `value` | `value` | TEXT | Sí | Entrada | Valor temporal protegido |
| `expires_at` | `expiresAt` | TIMESTAMPTZ | Sí | BA al emitir | Vencimiento |
| `created_at` | `createdAt` | TIMESTAMPTZ | Sí | PG now() | Creación |
| `updated_at` | `updatedAt` | TIMESTAMPTZ | Sí | PG now() | Modificación, actualización por ORM |

Índice de búsqueda en `identifier` sin unicidad adicional a la PK. Sin FK ni acciones referenciales. No divulgar el valor ni aceptar verificaciones vencidas.

## Autorización propia

### roles

Green Time administra los roles desde el aplicativo. Los indicadores deben indicarse expresamente al crear el rol.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | UUID | Sí | PG gen_random_uuid() | PK de rol |
| `code` | `code` | TEXT | Sí | Entrada | Código único, UNIQUE |
| `name` | `name` | TEXT | Sí | Entrada | Nombre visible |
| `description` | `description` | TEXT | No | NULL | Descripción |
| `is_system` | `isSystem` | BOOLEAN | Sí | Entrada | Identifica un rol protegido del sistema |
| `is_active` | `isActive` | BOOLEAN | Sí | Entrada | Determina si aporta permisos |
| `created_at` | `createdAt` | TIMESTAMPTZ | Sí | PG now() | Creación |
| `updated_at` | `updatedAt` | TIMESTAMPTZ | Sí | PG now() | Modificación, actualización por ORM |
| `created_by` | `createdBy` | UUID | No | NULL | FK a users.id, creador |
| `updated_by` | `updatedBy` | UUID | No | NULL | FK a users.id, último responsable |

Los índices de PK y código cubren identificación y búsqueda. ON DELETE RESTRICT para ambas FK de auditoría. Proteger los roles esenciales ante cambios de estado, identidad y permisos que comprometan la administración.

### permissions

El código desplegado define el catálogo. Green Time lo sincroniza de forma idempotente en PostgreSQL.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `code` | `code` | TEXT | Sí | Entrada | PK textual estable |
| `name` | `name` | TEXT | Sí | Entrada | Nombre del permiso |
| `description` | `description` | TEXT | No | NULL | Explicación del alcance |
| `module` | `module` | TEXT | Sí | Entrada | Módulo al que pertenece |

Sin FK. La PK cubre la consulta por código. La presencia de una fila desconocida por el código desplegado nunca concede acceso.

### user_roles

Green Time registra la asignación de roles a usuarios.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `user_id` | `userId` | UUID | Sí | Entrada | FK a users.id |
| `role_id` | `roleId` | UUID | Sí | Entrada | FK a roles.id |
| `assigned_at` | `assignedAt` | TIMESTAMPTZ | Sí | PG now() | Momento de asignación |
| `assigned_by` | `assignedBy` | UUID | No | NULL | FK a users.id, actor de la asignación |

PK compuesta `(user_id, role_id)` para evitar duplicados y consultar roles por usuario. Índice inverso en `role_id` para evaluar usuarios afectados y RESTRICT en las tres FK. Auditar también los retiros.

### role_permissions

Green Time vincula permisos reconocidos a roles.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `role_id` | `roleId` | UUID | Sí | Entrada | FK a roles.id |
| `permission_code` | `permissionCode` | TEXT | Sí | Entrada | FK a permissions.code |
| `assigned_at` | `assignedAt` | TIMESTAMPTZ | Sí | PG now() | Momento de asignación |
| `assigned_by` | `assignedBy` | UUID | No | NULL | FK a users.id, actor de la asignación |

PK compuesta `(role_id, permission_code)` para evitar duplicados y consultar permisos por rol. Índice en `permission_code` para revisar impacto de cambios y RESTRICT en las tres FK. El retiro explícito de una asignación debe preservar su historial en auditoría.

## Protección de acceso y auditoría

### rate_limits

El generador de Better Auth 1.7.30 confirmó los cuatro campos del limitador persistente. No hay FK ni índices adicionales. La PK y la clave única cubren las búsquedas.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | UUID | Sí | PG gen_random_uuid() | PK del contador |
| `key` | `key` | TEXT | Sí | Entrada | Clave única del límite |
| `count` | `count` | INTEGER | Sí | Entrada | Contador nativo o admisiones de la dimensión propia |
| `last_request` | `lastRequest` | BIGINT | Sí | Aplicación | Milisegundos Unix sin DEFAULT PG. Última admisión nativa o vencimiento propio |

El limitador utiliza diferencias numéricas en milisegundos. Convertir este campo a TIMESTAMPTZ rompería el contrato del adaptador.

Las claves propias `ggt:v1:` usan HMAC y ventanas fijas. Las claves nativas incluyen el separador `|`. Consultar la [semántica de concurrencia y limpieza](ARQUITECTURA.md#seguridad-http-de-autenticación). Verificar la continuidad entre reinicios en el despliegue.

### audit_logs

Green Time conserva la evidencia de operaciones administrativas exitosas. En la operación ordinaria solo se permiten inserciones, sin edición ni eliminación. La interfaz de consulta queda fuera de esta etapa.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | UUID | Sí | PG gen_random_uuid() | PK del registro |
| `actor_id` | `actorId` | UUID | No | NULL | FK a users.id, opcional en la creación inicial |
| `action` | `action` | TEXT | Sí | Entrada | Código técnico de operación |
| `entity_type` | `entityType` | TEXT | Sí | Entrada | Tipo de entidad afectada |
| `entity_id` | `entityId` | TEXT | Sí | Entrada | UUID representado como texto o código textual |
| `previous_values` | `previousValues` | JSONB | No | NULL | Selección de valores anteriores permitidos |
| `new_values` | `newValues` | JSONB | No | NULL | Selección de valores nuevos permitidos |
| `created_at` | `createdAt` | TIMESTAMPTZ | Sí | PG now() | Instante del evento |

Se usa RESTRICT para la FK del actor. El par tipo e identificador admite distintas entidades y no constituye una FK a una tabla concreta. Sin unicidad adicional. Se definieron índices en `(entity_type, entity_id, created_at)` y `(actor_id, created_at)` para reconstruir historiales por entidad o responsable.

Construir ambos JSONB mediante listas explícitas de atributos permitidos por operación. Nunca copiar objetos completos ni guardar contraseñas, hashes, tokens, cookies, secretos o credenciales. Confirmar la operación y su auditoría en una misma transacción cuando corresponda. Los intentos fallidos pertenecen a eventos de seguridad separados.

## Diagrama entidad-relación

Las etiquetas identifican la FK del lado dependiente. Las líneas continuas representan relaciones que forman parte de la PK dependiente. Las dos entidades aisladas carecen de relaciones confirmadas.

```mermaid
erDiagram
    users ||..o{ accounts : user_id
    users ||..o{ sessions : user_id
    users |o..o{ users : created_by
    users |o..o{ users : updated_by
    users |o..o{ roles : created_by
    users |o..o{ roles : updated_by
    users ||--o{ user_roles : user_id
    roles ||--o{ user_roles : role_id
    users |o..o{ user_roles : assigned_by
    roles ||--o{ role_permissions : role_id
    permissions ||--o{ role_permissions : permission_code
    users |o..o{ role_permissions : assigned_by
    users |o..o{ audit_logs : actor_id
    verifications {
        uuid id PK
        text identifier
    }
    rate_limits {
        uuid id PK
        text key UK
        integer count
        bigint last_request
    }
```
