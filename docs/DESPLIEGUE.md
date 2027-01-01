# Primer despliegue operativo de Gestor Green Time

**Estado D.3.** En el servidor se completaron migrate, check e initialize con `423e4d2`. Queda reanudar el alta con la corrección verificada en desarrollo. Las instrucciones de alta nueva se conservan para instalaciones vacías. No se ha habilitado el uso de datos reales.

## Separación de equipos y responsabilidades

- **Desarrollo.** Revisar el cambio, ejecutar los controles indicados al final y publicar únicamente tras aprobación de Oscar. No copiar carpetas de desarrollo, entornos, binarios, bases ni adjuntos al servidor.
- **Servidor.** Usar una revisión D.2 publicada e identificada por su hash completo. En una PowerShell administrativa verificar versiones, reloj, espacio, estado del disco, actualizaciones y copias. No usar el escritorio de la cuenta de oficina para alojar archivos ni ejecutar servicios. Los comandos que siguen se ejecutan aquí, salvo las instrucciones para clientes.
- **Clientes.** Solo necesitan navegador, resolución del nombre elegido y confianza en la autoridad local. No requieren PostgreSQL ni acceso a carpetas del servidor.

La infraestructura D.1 comunicada corresponde a un Dell Latitude 7490 con Windows 11 Pro, 16 GB, unos 225 GB libres, Node 24.24.0, npm 11.21.3, Git 2.56.1 y PostgreSQL 18.7. La IP observada 192.168.20.97 puede cambiar. Antes de D.3 confirmar con Oscar un nombre DNS estable bajo un dominio administrado y su origen HTTPS. Acordar reserva DHCP o actualización DNS con el responsable de red. El ejemplo `gestor.example.invalid` es un marcador que se debe sustituir en ambos archivos.

## D.3 · Preparación de una base nueva

### Comprobaciones previas

1. Confirmar que el servidor es el autorizado, que hay ventana de instalación y que `C:\GreenTime\app` está vacío. Usar una consola sin variables heredadas de DEV, TEST, PG, Node ni Better Auth. Comprobar ausencia de archivos `.env*` en la aplicación. Node y Next pueden dar prioridad al entorno heredado. Mantener la configuración solo en `C:\GreenTime\config`.
2. Confirmar con `Get-Service *postgres*` el nombre del servicio automático. En PostgreSQL validar `SHOW listen_addresses`, `SHOW port`, `SHOW password_encryption` y revisar `pg_hba_file_rules`. Objetivo 127.0.0.1, 5432 y SCRAM. Revisar que no haya reglas anteriores permisivas. Si se requieren cambios, autorizarlos antes y mantener una vía administrativa local comprobada. El puerto 5432 nunca debe quedar disponible a la LAN. Revisar posibles usos ajenos antes de cambiar el clúster.
3. Preparar el código para las herramientas de instalación. Usar el origen Git verificado por Oscar y un commit D.2 aprobado. Conservar el identificador en el registro de instalación.

```powershell
$root = 'C:\GreenTime'
$pg = 'C:\Program Files\PostgreSQL\18\bin'
$origin = Read-Host 'URL del repositorio aprobado'
$revision = Read-Host 'Commit completo aprobado de D.2'
git clone --no-checkout $origin "$root\app"
if ($LASTEXITCODE) { throw 'Clonación fallida' }
Set-Location "$root\app"
git checkout --detach $revision
if ($LASTEXITCODE -or (git rev-parse HEAD) -ne $revision) { throw 'Revisión incorrecta' }
npm.cmd ci --include=dev
if ($LASTEXITCODE) { throw 'Instalación incompleta' }
& "$pg\psql.exe" -X -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -c "SELECT version(),current_database(),inet_server_addr(),inet_server_port(); SELECT datname FROM pg_database WHERE datname='green_time'; SELECT rolname FROM pg_roles WHERE rolname IN ('green_time_prod_app','green_time_prod_owner');"
```

Exigir PostgreSQL 18.7 verificado y ausencia de los tres objetos. Si alguno existe, detener el alta y diagnosticar el estado. No borrar ni reemplazar objetos. Hacer la instalación de paquetes desde una cuenta de preparación sin secretos de mantenimiento. La compilación de D.4 utiliza herramientas de desarrollo y necesita acceso a las fuentes de Next. Evitar credenciales incrustadas en la URL Git.

### Alta y protección

Ejecutar una sola vez, como administrador de PostgreSQL.

```powershell
& "$pg\psql.exe" -X -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -f deploy/database.sql
if ($LASTEXITCODE) { throw 'Revisar alta antes de continuar' }
```

[database.sql](../deploy/database.sql) usa solicitudes interactivas de contraseña. Emplear claves aleatorias distintas, custodiadas fuera del equipo. La creación de base requiere una operación separada de la transacción de roles. Si hay interrupción, comprobar qué se confirmó antes de continuar. Limitar en pg_hba el acceso de ambas cuentas a esta base. Ejemplo de orden de reglas específicas antes de las genéricas, sujeto a revisión del administrador:

```text
host green_time green_time_prod_owner,green_time_prod_app 127.0.0.1/32 scram-sha-256
host all green_time_prod_owner,green_time_prod_app 0.0.0.0/0 reject
host all green_time_prod_owner,green_time_prod_app ::0/0 reject
```

Comprobar acceso de mantenimiento y denegar a otras cuentas de oficina. La base retira los derechos públicos y la cuenta de ejecución solo recibe conexión. El propietario aplica las migraciones y [los permisos explícitos](../deploy/grants.sql) en el paso siguiente. El usuario de ejecución carece de DDL, TEMP y acceso al historial de migraciones. Solo puede consultar e insertar auditoría. El propietario y los superusuarios conservan capacidad administrativa, por lo que se exige separación de credenciales, control de cambios y copias externas.

### Configuración privada

Retirar herencia de ACL permisiva antes de escribir secretos. En la pestaña Seguridad avanzada conservar control total para Administradores y SYSTEM y conceder solo los accesos indicados en D.5. Verificar acceso efectivo, incluso mediante grupos. Crear dos archivos UTF-8 privados. Sustituir marcadores mediante editor seguro local sin sincronización. Codificar la contraseña para URL una sola vez, preferiblemente generar claves aleatorias largas con caracteres no reservados. No usar argumentos, historial, portapapeles compartido ni repositorio.

`C:\GreenTime\config\owner.env`, solo mantenimiento.

```dotenv
NODE_ENV=production
GREEN_TIME_ENV=PROD
DATABASE_URL=postgresql://green_time_prod_owner:<CLAVE_PROPIETARIO_CODIFICADA>@127.0.0.1:5432/green_time
```

`C:\GreenTime\config\app.env`, cuenta de aplicación y responsables autorizados.

```dotenv
NODE_ENV=production
GREEN_TIME_ENV=PROD
DATABASE_URL=postgresql://green_time_prod_app:<CLAVE_APLICACION_CODIFICADA>@127.0.0.1:5432/green_time
BETTER_AUTH_SECRET=<SECRETO_EXCLUSIVO_ALEATORIO>
BETTER_AUTH_URL=https://gestor.example.invalid
GREEN_TIME_STORAGE_ROOT='C:\GreenTime\storage\product-files'
```

Generar el secreto de autenticación con un gestor seguro a partir de al menos 32 bytes aleatorios codificados, sin espacios. No definir rotación múltiple, indicadores de TEST ni credenciales del propietario en el servicio. El origen debe coincidir exactamente con Caddy, sin barra final. La carpeta de archivos debe existir en NTFS fuera del proyecto, sin enlaces ni subdirectorio PROD.

### Migración, inicialización y administrador

Desde `C:\GreenTime\app`, con acceso autorizado a los archivos de configuración y almacenamiento. No ejecutar durante el servicio normal. El comando exige selección explícita, consulta identidad antes de actuar y termina con código distinto de cero ante rechazo. La ejecución normal nunca lee el archivo del propietario.

```powershell
function Invoke-GreenTimeMaintenance([string]$Operation) {
    node --conditions=react-server --import tsx scripts/production.ts --prod $Operation
    if ($LASTEXITCODE) { throw "Operación no confirmada: $Operation" }
}
Invoke-GreenTimeMaintenance migrate
Invoke-GreenTimeMaintenance check
Invoke-GreenTimeMaintenance initialize
Invoke-GreenTimeMaintenance admin-check
Invoke-GreenTimeMaintenance admin
```

Ejecutar **una línea cada vez** y detenerse ante errores.

- `migrate` verifica el prefijo histórico, aplica migraciones pendientes con Drizzle, comprueba huellas, columnas y restricciones y concede permisos. La base inicial con la revisión de 4.3.A debe recibir las seis migraciones sin editar. Si fallan las concesiones tras la migración, corregir la causa y repetir solo `migrate`. No usar push.
- `check` utiliza la cuenta de ejecución. Verifica privilegios efectivos y prueba crear y retirar un archivo temporal único. Repetir con la identidad de servicio en D.5.
- `initialize` exige las tablas funcionales vacías y registra en una transacción los 36 permisos, SYSTEM_ADMIN y sus asignaciones, diez unidades y COP, USD, EUR con COP base. Se comprueban totales. La inicialización de una base nueva se bloquea al repetirla. Las rutinas subyacentes conservan su idempotencia.
- `admin-check` comprueba con el propietario la disponibilidad del alta en una transacción de solo lectura. Revisa también la configuración de aplicación. No solicita datos, escribe archivos ni reserva el alta. El comando `check` tiene otro propósito y sí prueba la escritura temporal en almacenamiento.
- `admin` requiere terminal interactiva. Revisar el destino mostrado, ingresar los datos y la contraseña definitiva oculta dos veces y confirmar con INICIALIZAR. La protección transaccional impide repetir el alta. Si la consola se interrumpe, comprobar el estado sin revelar la clave. No se abre sesión automáticamente.

Comprobar como propietario con psql local (`-X -h 127.0.0.1 -p 5432 -d green_time -U green_time_prod_owner -W`).

```sql
SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';
SELECT count(*) FROM drizzle.__drizzle_migrations;
SELECT (SELECT count(*) FROM permissions), (SELECT count(*) FROM role_permissions),
       (SELECT count(*) FROM units_of_measure), (SELECT count(*) FROM users),
       (SELECT count(*) FROM accounts), (SELECT count(*) FROM user_roles);
SELECT code,is_base FROM currencies ORDER BY code;
SELECT code,is_system,is_active FROM roles;
SELECT action,count(*) FROM audit_logs GROUP BY action;
SELECT (SELECT count(*) FROM products), (SELECT count(*) FROM product_boms),
       (SELECT count(*) FROM product_files), (SELECT count(*) FROM warehouses),
       (SELECT count(*) FROM product_categories), (SELECT count(*) FROM supplier_categories),
       (SELECT count(*) FROM expense_categories);
```

Resultados esperados para instalación nueva de 4.3.A con 36 tablas, 6 migraciones, 36/36/10/1/1/1, tres monedas, solo SYSTEM_ADMIN activo y protegido, evidencia de inicialización de catálogos y administrador y ceros en la última consulta. No importar DEV ni TEST. Confirmar carpeta de archivos vacía. Con la cuenta de ejecución comprobar en transacciones independientes que `DELETE FROM audit_logs WHERE false` y `UPDATE audit_logs SET id=id WHERE false` fallan por privilegios y que `has_table_privilege('audit_logs','TRUNCATE')` es falso. No ejecutar TRUNCATE.

### Compatibilidad con 4.3.A

La instalación comunicada de fase 03 tiene cinco migraciones, 23 tablas y 26 permisos. Para reanudar D.3 sin cambiar el esquema, utilizar la revisión compatible `9f1c418`. Los controles de 4.3.A requieren la sexta migración y las concesiones correspondientes. No mezclar revisiones.

Una actualización posterior de una instalación ya inicializada requiere autorización, respaldo restaurable, ensayo de recuperación y ventana sin escritores. Con la revisión aprobada y comprobando cada resultado, seguir el procedimiento de mantenimiento con `migrate`, `check` y `sync`. No repetir `initialize`. Verificar los 36 códigos en SYSTEM_ADMIN sin sustituir las asignaciones personalizadas. Comprobar las cuatro secuencias con solo USAGE y el historial con SELECT e INSERT según [concesiones](../deploy/grants.sql). Validar la identidad y los privilegios de ejecución antes de reabrir. No repetir el alta si ya existe el administrador.

### Reanudar D.3 tras el rechazo previo al alta

En `423e4d2` la rama admin devolvía la promesa de la terminal antes de esperar su resultado. El cierre del cliente desde finally interrumpía las consultas previas. La revisión corregida mantiene la conexión y el bloqueo de mantenimiento hasta que termina la terminal, incluida la confirmación o reversión de la transacción. Se mantienen las validaciones al iniciar y dentro de la transacción de alta.

Si migrate, check e initialize terminaron correctamente, conservar configuración, base y dependencias. Desde app verificar el árbol limpio y seleccionar el commit correctivo aprobado. No repetir la migración, la inicialización ni la sincronización. Ejecutar una línea cada vez y seguir solo si el código de salida es cero.

```powershell
node --conditions=react-server --import tsx scripts/production.ts --prod admin-check
node --conditions=react-server --import tsx scripts/production.ts --prod admin
```

Al finalizar, usar las consultas de verificación de D.3. Debe quedar un administrador activo, una credencial, una asignación a SYSTEM_ADMIN, ninguna sesión y una evidencia adicional de alta. La comprobación previa rechazará otra inicialización una vez creada la cuenta.

**Evidencia en desarrollo.** En un clúster desechable PostgreSQL 19 con puerto local exclusivo, configuración ficticia y terminal simulada, el código original intentó consultar tras iniciar el cierre del cliente. En la misma base, sin volver a migrar ni sembrar, admin-check conservó los 13 eventos de catálogo y las tablas de identidad vacías. El alta generó una cuenta, una credencial, una asignación y el evento `system.admin-created`, sin sesión. El segundo intento se rechazó con ADMIN-ACCOUNTS, sin volver a pedir datos ni añadir eventos. Queda confirmar el alta física en PostgreSQL 18.7.

**Diagnóstico seguro.** Informar únicamente el código entre corchetes y el nombre de la operación. La etapa señala dónde se detuvo el proceso. No compartir variables, errores internos ni información personal.

| Código | Comprobación |
| --- | --- |
| SELECTOR, CONFIG-OWNER, CONFIG-APP, DATABASE-URL | Invocación, acceso a configuración o formato del destino |
| CONNECT, IDENTITY-PRIVILEGES, STORAGE | Conexión, identidad efectiva, privilegios o acceso a archivos |
| LOCK, MIGRATION-HISTORY, MIGRATE, SCHEMA, GRANTS | Exclusión de mantenimiento, historial, migración, estructura o concesiones |
| INITIALIZE, SYNC, CLEAN | Semillas, sincronización o limpieza |
| READ-ONLY, ADMIN-IDENTITY, ADMIN-SCHEMA | Inicio de diagnóstico, entorno efectivo o esquema del alta |
| ADMIN-ACCOUNTS, ADMIN-AUDIT | Verificar estado de usuarios, cuentas, sesiones, asignaciones, verificaciones y evidencia de alta previa |
| ADMIN-ROLE, ADMIN-CATALOG, ADMIN-GRANTS | Estado y protección del rol, coincidencia de código, nombre, módulo y descripción de cada permiso, o asignaciones del rol |
| TERMINAL, ADMIN-INPUT | Terminal interactiva, lectura o validación de entradas |
| ADMIN-TRANSACTION | Comprobar primero el estado persistido. No repetir el alta si el resultado es incierto |

## D.4 · Instalación y compilación

Usar la misma revisión y bloqueo de D.3. Comprobar `npm.cmd ls --depth=0`, `npm.cmd audit` y `npm.cmd audit --omit=dev`. No corregir automáticamente. Ejecutar desde la raíz del proyecto en una consola exclusiva sin acceso a secretos reales para la compilación. Las variables siguientes son sintéticas y solo duran hasta cerrar esa consola. No ejecutar el servidor con ellas.

```powershell
$env:GREEN_TIME_ENV = 'PROD'
$env:DATABASE_URL = 'postgresql://green_time_prod_app:build-only@127.0.0.1:5432/green_time'
$env:BETTER_AUTH_URL = 'https://gestor.example.invalid'
$env:BETTER_AUTH_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
$env:GREEN_TIME_STORAGE_ROOT = 'C:\GreenTime\storage\product-files'
$env:NEXT_TELEMETRY_DISABLED = '1'
npm.cmd run build
if ($LASTEXITCODE) { throw 'Compilación fallida' }
Get-Content .next\BUILD_ID
```

El proceso de compilación no debe consultar datos operativos. Next carga las variables privadas de ejecución desde el archivo del servicio. No utilizar variables públicas para secretos. Registrar revisión y BUILD_ID. Cerrar la consola. Usar una revisión inmutable, sin `next dev`, Studio o servidores auxiliares de herramientas.

**Dependencias.** En D.2 la auditoría de ejecución mantuvo los cuatro hallazgos moderados [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99). Better Auth incluye Drizzle Kit como par opcional y npm conserva la cadena de esbuild 0.18.20 incluso al omitir desarrollo. El aviso se refiere al servidor de desarrollo de esbuild. Ni el servicio Next compilado ni la migración mediante Drizzle ORM inician ese servidor. La presencia del paquete requiere seguimiento. No exponer herramientas de desarrollo ni ejecutar código no confiable.

La auditoría completa agregó un quinto moderado, [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr), minimatch 11.0.13 en ESLint y typescript-eslint. Afecta al procesamiento de ciertos patrones y no aparece en el árbol de ejecución auditado. Ejecutar lint solo con configuraciones y revisiones confiables. Mantener el bloqueo hasta autorizar y probar una resolución compatible. Revaluar ambos avisos antes de D.7 y documentar mitigación y aceptación o corrección. No se identificó un cambio de dependencia imprescindible para preparar D.3.

## D.5 · Servicios y red

### Identidades y directorios

Mantener PostgreSQL bajo su identidad nativa y configurar recuperación automática. Propuesta para revisión de Oscar: WinSW x64 estable de la serie 2 para ambos servicios, cada uno con cuenta virtual de Windows sin sesión interactiva. Seleccionar y registrar versiones, procedencia y huellas verificadas de [WinSW](https://github.com/winsw/winsw/releases) y [Caddy](https://caddyserver.com/download). Exigir Caddy 2 con soporte para las directivas de la plantilla. Confirmar que las políticas del equipo permiten las cuentas virtuales. No conceder administración local a las cuentas de aplicación.

| Recurso | Acceso adicional al de Administradores y SYSTEM |
| --- | --- |
| app, incluidos dependencias y compilación | Lectura y ejecución para NT SERVICE\GreenTimeWeb. Modificación solo en .next\cache si se requiere. Mantener código y binarios protegidos |
| config\app.env | Lectura solo para Web y mantenimiento autorizado |
| config\owner.env | Solo mantenimiento, sin acceso de Web ni Proxy |
| storage\product-files | Modificación para Web, lectura para respaldo. Verificar creación, enlace físico y retirada. Sin acceso de oficina, Proxy o carpetas compartidas |
| services | Lectura y ejecución de cada binario y XML por el servicio correspondiente. Solo administradores pueden sustituirlos |
| config\Caddyfile y config\proxy-data | Proxy lee la configuración y modifica solo sus datos privados. Restringir especialmente claves de la autoridad |
| logs\web, logs\proxy | Modificación en el subdirectorio propio, lectura de responsables autorizados |
| backups, config\backup.pgpass | Cuenta de respaldo con escritura en los conjuntos y lectura del archivo de conexión. Proteger como credencial de mantenimiento |

Crear subdirectorios antes del arranque. Conceder recorrido de los directorios superiores sin heredar permisos sobre otros archivos. Verificar ACL reales mediante `icacls` y Seguridad avanzada. Evitar que un usuario de oficina pueda cambiar servicios, scripts, configuración, almacenamiento, tareas o binarios. Activar cifrado del disco y bloqueo de pantalla.

### Instalación controlada

1. Copiar WinSW dos veces a `C:\GreenTime\services` como GreenTimeWeb.exe y GreenTimeProxy.exe. Colocar junto a ellos [GreenTimeWeb.xml](../deploy/GreenTimeWeb.xml), [GreenTimeProxy.xml](../deploy/GreenTimeProxy.xml) y caddy.exe. Revisar la ubicación de node.exe y ajustar en la copia el nombre real del servicio PostgreSQL. Copiar [Caddyfile](../deploy/Caddyfile) a config, sustituir el marcador de host y confirmar el segmento LAN. Usar el mismo nombre y puerto HTTPS 443 en BETTER_AUTH_URL.
2. Comprobar la configuración. Instalar con servicios detenidos durante una ventana sin reinicios. Configurar la identidad inmediatamente después de instalar cada envoltorio. Detenerse ante cualquier error. No iniciar ni reiniciar el equipo con servicios pendientes de restringir.

```powershell
Set-Location C:\GreenTime\services
.\caddy.exe validate --config C:\GreenTime\config\Caddyfile --adapter caddyfile
if ($LASTEXITCODE) { throw 'Caddyfile inválido' }
foreach ($name in 'GreenTimeWeb','GreenTimeProxy') {
    & ".\$name.exe" install
    if ($LASTEXITCODE) { throw 'Instalación incompleta' }
    sc.exe config $name obj= "NT SERVICE\$name" start= auto
    if ($LASTEXITCODE) { throw 'Revisar identidad antes de arrancar' }
    sc.exe qc $name
    sc.exe qfailure $name
}
```

3. Aplicar las ACL anteriores. Revisar con el administrador de servicios el derecho efectivo de inicio como servicio, dependencia PostgreSQL → Web → Proxy, arranque automático y recuperación. Los XML solicitan reinicios a 15 y 60 segundos y posterior intervención, registros rotativos de 10 MiB con siete archivos conservados y 45 segundos para detenerse. Validar que la versión instalada aplica los parámetros. Probar arranque sin sesión de usuario y arranque en frío con PostgreSQL aún iniciándose.
4. En una consola nueva arrancar `Start-Service GreenTimeWeb`, comprobar escucha exclusiva 127.0.0.1:3000 y después `Start-Service GreenTimeProxy`. Confirmar servicios y puertos mediante `Get-NetTCPConnection -State Listen`. La cuenta del servicio debe poder acceder al almacenamiento. Comprobarlo con una tarea de verificación bajo esa identidad o en la validación autorizada. Revisar estado, logs y ausencia de secretos.
5. Con autorización de red permitir únicamente TCP 443 entrante desde 192.168.20.0/24 en el perfil privado y la interfaz prevista. Verificar ausencia de reglas amplias preexistentes, exposición IPv6 involuntaria, redirecciones en el router y acceso a 80, 3000 o 5432 desde clientes. Si cambia la subred, revisar proxy y cortafuegos conjuntamente. La suspensión manual interrumpe el servicio. Reservarla para fuera de uso y sin copias en marcha.

### HTTPS y seguridad

Caddy rechaza orígenes de red externos, usa `tls internal`, desactiva la administración HTTP y la redirección desde puerto 80. Limita cada cuerpo a 25 MiB, cabeceras a 10 s, recepción a 120 s, escritura a 150 s y espera entre solicitudes a 60 s. No interponer otro proxy sin revisar la confianza. [Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) reconstruye los encabezados X-Forwarded por defecto sin confiar en valores del cliente. Se descartan Forwarded, X-Real-IP y X-Forwarded-Port. La aplicación conserva origen exacto, cookies Secure, HttpOnly y SameSite Lax, protección de origen y límites globales y por cuenta. No atribuir IP a usuarios hasta verificar toda la cadena. No exponer la aplicación directamente en la LAN.

Localizar bajo el APPDATA del servicio la [autoridad interna](https://caddyserver.com/docs/automatic-https) en `Caddy\pki\authorities\local`. Confirmar ubicación con la instalación real. Exportar únicamente root.crt, comparar su huella SHA-256 por canal independiente y distribuirlo con autorización al almacén de autoridades raíz de los equipos administrados. Nunca distribuir root.key ni confiar en el certificado final como raíz. Verificar en cada navegador nombre, cadena, fecha y renovación sin excepciones. Custodiar la autoridad cifrada por separado y prever sustitución de confianza si se compromete.

Programar diariamente desde app `node --conditions=react-server --import tsx scripts/production.ts --prod clean` con identidad autorizada para app.env. Elimina sesiones y verificaciones vencidas, procesa lotes de contadores propios expirados y conserva dos días de margen para claves nativas con separador. Excluir ventanas de mantenimiento y de respaldo. Registrar ejecución y revisar fallos. En PROD las respuestas 401, 403 y 429 gestionadas por authError generan eventos mínimos con hora y estado. Revisar picos, errores de acceso a archivos, avisos de conciliación y fallos de servicios. No registrar cuerpos, cookies, contactos ni credenciales en registros de diagnóstico. Restringir lectura y definir retención.

Conservar restricciones de [archivos privados](ARQUITECTURA.md#archivos-privados). Para adjuntos externos mantener protección antimalware actualizada en servidor y clientes, restringir permisos de carga, verificar procedencia y revisar con lector actualizado en modo protegido. El análisis estructural de PDF y su descarga como adjunto no garantizan inocuidad. Ante archivo sospechoso suspender su distribución, conservar evidencia y conciliar antes de retirar. Si se aceptan fuentes no confiables, resolver cuarentena y análisis previo antes de abrir el flujo a esas fuentes.

## D.6 · Respaldos y recuperación

**Pendiente de ensayo integral.** Autorizar destino externo cifrado, custodios, pérdida máxima aceptable, ventana y tiempo de recuperación. Propuesta inicial diaria durante jornada con el equipo despierto, antes de la hora habitual de suspensión, y antes de actualizar. Retención propuesta de 30 días, con al menos una copia desconectada o inmutable. Ajustar a crecimiento y espacio medido.

1. Preparar cuenta de tarea sin uso interactivo, con derechos para detener e iniciar exclusivamente Web y Proxy, leer archivos y BUILD_ID, ejecutar utilidades PostgreSQL y escribir en backups y destino UNC externo. Restringir y custodiar `C:\GreenTime\config\backup.pgpass` con una sola entrada de 127.0.0.1, puerto 5432, green_time y propietario, conforme al [formato PostgreSQL](https://www.postgresql.org/docs/18/libpq-pgpass.html). La cuenta que puede leerlo tiene acceso de mantenimiento. Separarla del servicio web. Mantener fuera del repositorio y del conjunto ordinario de datos los secretos, certificados y configuración. Respaldarlos en custodia independiente cifrada.
2. Revisar y firmar [backup.ps1](../deploy/backup.ps1) conforme a la política del equipo. Comprobar con la cuenta definitiva que la ruta UNC apunta a otro equipo y tiene espacio. Usar el Programador de tareas, ejecución aunque el usuario no inicie sesión, sin instancias simultáneas, con inicio al recuperar una ejecución perdida y reintento controlado. No guardar claves en argumentos. Si se suspendió el equipo, comprobar la última copia completa antes de permitir otra suspensión. Avisar a los usuarios de la breve interrupción. No superponer escrituras administrativas ni actualizaciones.
3. Programa `powershell.exe`, directorio `C:\GreenTime\app`. Sustituir el destino ilustrativo por el aprobado. Argumentos:

```text
-NoProfile -NonInteractive -File "C:\GreenTime\app\deploy\backup.ps1" -Target PROD -Offsite "\\servidor-externo\respaldo-gt" -RetentionDays 30
```

4. El script comprueba la identidad, detiene Proxy y Web, rechaza otras conexiones de cliente, concilia claves y tamaños, ejecuta [pg_dump](https://www.postgresql.org/docs/18/app-pgdump.html) en formato personalizado, copia archivos y compara sus huellas. Reactiva los servicios en el bloque de salida. Si falla la reactivación, intervenir de inmediato. Un identificador UTC y aleatorio reúne base, files, inventario, migraciones y BUILD_ID en una carpeta bajo backups. Las carpetas previas database y files quedan sin usar para evitar mezclar puntos de recuperación. El manifiesto SHA-256 y COMPLETE identifican copias verificadas local y externamente. Cualquier salida fallida o ausencia de COMPLETE exige investigación. Revisar el resultado de la tarea y espacio cada jornada. RetentionDays enumera candidatos de retirada, sin borrado automático. Autorizar el retiro solo con copias externas confirmadas y al menos un conjunto restaurable.
5. Probar la restauración en otra instalación PostgreSQL aislada, sin acceso de usuarios ni ruta a DEV, TEST o al servidor activo. Elegir un único conjunto COMPLETE. Verificar huellas contra el manifiesto de custodia externa y detectar archivos adicionales. Crear roles y una base vacía en la máquina aislada según D.3, con claves distintas. Usar el mismo nombre de base y roles solo en ese equipo independiente para conservar propietarios y ACL. Confirmar que la base está vacía antes de restaurar. No ejecutar migraciones, semillas ni alta de administrador sobre ella. Con la consola situada en el conjunto verificado y con PostgreSQL 18 en PATH:

```powershell
pg_restore.exe --exit-on-error --single-transaction -h 127.0.0.1 -p 5432 -U green_time_prod_owner -W -d green_time database.dump
if ($LASTEXITCODE) { throw 'Restauración incompleta' }
psql.exe -X -h 127.0.0.1 -p 5432 -U green_time_prod_owner -W -d green_time -At -c 'SELECT storage_key,size_bytes FROM product_files ORDER BY storage_key'
```

6. Con servicios detenidos copiar files a la raíz privada vacía del ensayo, restablecer ACL y cotejar la consulta con inventory.txt y el directorio físico. Verificar nombre, tamaño y hash de cada archivo. Comparar historial de migraciones y versión del aplicativo. Separar faltantes, temporales y huérfanos, sin eliminarlos automáticamente. Resolver cada diferencia desde el mismo conjunto. Restaurar el acceso con configuración aislada y secreto propio, invalidar sesiones recuperadas antes de permitir acceso y comprobar roles, auditoría, descarga autorizada, rechazo anónimo y miniatura. Registrar tiempo, resultado y responsable. No considerar suficiente la lectura del índice de pg_restore.

### Recuperación administrativa

Antes de operar, designar un segundo custodio autorizado con cuenta personal de administración independiente y comprobar el acceso de contingencia. Si una persona pierde acceso, verificar su identidad por otro canal, restablecer desde Usuarios, entregar la temporal en privado y confirmar cambio obligatorio y cierre de sesiones. Documentar responsable y evidencias. Si se pierde toda capacidad administrativa, aislar el servicio, preservar un respaldo y detener cambios. El alta inicial no permite crear una segunda vía. Con aprobación de Oscar ensayar en aislamiento la recuperación del último conjunto con acceso administrativo conocido, evaluar las diferencias y obtener autorización explícita antes de sustituir datos. Si ningún conjunto sirve, se requiere una intervención extraordinaria específica revisada y auditada. No editar hashes ni permisos manualmente como procedimiento ordinario.

### Actualización de una instalación existente

Preparar una revisión aprobada en un directorio independiente, comprobar bloqueo y avisos, compilar y conservar revisión, configuración y versión previa recuperables. Suspender nuevos accesos y realizar respaldo verificado antes del cambio. Evitar escrituras entre la copia y la actualización, incluso si el script reactiva servicios. Mantener aislado el ingreso durante toda la ventana y detener de nuevo Proxy y Web. Ejecutar desde la nueva revisión `--prod migrate` para cambios aprobados y `--prod sync` si varía el catálogo de permisos. Revisar privilegios y comprobaciones de esquema para la nueva versión. No ejecutar initialize ni admin. Activar la nueva carpeta app, revisar ACL, ejecutar check y arrancar en orden. Comprobar accesos y archivos antes de reabrir la red. Si falla, volver a la revisión anterior solo si el esquema sigue siendo compatible. En caso contrario recuperar conjuntamente base, archivos y aplicación en destino alternativo validado y autorizar el cambio de destino. Conservar evidencia y no improvisar migraciones inversas.

## D.7 · Puesta en funcionamiento

Oscar deberá autorizar expresamente la apertura tras comprobar:

- Identidad de servidor, roles y permisos reales, auditoría protegida y ausencia de datos de desarrollo.
- Origen y certificados en clientes autorizados, denegación fuera de la red, cookies seguras, puertos, límites y ausencia de confianza en encabezados aportados por clientes.
- Arranque sin sesión, cierre, reinicio, suspensión manual y reanudación, limpieza, rotación de registros y aviso de fallos.
- Persistencia dinámica y permisos mediante ensayo controlado en entorno aislado equivalente, incluidos archivos y ayuda. No cargar registros ficticios en la instalación nueva.
- Respaldo externo y restauración conciliada medidos, acceso administrativo de contingencia, revisión de vulnerabilidades, reglas para PDF y plan de reversión.

## Evidencia de D.2 en desarrollo

Controles selectivos de TypeScript, ESLint, terminal, configuración, matriz de permisos, rechazo de destinos cruzados y HTTP. La prueba SQL utilizó un clúster PostgreSQL 19 temporal en otro puerto, base desechable postgres y roles sin inicio de sesión mediante SET ROLE. Se verificaron migraciones, esquema, semillas, 13 evidencias de catálogos, permisos efectivos, secuencia y denegación de modificación, borrado y truncado de auditoría y DDL. Se retiró el clúster. No hubo acceso a datos existentes. Los XML se leyeron como XML y se comprobó sintaxis PowerShell. Queda validar los ejecutables, el alta interactiva, la versión PostgreSQL 18.7, la configuración y el recorrido completo en las etapas de servidor.
