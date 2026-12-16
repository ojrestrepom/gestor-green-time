# Gestor Green Time

## Ejecución

- `npm run dev` inicia el servidor de desarrollo en [localhost:3000](http://localhost:3000).
- `npm run build` compila la aplicación para producción.
- `npm run start` inicia el servidor de producción después de compilar.

## Verificación

- `npm run lint` revisa el código con ESLint.
- `npm run typecheck` genera los tipos de rutas de Next.js y ejecuta la comprobación de TypeScript.

## PostgreSQL y Drizzle ORM

1. Instala las dependencias con `npm ci` en un clon nuevo.
2. Inicia PostgreSQL (entorno local probado con 18.3) en `localhost:5432`. Usa la base `green_time_dev` en UTF8 con `green_time_app` como propietario y permiso de creación en el esquema `public`.
3. Si aún no existe `.env.local`, copia `.env.example` a `.env.local` en la raíz. Sustituye `REEMPLAZAR` por la contraseña local en `DATABASE_URL`. Codifica los caracteres reservados de la contraseña con codificación porcentual. Mantén las credenciales fuera de Git.
4. Ejecuta `npm run db:check` para consultar la base, el usuario y la versión del servidor en modo de solo lectura.

El esquema en `src/server/db/schema.ts` exporta diez tablas de administración y seguridad. Aún no hay migraciones. Los siguientes comandos quedan disponibles para etapas posteriores:

- `npm run db:generate` genera migraciones SQL en `drizzle/` a partir del esquema.
- `npm run db:migrate` aplica las migraciones pendientes a la base configurada.
- `npm run db:studio` abre Drizzle Studio para explorar y editar datos.

## Configuración de Better Auth

La actividad 2.3.1 prepara las opciones de servidor. La actividad 2.3.2 define el esquema Drizzle. Las migraciones, las rutas y la interfaz de acceso siguen pendientes. Los comandos actuales de base de datos no requieren las variables de autenticación.

Configura manualmente estas variables en `.env.local` sin sobrescribir `DATABASE_URL`. En producción usa secretos independientes del entorno de desarrollo.

- `BETTER_AUTH_SECRET` protege las operaciones criptográficas de Better Auth. En una terminal local privada ejecuta `openssl rand -base64 32` para obtener 32 bytes aleatorios en Base64. Guarda el resultado en el gestor de secretos del ambiente o en el archivo local excluido de Git. Evita terminales con grabación, registros, capturas y archivos versionados. Mantén el mismo secreto entre reinicios del ambiente. La validación exige al menos 32 caracteres sin espacios y comprueba diversidad, pero no puede demostrar aleatoriedad.
- `BETTER_AUTH_URL` fija el origen de confianza. Para desarrollo usa `http://localhost:3000` o el puerto local correspondiente. En producción usa el origen público exacto con HTTPS, sin rutas, parámetros, credenciales ni comodines. Las cookies serán Secure sobre HTTPS.

No uses el prefijo `NEXT_PUBLIC_` para estas variables. La plantilla `.env.example` deja el secreto vacío deliberadamente.

## Documentación técnica

- [Instrucciones para agentes](AGENTS.md)
- [Convenciones de desarrollo](docs/CONVENCIONES.md)
- [Arquitectura y responsabilidades](docs/ARQUITECTURA.md)
- [Decisiones técnicas y pendientes](docs/DECISIONES.md)
- [Requerimientos funcionales y no funcionales](docs/REQUERIMIENTOS.md)
- [Hoja de ruta](docs/ROADMAP.md)
- [Modelo de datos](docs/MODELO_DATOS.md)
- [Reglas de negocio y permisos](docs/REGLAS_NEGOCIO.md)
