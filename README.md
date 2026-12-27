# Gestor Green Time

La fase 02 está cerrada y Gestor Base v1.0.0 se publicó como proyecto independiente. La [fase 03](docs/ROADMAP.md#fase-03) de catálogos y productos está cerrada técnicamente. Oscar aprobó Catálogos, el maestro básico, los cinco bloques de 3.5 y los diez criterios conjuntos de Composición y ayuda integrada. El despliegue operativo sigue pendiente. Mantén los datos operativos fuera de DEV y TEST.

## Ejecución

- `npm run dev` inicia el servidor de desarrollo en [localhost:3000](http://localhost:3000).
- `npm run build` compila la aplicación para producción.
- `npm run start` inicia el servidor de producción después de compilar.

## Verificación

- `npm run test` ejecuta las pruebas unitarias de errores, validación y respuestas HTTP con Node.js y tsx.
- `npm run lint` revisa el código con ESLint.
- `npm run typecheck` genera los tipos de rutas de Next.js y ejecuta la comprobación de TypeScript.

Las pruebas de `tests/unit/` usan datos sintéticos y clases reales de pg y Drizzle, sin ejecutar consultas. Funcionan sin servidor Next.js, PostgreSQL, variables de autenticación ni servicios externos. Las pruebas de integración verifican por separado la persistencia real en TEST.

## PostgreSQL y Drizzle ORM

1. Instala las dependencias con `npm ci` en un clon nuevo.
2. Inicia PostgreSQL (entorno local reconstruido y validado en Windows 10 con 19.0) en `localhost:5432`. Usa la base `green_time_dev` en UTF8 con `green_time_app` como propietario y permiso de creación en el esquema `public`.
3. Si aún no existe `.env.local`, copia `.env.example` a `.env.local` en la raíz. Sustituye `REEMPLAZAR` por la contraseña local en `DATABASE_URL`. Codifica los caracteres reservados de la contraseña con codificación porcentual. Mantén las credenciales fuera de Git.
4. Ejecuta `npm run db:check` para consultar la base, el usuario y la versión del servidor en modo de solo lectura.

El esquema en `src/server/db/schema.ts` exporta diez tablas de administración y seguridad, siete de [catálogos](drizzle/0001_catalogs.sql), dos de [productos](drizzle/0002_products.sql), dos de [información complementaria](drizzle/0003_product_information.sql) y dos de [composiciones](drizzle/0004_product_boms.sql). La [primera migración](drizzle/0000_initial_administration.sql) se aplicó y verificó en `green_time_dev`. En DEV ya se creó el primer administrador. Tras 3.6, DEV y TEST tienen las cinco migraciones y 23 tablas y DEV cuenta con 26 permisos sincronizados.

### Procedimiento de migraciones

1. Genera una migración con `npm run db:generate -- --name=nombre_descriptivo` solo cuando haya cambios de esquema aprobados.
2. Revisa el SQL, el snapshot y `drizzle/meta/_journal.json` frente al modelo. Ejecuta `npx --no-install drizzle-kit check`. Versiona los tres archivos juntos tras su aprobación.
3. Confirma el destino con `npm run db:check` y revisa el historial. Solo con autorización expresa, aplica las migraciones pendientes con `npm run db:migrate`.
4. Verifica tablas, columnas, restricciones e índices mediante consultas de solo lectura. Contrasta el SHA-256 del SQL y el campo `when` del journal con `hash` y `created_at` de `drizzle.__drizzle_migrations`.

### Inspección con Drizzle Studio

Ejecuta `npm run db:studio` y abre [Drizzle Studio](https://local.drizzle.studio). Selecciona el esquema `public` para inspeccionar tablas y filas. Para una revisión de solo lectura evita las operaciones de edición. Detén el proceso con `Ctrl+C`.

## Configuración de Better Auth

La actividad 2.3.1 prepara las opciones de servidor. La actividad 2.3.2 define el esquema Drizzle. Better Auth funciona mediante su API interna. Las cuatro rutas de autenticación están disponibles. El acceso se realiza por `/login`. Desde el espacio privado se gestionan usuarios y roles en `/admin/users` y `/admin/roles` según los permisos efectivos. Los comandos actuales de base de datos no requieren las variables de autenticación.

Configura manualmente estas variables en `.env.local` sin sobrescribir `DATABASE_URL`. En producción usa secretos independientes del entorno de desarrollo.

- `BETTER_AUTH_SECRET` protege las operaciones criptográficas de Better Auth. En una terminal local privada ejecuta `openssl rand -base64 32` para obtener 32 bytes aleatorios en Base64. Guarda el resultado en el gestor de secretos del ambiente o en el archivo local excluido de Git. Evita terminales con grabación, registros, capturas y archivos versionados. Mantén el mismo secreto entre reinicios del ambiente. La validación exige al menos 32 caracteres sin espacios y comprueba diversidad, pero no puede demostrar aleatoriedad.
- `BETTER_AUTH_URL` fija el origen de confianza. Para desarrollo usa `http://localhost:3000` o el puerto local correspondiente. En producción usa el origen público exacto con HTTPS, sin rutas, parámetros, credenciales ni comodines. Las cookies serán Secure sobre HTTPS.

No uses el prefijo `NEXT_PUBLIC_` para estas variables. La plantilla `.env.example` deja el secreto vacío deliberadamente.

## Seguridad HTTP de autenticación

B.1 incorpora [controles internos de origen, JSON y límites persistentes](docs/ARQUITECTURA.md#seguridad-http-de-autenticación). B.2 expone únicamente `POST /api/auth/sign-in`, `GET /api/auth/session`, `POST /api/auth/change-password` y `POST /api/auth/sign-out`. Los POST requieren el origen configurado. En DEV se omite la dimensión IP. No se requieren variables nuevas. Antes de producción hay que organizar la limpieza periódica de contadores propios y verificar la fuente de IP si se habilita esa dimensión.

## Credenciales privadas

El inicio de sesión y la sustitución de credenciales se coordinan por usuario en PostgreSQL. Las [operaciones privadas](docs/ARQUITECTURA.md) requieren una transacción del servidor. El titular con sesión ordinaria o restringida puede usar `changePassword` en el servidor con su clave actual y una nueva. El éxito revoca todas sus sesiones y exige autenticarse de nuevo. `resetPassword({ userId })` exige una sesión ordinaria, `users.reset-password` y autoridad sobre los permisos del destinatario. Revoca sus sesiones y devuelve la temporal de 24 horas solo tras confirmar la operación. Verificar externamente la identidad del solicitante y proteger la entrega. No registrar ni almacenar la respuesta. El cambio personal dispone de `POST /api/auth/change-password`. En `/login`, una sesión restringida muestra el formulario de cambio obligatorio. Una sesión normal abre el espacio privado en `/home`. En Administración / Usuarios (`/admin/users`) se gestionan las cuentas y se restablecen las contraseñas con los permisos correspondientes. La contraseña temporal se muestra una sola vez para su entrega segura.

## Aprovisionamiento privado

El servidor dispone de `provisionUser(tx, input, temporaryPassword, env)` y `generateTemporaryPassword()`. Solo la operación transaccional puede registrar una identidad inactiva mediante Better Auth. Mantén la contraseña en memoria, sin imprimirla ni incluirla en registros de auditoría. El resultado interno no confirma el COMMIT.

`createUser(input)` exige sesión habilitada, `users.create`, `users.assign-roles` y autoridad sobre los permisos concedidos. Confirma perfil, credencial, roles, activación y tres evidencias antes de devolver la contraseña inicial de 24 horas. No registrar ni almacenar el resultado. El alta se realiza mediante `POST /api/users` con autorización en el servidor. No existe registro público. Ver [arquitectura](docs/ARQUITECTURA.md).

## Autorización en el servidor

La infraestructura RBAC comprueba la sesión y los permisos actuales en PostgreSQL. Cada servicio futuro deberá exigir explícitamente las capacidades que necesita. Por ejemplo, para una operación que requiera crear usuarios y asignar roles, dentro de una función de servidor:

```ts
import { PERMISSIONS } from "@/constants/permissions";
import { requireAllPermissions } from "@/server/auth/authorization";

const actor = await requireAllPermissions([
  PERMISSIONS.USERS_CREATE,
  PERMISSIONS.USERS_ASSIGN_ROLES,
]);
```

El actor corresponde solo a esa comprobación. Consulta la [arquitectura](docs/ARQUITECTURA.md) para requisitos individuales, alternativos y límites de delegación.

## Auditoría de operaciones exitosas

`recordAudit(tx, input)` registra evidencia en la misma transacción Drizzle que la operación empresarial. El servicio que realiza el cambio debe obtener el actor desde una identidad validada del servidor, seleccionar solo los valores relevantes y propagar cualquier fallo. No se auditan lecturas, intentos fallidos ni errores técnicos. Consulta los [contratos y el ejemplo de uso](docs/ARQUITECTURA.md).

La infraestructura permite solo inserciones. Antes de producción falta separar las cuentas de propiedad, migración y ejecución, y restringir los privilegios sobre `audit_logs`.

## Documentación técnica

- [Instrucciones para agentes](AGENTS.md)
- [Convenciones de desarrollo](docs/CONVENCIONES.md)
- [Arquitectura y responsabilidades](docs/ARQUITECTURA.md)
- [Diseño visual, identidad gráfica y experiencia de usuario](docs/DISENO_VISUAL.md)
- [Decisiones técnicas y pendientes](docs/DECISIONES.md)
- [Requerimientos funcionales y no funcionales](docs/REQUERIMIENTOS.md)
- [Hoja de ruta](docs/ROADMAP.md)
- [Modelo de datos](docs/MODELO_DATOS.md)
- [Reglas de negocio y permisos](docs/REGLAS_NEGOCIO.md)

## Sincronización de permisos en DEV

`npm run db:sync-permissions` escribe en la base local ya migrada. La primera ejecución autorizada en DEV creó los 13 permisos, el rol `SYSTEM_ADMIN` y sus 13 asignaciones. La verificación de solo lectura confirmó el resultado. El comando se ejecuta por separado de las verificaciones y no aplica migraciones.

Lee exclusivamente `DATABASE_URL` de `.env.local`. Exige PostgreSQL en `localhost:5432`, base `green_time_dev`, usuario `green_time_app`, contraseña explícita y URL sin parámetros ni fragmentos. Comprueba la identidad de la sesión y fija y verifica `search_path=public` antes de sincronizar en el mismo cliente.

El resumen distingue permisos nuevos, actualizados, intactos y obsoletos, el estado de `SYSTEM_ADMIN` y sus asignaciones nuevas y conservadas. Una colisión del código reservado con un rol configurable cancela toda la operación. Investigar la colisión antes de reintentar. No se crean usuarios ni se asignan roles a personas.

## Catálogos en DEV

La preparación de 3.3 ya se ejecutó. En una instalación local con las migraciones aplicadas, comprobar el destino con `npm run db:check`. Ejecutar por separado y con autorización:

1. `npm run db:sync-permissions` completa los 26 permisos de SYSTEM_ADMIN y respeta los roles configurables.
2. `npm run db:init-catalogs` inicializa diez unidades y COP, USD y EUR. COP es la base inicial. El comando usa exclusivamente DEV y conserva las ediciones, la base elegida y los códigos modificados. Si hay un código ocupado por un registro ajeno a la inicialización, revisar la coincidencia antes de reintentar.

Entrar en Gestión operativa → Catálogos (`/catalogs`). Los roles requieren `catalogs.read` y, para escribir, el permiso de la acción. La prueba selectiva `node --import tsx --test tests/http/catalogs.test.ts` requiere TEST migrado y vacío, sin otros escritores. No ejecutar la inicialización de DEV para preparar TEST.

## Productos

En Gestión operativa → Productos (`/products`), crea referencias con una categoría y una unidad activas. Usa datos sintéticos en DEV. Elige un código manual o deja que PostgreSQL asigne el consecutivo. La ficha General permite consultar códigos anteriores. El CSV incluye todas las coincidencias de los filtros.

En la pestaña **Composición**, consulta versiones con `products.read`. Con `products.manage-boms` crea o copia un borrador, define la salida y edita los componentes directos. Con `products.publish-boms` confirma la publicación, que archiva la vigente anterior. Ambas acciones requieren lectura. Las versiones publicadas conservan sus cantidades y unidades. Prueba selectiva exclusiva de TEST mediante `node --import tsx --test tests/http/product-boms.test.ts`.

Las migraciones 0002 a 0004 y la sincronización de permisos ya se ejecutaron en DEV. No hay inicializador de productos. Para otra instalación de desarrollo, seguir el procedimiento de migraciones y ejecutar `npm run db:sync-permissions` por separado. Asignar `products.read` y únicamente las acciones necesarias. El formulario obtiene sus selectores sin exigir administración de catálogos.

La prueba selectiva `node --import tsx --test tests/http/products.test.ts` requiere TEST migrado y vacío, sin otros escritores. Elimina sus propias filas al finalizar y conserva el avance normal de la secuencia.

### Ficha y archivos privados

En General, dejar vacío el mínimo para retirarlo. En Especificaciones, el número de orden controla la presentación. Comercial permite guardar y retirar el precio de referencia. Archivos admite selección múltiple, vista de imágenes, descarga de PDF y elección de la imagen del listado. Se requiere `products.read` para consultar, más `products.update` para mínimos y especificaciones, `products.manage-prices` para precios o `products.manage-files` para archivos.

La raíz local predeterminada es `%USERPROFILE%\.gestor-green-time\product-files` en Windows. Se crea al primer uso fuera del repositorio. Para cambiarla, definir `GREEN_TIME_STORAGE_ROOT` con una ruta absoluta privada antes de iniciar el servidor. El servidor añade el subdirectorio DEV o TEST según el proceso y comprueba la identidad de PostgreSQL. No compartir directorios con otras instalaciones, servidores estáticos ni carpetas públicas. Restringir el acceso a la cuenta que ejecuta el servidor. Usar un volumen con enlaces físicos, como NTFS. Si hay datos previos, trasladar también los ficheros con las escrituras detenidas.

Ejecutar `node --import tsx --test tests/http/product-information.test.ts` solo con TEST migrado, vacío y sin otros escritores. Usa una carpeta temporal exclusiva. Véanse [respaldo, restauración y conciliación](docs/ARQUITECTURA.md#archivos-privados).

## Primer administrador en DEV

**Inicialización completada en DEV. No repetir.** `npm run admin:bootstrap` escribe en DEV una sola vez. Es independiente de las verificaciones y no admite argumentos, redirección ni selección de entorno. Requiere una terminal interactiva, la configuración local de PostgreSQL y Better Auth en `.env.local`, migraciones compatibles y el catálogo sincronizado con SYSTEM_ADMIN protegido y completo. No repara datos.

Antes de pedir información comprueba el destino. Solicita nombres, apellidos, correo, teléfono y cargo opcionales, contraseña definitiva y repetición oculta. La contraseña debe tener entre 15 y 128 puntos de código Unicode. Confirmar literalmente con `INICIALIZAR`. Ctrl+C cancela la interacción. El comando no abre sesión. Si no se recibe confirmación, comprobar el estado persistido antes de otra ejecución. No usarlo para recuperación ni para crear cuentas adicionales.

## Validación privada del primer administrador

**Validación real completada por Oscar y revocación confirmada en DEV.** El procedimiento siguiente queda como referencia para futuras ejecuciones autorizadas. El instrumento es independiente de las suites automáticas y de la interfaz web.

1. Desde la raíz en una terminal local de confianza, iniciar `npm run dev`. Comprobar que el servidor pertenece a este proyecto, usa DEV y coincide con el origen de BETTER_AUTH_URL. No continuar si el puerto está ocupado por otro proceso. Evitar clientes concurrentes y registros de depuración HTTP.
2. En una segunda terminal interactiva en la misma raíz ejecutar `npm run auth:verify` sin argumentos ni redirecciones. La consulta anónima inicial ya consume cuota. Solo después de verificar DEV y el servidor aparecerán los campos de correo y contraseña definitiva. Escribir cada dato y pulsar Enter. Ambos se ocultan.
3. El cliente comprueba la identidad y todos los permisos, cierra la sesión y consulta el estado sin cookie y con la cookie anterior. No abre el navegador ni cambia la contraseña. Una ejecución real puede actualizar lastLoginAt, crear y revocar una sesión y consumir cuotas. No debe alterar el perfil, las credenciales, la auditoría inicial ni RBAC.
4. Comunicar solo el resultado sanitizado. La comprobación persistente posterior debe realizarse por separado en modo de solo lectura. Detener con Ctrl+C el servidor iniciado para esta validación al terminar.

**Diagnóstico.** Salida 0 indica recorrido HTTP satisfactorio, 1 fallo y 130 cancelación interactiva. Si el entorno falla, revisar el proceso local, el puerto, la configuración de DEV y el tráfico simultáneo. Ante 429 respetar la espera indicada. No repetir el inicio automáticamente. Un fallo tras recibir la cookie provoca un único intento de cierre si aún no se intentó. Ante incertidumbre o interrupción abrupta, verificar las sesiones persistidas antes de repetir. No compartir capturas ni volcar cabeceras o credenciales.

## Verificación automatizada

Desde PowerShell en la raíz del proyecto, ejecuta cada comando según el alcance.

- `npm run verify` ejecuta pruebas unitarias, ESLint, comprobación de tipos y compilación, en ese orden.
- `npm run verify:integration` comprueba la identidad de TEST y ejecuta su suite en serie. Requiere PostgreSQL y `.env.test.local`.

Ambos se detienen en el primer fallo. Ninguno aplica migraciones. La suite usa reversiones en TEST salvo los escenarios de auditoría, aprovisionamiento, alta empresarial y credenciales con COMMIT real. Estos eliminan exclusivamente sus propias filas en bloques `finally` y verifican la limpieza.

## Pruebas con PostgreSQL

Desde la raíz, usa Node.js 24 y crea localmente `.env.test.local` con estas variables independientes de desarrollo.

- `DATABASE_URL` con formato `postgresql://green_time_test_app:CLAVE_CODIFICADA@localhost:5432/green_time_test`. Sustituye el marcador por la clave de TEST codificada para URL. No agregues parámetros ni fragmentos.
- `BETTER_AUTH_SECRET` y `BETTER_AUTH_URL` propios de TEST, obligatorios para la suite de integración. Los comandos de base de datos solo necesitan la primera variable.

El archivo está excluido de Git. No copies credenciales de DEV. El lector usa valores literales del archivo, sin expansión, variables heredadas ni respaldo en otros archivos.

| Comando | Alcance |
| --- | --- |
| `npm test` | Solo pruebas unitarias sintéticas, sin PostgreSQL |
| `npm run db:test:check` | Comprueba la conexión e identidad de TEST |
| `npm run test:integration` | Pruebas en serie sobre TEST ya migrado. Cubren autenticación, vigencia, restricciones, revocación, sincronización, autorización RBAC, auditoría, aprovisionamiento y alta empresarial concurrente con datos sintéticos |
| `npm run verify:integration` | Comprueba TEST, ejecuta la suite anterior y después invoca directamente las cuatro rutas en un proceso Node aislado |
| `npm run test:http` | Ejecuta por separado el recorrido HTTPS sobre la última compilación de Next.js |
| `npm run db:test:migrate` | Aplica migraciones pendientes a TEST. Ejecutar por separado con autorización |

Para verificar B.2, ejecuta en orden `npm run verify`, `npm run verify:integration` y `npm run test:http`. Utiliza TEST migrado y vacío, sin otros escritores. El último comando inicia y detiene su propio servidor en 127.0.0.1 con puerto dinámico. Requiere OpenSSL de Git para Windows o un ejecutable compatible en PATH. El certificado efímero solo se confía para estas solicitudes. No hace falta iniciar Next.js manualmente. La falta de configuración o conexión causa un fallo explícito. Antes de migrar comprueba la identidad con el primer comando de base de datos. Cada operación vuelve a validar destino, usuarios, esquema y ruta en su propia sesión. No ejecutes migraciones simultáneas. Consulta la [arquitectura](docs/ARQUITECTURA.md).

## Ayuda integrada

Con una sesión normal abre Centro de ayuda en la navegación privada. El botón Ayuda y los iconos de información permiten consultar la guía de la sección sin salir de un formulario. Desde el panel puedes abrir el centro en otra pestaña. Consulta la [guía de mantenimiento](docs/ARQUITECTURA.md#ayuda-integrada).

## Validación previa al despliegue

La [evidencia de 3.8](docs/ROADMAP.md#fase-03) corresponde a validación local. El despliegue requiere autorización expresa. Para reproducir las pruebas de fase 03, usa una copia limpia sin configuración DEV, TEST verificado y vacío, sin escritores concurrentes. Ejecuta las comprobaciones generales anteriores con una sola compilación y añade en serie:

```powershell
node --import tsx --test --test-concurrency=1 tests/http/catalogs.test.ts tests/http/products.test.ts tests/http/product-information.test.ts tests/http/product-boms.test.ts
node --import tsx --test tests/http/persistence.test.ts
```

### Indispensable antes de utilizar datos reales

- Preparar PostgreSQL independiente, migraciones verificadas y credenciales separadas para migración y ejecución. Limitar privilegios y proteger la auditoría contra alteración y borrado. Verificar permisos, administrador inicial y recuperación administrativa extraordinaria con responsables y registro de uso.
- Definir y probar la identidad operativa de base, usuario y almacenamiento. El código actual de archivos solo admite DEV y TEST. Incorporar el destino autorizado y configurar explícitamente `GREEN_TIME_STORAGE_ROOT` en un volumen privado persistente, fuera del proyecto y de `public`, con permisos de servicio. No reutilizar indicadores de prueba.
- Gestionar secretos fuera del repositorio. Configurar origen HTTPS exacto, certificado confiable, cookies seguras, acceso limitado a la red autorizada y arranque automático de PostgreSQL y del aplicativo. Si hay proxy, verificar encabezados, límites de carga y origen de IP confiable. Conservar el límite global si no se puede determinar la IP de forma fiable.
- **Pendiente de ensayo** el [respaldo y restauración coordinados](docs/ARQUITECTURA.md#archivos-privados) de PostgreSQL y archivos privados. Definir frecuencia, retención y acceso, restaurar el mismo punto en aislamiento y conciliar claves, tamaños, faltantes, temporales y huérfanos.
- Programar limpieza de contadores vencidos sin afectar ventanas activas. Definir el tratamiento de eventos de seguridad y accesos fallidos, revisión, retención y respuesta sin almacenar credenciales.
- Evaluar la procedencia de adjuntos y decidir controles para PDF y archivos externos. La validación estructural y la descarga como adjunto no descartan contenido malicioso. Resolver el riesgo de dependencias documentado en [Decisiones](docs/DECISIONES.md) y repetir ambas auditorías sobre el artefacto previsto.
- Ensayar actualización y recuperación. Conservar la versión anterior, respaldar antes de migrar, probar en aislamiento, verificar acceso y datos tras el cambio y prever restauración conjunta si el esquema deja de ser compatible. Obtener autorización de puesta en servicio.

### Mejoras recomendadas

Automatizar la conciliación de respaldos y las alertas de espacio, fallos y caducidad de certificados. Revisar las advertencias de compatibilidad de ESLint y la política de scripts de instalación de npm antes de cambiar versiones.

### Evoluciones aplazables

La alta disponibilidad y la centralización avanzada de métricas pueden evaluarse según volumen y necesidades reales de continuidad. El asistente consultivo queda fuera del despliegue inicial.
