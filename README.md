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

El esquema en `src/server/db/schema.ts` está vacío. Los siguientes comandos quedan disponibles para etapas posteriores:

- `npm run db:generate` genera migraciones SQL en `drizzle/` a partir del esquema.
- `npm run db:migrate` aplica las migraciones pendientes a la base configurada.
- `npm run db:studio` abre Drizzle Studio para explorar y editar datos.

## Documentación técnica

- [Instrucciones para agentes](AGENTS.md)
- [Convenciones de desarrollo](docs/CONVENCIONES.md)
- [Arquitectura y responsabilidades](docs/ARQUITECTURA.md)
- [Decisiones técnicas y pendientes](docs/DECISIONES.md)
- [Requerimientos funcionales y no funcionales](docs/REQUERIMIENTOS.md)
- [Hoja de ruta](docs/ROADMAP.md)
- [Modelo de datos](docs/MODELO_DATOS.md)
- [Reglas de negocio y permisos](docs/REGLAS_NEGOCIO.md)
