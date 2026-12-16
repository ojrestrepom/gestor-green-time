# Modelo de datos de Gestor Green Time

## Administración y seguridad · Actividad 2.2.2

**Diseño lógico aprobado.** Este documento evolutivo cubre únicamente administración y seguridad. Ninguna tabla se creó durante esta actividad. Quedan pendientes el contraste del esquema físico con el generador oficial de Better Auth 1.7.30 y la prueba de integración transaccional. Véanse las [decisiones](DECISIONES.md) y las [reglas de negocio](REGLAS_NEGOCIO.md).

## Lectura del modelo

- Tablas en plural y columnas en snake_case. Las propiedades TypeScript se expresan en camelCase. Se usan UUID nativos para identidades, códigos técnicos estables para permisos y claves compuestas para asociaciones.
- Los instantes son TIMESTAMPTZ. Las propuestas físicas se revisarán antes de generar migraciones versionadas con Drizzle Kit. PostgreSQL impondrá claves, unicidad, obligatoriedad y restricciones de integridad. Las PK y restricciones UNIQUE ya aportan índices.
- **Inicial** distingue valores predeterminados de PostgreSQL (PG), valores de Better Auth (BA) y valores gestionados por Drizzle (ORM). «Entrada» requiere un valor al insertar, sin predeterminado. NULL significa opcional sin otro valor inicial. Un valor inicial de PG no actualiza por sí solo la fecha de modificación.
- Las opciones físicas no fijadas por la actividad, incluidos índices complementarios, acciones referenciales del RBAC y valores iniciales de auditoría, son propuestas. Se propone mantener estables las claves referenciadas y restringir su actualización.
- Antes de la primera migración, comparar modelos, claves, tipos, nombres, índices, nulabilidad y valores iniciales con la salida del generador para las opciones elegidas. Revisar especialmente UUID, zona horaria, campos adicionales y actualizaciones de fechas.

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

Derivar `name` de `firstName` y `lastName` en cada escritura de nombres. Prohibir su edición independiente. Normalizar el correo eliminando espacios externos y convirtiéndolo a minúsculas. Reforzar UNIQUE con un CHECK de forma normalizada en PostgreSQL y probar equivalencia de normalización con la aplicación. La búsqueda por correo aprovecha el índice único.

Las referencias al propio usuario admiten NULL para el arranque. Se propone RESTRICT ante eliminación para conservar responsables. No permitir edición directa desde el cliente de identidad, controles de seguridad ni auditoría. No guardar hashes aquí. El vencimiento es opcional para la entidad, pero debe constar al emitir una clave temporal.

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

Los índices de PK y código cubren identificación y búsqueda. Propuesta de RESTRICT para ambas FK de auditoría. Proteger los roles esenciales ante cambios de estado, identidad y permisos que comprometan la administración.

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

PK compuesta `(user_id, role_id)` para evitar duplicados y consultar roles por usuario. Propuesta de índice inverso en `role_id` para evaluar usuarios afectados y RESTRICT en las tres FK. Auditar también los retiros.

### role_permissions

Green Time vincula permisos reconocidos a roles.

| Columna | TypeScript | Tipo PG | Obligatoria | Inicial | Uso |
| --- | --- | --- | --- | --- | --- |
| `role_id` | `roleId` | UUID | Sí | Entrada | FK a roles.id |
| `permission_code` | `permissionCode` | TEXT | Sí | Entrada | FK a permissions.code |
| `assigned_at` | `assignedAt` | TIMESTAMPTZ | Sí | PG now() | Momento de asignación |
| `assigned_by` | `assignedBy` | UUID | No | NULL | FK a users.id, actor de la asignación |

PK compuesta `(role_id, permission_code)` para evitar duplicados y consultar permisos por rol. Propuesta de índice en `permission_code` para revisar impacto de cambios y RESTRICT en las tres FK. El retiro explícito de una asignación debe preservar su historial en auditoría.

## Protección de acceso y auditoría

### rate_limits

Better Auth 1.7.30 gestionará el modelo lógico `rateLimit` con almacenamiento en PostgreSQL y nombre físico proyectado `rate_limits`. La evaluación 2.2.1 confirmó la necesidad de la tabla sin detallar sus atributos. Quedan pendientes de verificación con el generador oficial las propiedades, columnas, tipos, obligatoriedad, valores iniciales, claves, restricciones e índices. No se presupone una relación con usuarios.

Comprobar que los contadores persisten tras reinicios, que solicitudes concurrentes no pierden incrementos y que la expiración o limpieza respeta la ventana configurada. Evaluar límites por IP y cuenta, la protección de identificadores y el control independiente de llamadas directas a `auth.api`.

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

Se propone RESTRICT para la FK del actor. El par tipo e identificador admite distintas entidades y no constituye una FK a una tabla concreta. Sin unicidad adicional. Se proponen índices en `(entity_type, entity_id, created_at)` y `(actor_id, created_at)` para reconstruir historiales por entidad o responsable.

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
    verifications
    rate_limits
```
