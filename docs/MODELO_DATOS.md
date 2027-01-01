# Modelo de datos de Gestor Green Time

## Administración y seguridad · Cierre de la actividad 2.3.3

**Diseño lógico aprobado.** Esta sección cubre administración y seguridad. Los diez modelos Drizzle tienen estructuras físicas en el esquema `public` de `green_time_dev` tras aplicar la [primera migración SQL](../drizzle/0000_initial_administration.sql). Véanse las [decisiones](DECISIONES.md) y las [reglas de negocio](REGLAS_NEGOCIO.md).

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

## Fase 03

Diseño lógico de 3.2 para [las reglas aprobadas](REGLAS_NEGOCIO.md#fase-03). Las siete tablas de 3.3 están desplegadas en DEV y TEST mediante [0001_catalogs](../drizzle/0001_catalogs.sql). Las dos de 3.4 se aplicaron en ambos entornos mediante [0002_products](../drizzle/0002_products.sql). En 3.5 se aplicó [0003_product_information](../drizzle/0003_product_information.sql). En 3.6 se aplicó [0004_product_boms](../drizzle/0004_product_boms.sql) en ambos entornos. El esquema de fase 03 suma 23 tablas, 23 PK, 54 FK, 10 restricciones únicas, 31 CHECK y 62 índices. Las FK usan UUID y conservación restrictiva, salvo donde se indica otra clave. Los campos son obligatorios salvo los marcados con `?`. Los textos son `text`, con rechazo de cadenas obligatorias vacías tras recortar. Los estados enumerados se limitan con CHECK.

Cada entidad tiene `id uuid` PK generado, salvo las excepciones expresas. Incorporar `created_at` y `updated_at` timestamptz, `created_by` y `updated_by` FK a users siguiendo el patrón de roles. Solo la inicialización técnica puede carecer de actor. En registros inmutables basta la creación. Los eventos se integran en audit_logs. Indexar FK de búsqueda inversa que no encabecen ya una clave o índice. Para listas usar orden estable por nombre e id.

### 3.3 · Catálogos

En units_of_measure y currencies, `seed_key text` es opcional y único por tabla. Identifica cada alta del inicializador independientemente de su código comercial. La API no lo expone ni acepta cambios de ese atributo.

Las siete tablas comparten `code`, `name`, `is_active boolean`. Guardar códigos recortados y exigir unicidad por tabla incluso inactivos mediante índice único sobre `upper(code)`, salvo el ámbito local indicado. Los cambios de código conservan el UUID y quedan auditados.

| Tabla | Columnas adicionales e integridad |
| --- | --- |
| units_of_measure | symbol, magnitude (COUNT, MASS, LENGTH, AREA, VOLUME, TIME, OTHER), allows_fractions boolean |
| product_categories | parent_id? FK a la misma tabla, distinto de id. Índice por superior |
| expense_categories | Misma estructura jerárquica en su propia tabla |
| warehouses | kind (PHYSICAL, VIRTUAL) |
| warehouse_locations | warehouse_id FK a warehouses, is_general boolean. Único por (warehouse_id, upper(code)) e índice único por warehouse_id donde is_general |
| supplier_categories | Sin superior. La asociación muchos a muchos con proveedores corresponde a fase 05 |
| currencies | code de tres letras ASCII mayúsculas validado contra ISO 4217, symbol, decimal_places smallint ≥ 0, is_base boolean. CHECK de base activa e índice único parcial sobre is_base donde sea verdadero |

Crear bodega y ubicación General en una transacción. El indicador interno identifica la ubicación aunque cambie su código. El alta de otras ubicaciones no admite ese indicador. En cada jerarquía serializar cambios de superior con el bloqueo asesor transaccional administrativo compartido antes de leer en READ COMMITTED. Recorrer los ancestros propuestos mediante CTE recursiva y rechazar si aparece el nodo editado. El CHECK directo cubre solo la autorreferencia.

Inicializar COP como base de Green Time. Después de inicializar, conservar exactamente una base mediante operación exclusiva de sustitución bajo bloqueo transaccional común con la inicialización y los cambios de estado. Verificar destino activo, retirar la marca anterior y marcar la nueva en la misma transacción. Rechazar la inactivación de la base sin sustitución. No reinterpretar importes ni gestionar tasas de cambio.

### 3.4 · Referencias y códigos

La migración añade la secuencia global `product_code_seq` y declara `product_current_code` como DEFERRABLE INITIALLY DEFERRED en el SQL revisado. Preservar ambos detalles al revisar migraciones futuras. El esquema de 3.4 tenía 19 PK, 37 FK, 7 restricciones únicas, 20 CHECK y 47 índices. La información comercial se incorporó en 3.5.

**products** incluye name (1–200 caracteres), description? (hasta 2.000), category_id FK a product_categories, base_unit_id FK a units_of_measure, current_code y is_active boolean. Nombre no único. Indexar (category_id, name, id) y (name, id). Usar cinco booleanos obligatorios. Solo tracks_inventory inicia en true. is_purchasable, is_manufacturable, is_sellable y requires_serial_number inician en false. Única dependencia entre ellos: `CHECK (NOT requires_serial_number OR tracks_inventory)`. No guardar saldos ni números de serie.

**product_codes** sustituye el historial separado. Cada código reservado permanece ligado a una referencia. Usar code text PK, product_id FK a products, metadatos de creación y UNIQUE(product_id, code) como destino de la FK compuesta de products(id, current_code). Esta última es diferible, inicialmente diferida. Al confirmar, toda referencia tiene exactamente un código vigente propio. Los restantes son históricos. El servicio nunca elimina ni reasigna reservas. La auditoría conserva la secuencia temporal de cambios, incluso si se vuelve a un código propio.

1. Recortar espacios exteriores, admitir únicamente letras ASCII, dígitos, punto, guion y guion bajo, convertir a mayúsculas y exigir en PostgreSQL `^[A-Z0-9._-]{1,50}$` con comparación C.
2. Para alta, generar UUID e insertar el producto con el candidato dentro de la transacción. Para cambio, bloquear el producto con FOR UPDATE. Reservar mediante INSERT ON CONFLICT (code) DO NOTHING RETURNING. Una colisión manual con otra referencia revierte la operación. En un cambio solo puede recuperarse una reserva de la misma referencia.
3. Para generación automática usar nextval de una secuencia bigint global desde 1. Prefijar PRD- y rellenar a la izquierda hasta **al menos** cinco dígitos, sin truncar (PRD-00001, PRD-100000). Ante colisión avanzar al siguiente valor y repetir la reserva. Se admiten saltos. Actualizar current_code al candidato reservado, auditar y confirmar juntos. La PK arbitra también carreras manuales y automáticas.
4. Buscar por nombre o por EXISTS sobre las reservas del producto, sin duplicar referencias. El índice de la PK resuelve igualdad de código. Evaluar índices adicionales para búsquedas parciales solo con evidencia de volumen.

### 3.5 · Información complementaria

La migración mantiene los cuatro campos nuevos en NULL en las referencias existentes. Las cantidades y precios son no negativos. Las especificaciones y los archivos tienen UUID y metadatos de creación y actualización. La clave física es un UUID único distinto del identificador público. El esquema verificado incluye 21 PK, 44 FK, 8 restricciones únicas, 26 CHECK y 54 índices.

Usar `numeric` exacto sin redondeo implícito y rechazar valores no finitos. Intercambiar decimales como cadenas. Validar cantidades enteras cuando la unidad no admite fracciones y respetar los decimales de la moneda al registrar precios.

- **products** añade minimum_stock? numeric en unidad base (NULL sin definir, cero explícito), reference_sale_price? numeric por unidad base, sale_currency_id? FK a currencies y sale_price_includes_tax? boolean. CHECK con num_nonnulls de los tres campos de precio en (0, 3). El indicador false es válido. Sin saldo, costo ni rentabilidad en el maestro.
- **product_specifications** incluye product_id FK a products, name, value, unit? de texto libre y sort_order integer. Índice (product_id, sort_order, id).
- **product_files** incluye product_id FK a products, kind (IMAGE, DOCUMENT), original_name, storage_key único, media_type, size_bytes bigint positivo e is_primary boolean. CHECK de correspondencia entre clase y MIME, principal solo para IMAGE. Índice por product_id y único parcial por product_id donde is_primary. Cambiar la principal bajo bloqueo del producto en una transacción. Los binarios permanecen fuera de PostgreSQL.

### 3.6 · Composición teórica

| Tabla | Atributos y restricciones |
| --- | --- |
| product_boms | product_id FK a products, version integer positiva, output_quantity numeric positiva, description?, status (DRAFT, ACTIVE, ARCHIVED), published_at? timestamptz, published_by? FK a users. UNIQUE(product_id, version). Dos índices únicos parciales por product_id, uno para DRAFT y otro para ACTIVE. Los dos datos de publicación son nulos solo en borrador y obligatorios en los otros estados |
| product_bom_items | bom_id FK a product_boms, component_id FK a products, quantity numeric positiva, notes?, sort_order integer. UNIQUE(bom_id, component_id). Índices por component_id y (bom_id, sort_order, id) |

Congelar al publicar, en encabezado y en cada línea, `unit_id` FK a units_of_measure, unit_code, unit_name, unit_symbol, unit_magnitude y unit_allows_fractions boolean. Estos campos son nulos en borrador y se completan juntos al publicar. Leer las instantáneas para interpretar cantidades publicadas. Las líneas identifican referencias, sin fijar una versión hija para la fabricación real.

Bajo bloqueo de la referencia resultante asignar la siguiente versión (máxima + 1, desde 1). Copiar a borrador genera cabecera y detalles nuevos sin metadatos de publicación. Comprobar las unidades de origen antes de copiar cantidades. Serializar las ediciones mediante bloqueo del encabezado y verificar DRAFT antes de escribir.

**Publicación transaccional**

1. Serializar publicaciones con un bloqueo asesor transaccional exclusivo para el grafo, adquirido antes de consultar en READ COMMITTED. Coordinar con ese bloqueo los cambios de unidad, fraccionamiento, estado y capacidades que puedan afectar la validación. Bloquear el borrador y releer su detalle bajo bloqueo. Revalidar autorización.
2. Comprobar al menos una línea, resultado y componentes activos, cantidades positivas y compatibles con sus unidades base, sin duplicados ni componente igual al resultado.
3. Recorrer desde los componentes las aristas ACTIVE con una CTE recursiva que elimine repetidos (UNION sobre UUID). Excluir la salida anterior del resultado que se sustituye. Si el recorrido alcanza el resultado, cancelar. El bloqueo evita que dos publicaciones simultáneas introduzcan juntas un ciclo.
4. Archivar la vigente anterior si existe y activar el borrador con instantáneas, responsable, fecha y auditoría. Cualquier fallo revierte todo. La transición ACTIVE a ARCHIVED solo cambia estado y metadatos de transición. Ningún servicio edita líneas o contenido ya publicado.

Ante cambios posteriores, comprobar usos como resultado y componente. Impedir reinterpretar una cantidad vigente mediante cambio de unidad base o magnitud y rechazar fraccionamiento incompatible con mínimos o cantidades vigentes. Revisar también los importes por unidad y mínimos al cambiar de base, sin conversiones implícitas. Conservar las versiones históricas mediante sus instantáneas. Los cambios de estado o capacidades no reescriben composiciones ni crean dependencias nuevas. Señalar referencias inactivas y volver a validar en cada operación. Las restricciones derivadas de movimientos, órdenes, series y costos corresponden a sus módulos.

## Inventarios

Modelo conceptual aprobado en [4.1](../DISENO_FUNCIONAL_INVENTARIOS.md). Las estructuras físicas, escalas, índices y mecanismos de bloqueo se aprobaron en [4.2](PROPUESTA_TECNICA_INVENTARIOS.md).

| Concepto | Relación y significado |
| --- | --- |
| Referencia | Producto activo con control de inventario, unidad base y regla de fracciones existentes. El mínimo se evalúa sobre el total interno. |
| Custodia | Una bodega física o virtual contiene ubicaciones, incluida General. La ubicación identifica su bodega. Las existencias externas siguen siendo propias. Sin tercer nivel ni tercero provisional. |
| Documento | Un responsable y varias líneas de producto. Un origen de conteo o ajuste y, para transferir, dos ubicaciones distintas. Conservar fecha de conteo, registro, confirmador, instante efectivo, motivo y documento corregido según proceda. |
| Inicialización | Constancia única por referencia y ubicación, incluso si se contó cero. Una combinación con movimiento previo tampoco admite inicial. |
| Movimiento y existencia | Cada línea confirmada positiva produce un movimiento firmado o dos opuestos en traslado. El saldo local es la suma del historial. La ausencia de movimiento e inicialización significa conteo pendiente. |
| Unidad individual | Una referencia tiene muchas unidades posibles. Cada unidad conserva identidad, serie actual y anteriores, alta, observación, estado e historial de movimientos. Una ubicación en inventario y ninguna fuera. |
| Valoración | La entrada conserva costo original opcional, calidad y observación de origen. El costo vigente pertenece a la referencia ordinaria global o a la unidad individual. Salidas conservan la valoración al confirmar. |
| Evento de corrección | Compensación física vinculada o cambio auditado de serie o valoración. Los dos últimos preservan cantidades, ubicaciones y movimientos. Conservar antes, después, causa, actor, fecha e impacto económico cuando corresponda. |

## Persistencia de Inventarios

La [migración 0005](../drizzle/0005_inventory.sql) materializa las trece entidades del [diseño aprobado](PROPUESTA_TECNICA_INVENTARIOS.md) y añade description opcional a warehouses y warehouse_locations. El [modelo Drizzle](../src/server/models/inventory.model.ts) se exporta por schema.ts. La sexta migración lleva el total a 36 tablas, 36 PK, 88 FK, 23 restricciones únicas, 45 CHECK y 97 índices, incluidos los de restricciones. Añade tres secuencias y trece disparadores. Las secuencias y funciones se mantienen en SQL, igual que la numeración previa de productos fuera del conjunto de tablas exportadas.

- Se reservan 18 enteros y seis decimales para cantidades de línea, movimientos y costos unitarios. Los saldos y cantidades consolidadas admiten 30 enteros y seis decimales. Los importes admiten 48 enteros y doce decimales para contener el producto de saldo y costo. Se usan numeric sin escala coercitiva y CHECK de magnitud y min_scale equivalentes a (24,6), (36,6) y (60,12) en capacidad. Así se rechaza precisión significativa excesiva antes de redondear. Los ceros finales no cambian el valor. Transportar cadenas y realizar la aritmética económica en PostgreSQL.
- Las claves compuestas impiden cruzar productos entre líneas, unidades, movimientos y números. La serie vigente es única por unidad y la reserva normalizada incluye alias históricos. La versión de movimiento ordena el libro local. Los saldos agotados persisten.
- La cantidad firmada determina el sentido del movimiento. Su importe es una magnitud positiva o cero, o nulo si está pendiente. Las restricciones de unicidad con NULLS NOT DISTINCT cubren el ámbito ordinario sin unidad. La moneda del evento procede de la valoración referenciada. El impacto se obtiene de los importes anterior y nuevo cuando ambos se conocen.
- SQL genera INI, AJU y TRA al insertar. No utilizar el código de entrada como identificador. La confirmación se hará al final de la transacción, después de registrar las inicializaciones y movimientos en el documento bloqueado. Las reglas entre varias filas, el descarte auditado, la conciliación física y económica y la validación final del conjunto corresponden a B y C.
