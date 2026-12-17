# Convenciones de desarrollo

## Nomenclatura

Usa inglés para el código, las rutas y los nombres de archivos de código. Escribe la interfaz y la documentación del proyecto en español.

| Elemento | Convención | Ejemplo |
| --- | --- | --- |
| Tablas PostgreSQL | snake_case en plural | `product_categories` |
| Columnas PostgreSQL | snake_case | `created_at` |
| Entidades y tipos TypeScript | PascalCase | `ProductCategory` |
| Variables, funciones y atributos | camelCase | `productId`, `findProduct` |
| Constantes globales | UPPER_SNAKE_CASE | `DEFAULT_PAGE_SIZE` |
| Componentes React y sus archivos | PascalCase | `ProductList`, `ProductList.tsx` |
| Archivos técnicos | kebab-case con sufijo descriptivo cuando aporte claridad | `product.service.ts`, `product.repository.ts`, `product.validation.ts` |
| Directorios y rutas | kebab-case, preferentemente plural para recursos | `/product-categories` |
| Códigos de error | Inglés | `INVALID_INPUT` |
| Mensajes de interfaz | Español | «Revisa los datos ingresados». |

Respeta los nombres reservados de Next.js, como `page.tsx`, `layout.tsx` y `route.ts`. Los ejemplos ilustran el estilo y no definen el modelo de datos.

## Estilo de código

- Mantén TypeScript estricto. Evita `any` sin justificación y usa inferencia cuando baste. Deriva los tipos de Drizzle o Zod en vez de duplicarlos.
- Escribe funciones pequeñas con nombres descriptivos y una responsabilidad clara. Evita clases, patrones y abstracciones si una función sencilla basta.
- Mantén un formato compacto y legible. Evita saltos de línea y comentarios redundantes. Documenta las decisiones no evidentes y las reglas de negocio relevantes.

## Datos y persistencia

- PostgreSQL es la fuente de verdad. Usa Drizzle ORM como vía principal de acceso.
- Adopta UUID como criterio inicial para identificadores internos. Mantén los códigos comerciales independientes de esos identificadores.
- Protege la integridad con claves primarias y foráneas, índices únicos y restricciones `CHECK` según corresponda.
- Define precisión y escala decimal según el importe o la cantidad. Evita la aritmética de punto flotante en cálculos monetarios.
- Usa `timestamptz` para instantes, incluidos los de auditoría, y `date` para fechas comerciales sin hora.
- Incorpora campos de auditoría cuando proceda. Evalúa la eliminación lógica por entidad en función de las necesidades de conservación.
- Versiona las migraciones y revisa el SQL antes de aplicarlas.

## Validaciones y errores

Valida las entradas en el servidor con Zod aunque el cliente ya las haya validado. Compón los esquemas de cada operación con los validadores de `common.validation.ts`. Decide en esa operación si teléfono y cargo admiten ausencia, NULL o conversión de texto vacío. No cambies la configuración global de Zod.

- UUID sin versión fija. El correo se recorta, se convierte a minúsculas y se valida hasta 254 puntos de código.
- Nombres y apellidos obligatorios de hasta 100 puntos de código tras recortar. Teléfono textual de hasta 30 y cargo de hasta 100.
- Usa `passwordSchema` al crear o cambiar contraseñas. Conserva espacios, mayúsculas y Unicode. No lo apliques automáticamente al inicio de sesión. Zod 4.6.7 cuenta puntos de código y Better Auth 1.7.30 usa `String.length` en unidades UTF-16. Ocho emojis simples como 😀 cuentan 8 y 16, respectivamente. Los límites de 15 y 128 pueden producir resultados distintos. Las secuencias combinadas tampoco equivalen necesariamente a un carácter visible.

### Contrato de las API JSON propias

`ApiResponse<T>` se discrimina mediante `ok`. En éxito, `apiSuccess` devuelve `{ ok: true, data: T }` con 200 por defecto o 201 para creación. Usa `data: null` si no hay contenido útil. No uses 204 ni 205 con JSON. En fallo, devuelve `{ ok: false, error: string, code: string, details?: ErrorDetail[] }`. Las respuestas nativas de Better Auth, las descargas, los binarios, las redirecciones y los protocolos externos mantienen su propio formato.

| HTTP | Códigos transversales |
| --- | --- |
| 400 | `BAD_REQUEST`, `INVALID_JSON`, `VALIDATION_ERROR` |
| 401 | `UNAUTHORIZED` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT` |
| 429 | `RATE_LIMIT_EXCEEDED` |
| 500 | `INTERNAL_SERVER_ERROR` |
| 503 | `SERVICE_UNAVAILABLE` |

Usa `AppError` con códigos estables y mensajes en español construidos por la aplicación. Solo incluye texto público confiable en mensajes y detalles 4xx. Un detalle contiene `field` (ruta como `items.0.quantity` o cadena vacía para el formulario) y `message`. Conserva todas las incidencias por campo. El adaptador Zod permite los textos explícitos de `VALIDATION_MESSAGES` y sustituye el resto por un mensaje genérico seguro. No interpolar entradas en mensajes ni usar valores sensibles como claves de campos.

`handleApiError` prioriza AppError, ZodError y persistencia, en ese orden. Omite detalles vacíos. En fallos de servidor solo publica la clasificación segura 500 o 503. No envíes ni registres objetos de error completos, consultas, parámetros, causas, trazas, restricciones, credenciales o datos personales. Si se requieren diagnósticos, define previamente una lista de propiedades y valores permitidos.

`handleDatabaseError` devuelve un AppError si encuentra una instancia de `pg.DatabaseError` directa o entre las ocho primeras causas, incluso dentro de Drizzle. Devuelve `undefined` en caso contrario. SQLSTATE 23505 y 23503 se traducen a 409, 23502 y 23514 a 500, 40001 y 40P01 a 503 y los desconocidos a 500. Evaluar reintentos en cada transacción, sin reintentos automáticos en el traductor.

### Límites de los Route Handlers

Limita el bloque `try` a lectura, validación y operaciones que deban traducirse. `readJson` solo clasifica como INVALID_JSON la sintaxis del cuerpo. Deja `redirect()`, `notFound()` y las API dinámicas de Next.js fuera del bloque siempre que sea posible. Si el bloque puede capturar señales del framework, llama a `handleApiError(error)` al principio del `catch`, antes de envolver el error. Propaga esas señales mediante `unstable_rethrow` para cadenas de causas acotadas. Usa `finally` para liberar recursos.

### Listados paginados futuros

Convención de respuesta, sin tipos ni utilidades de paginación en esta etapa.

```json
{
  "ok": true,
  "data": {
    "items": [],
    "pagination": { "page": 1, "pageSize": 20, "totalItems": 0, "totalPages": 0 }
  }
}
```

## Interfaz de usuario

- Usa Server Components por defecto y Client Components cuando se necesite interactividad.
- Reutiliza formularios y tablas cuando haya una necesidad real. Mantén el diseño consistente, accesible y adaptable.
- Contempla carga, errores y ausencia de datos. Solicita confirmación para operaciones sensibles.
- Aplica paginación y filtrado en el servidor cuando corresponda. En búsquedas interactivas, espera una pausa de escritura antes de consultar (`debounce`).

## Seguridad

- Verifica autenticación, autorización y entradas en el servidor. Aplica el mínimo privilegio.
- Mantén privadas las variables sensibles y protege los módulos exclusivos del servidor con `server-only`. Evita registrar secretos o datos sensibles.
- Nunca almacenes contraseñas en texto plano. Valida los archivos recibidos, guárdalos en almacenamiento privado y verifica permisos al servirlos.

## Verificaciones

Elige las comprobaciones según el cambio. Para documentación, revisa enlaces, coherencia y espacios con `git diff --check`.

| Comando | Qué comprueba |
| --- | --- |
| `npm run test` | Pruebas unitarias con Node.js Test Runner y tsx |
| `npm run lint` | Reglas de ESLint |
| `npm run typecheck` | Generación de tipos de rutas y verificación de TypeScript |
| `npm run build` | Compilación de producción |
| `npm run db:check` | Conexión de solo lectura, base, usuario y versión de PostgreSQL |

Escribe pruebas unitarias en `tests/unit/*.test.ts` con `node:test`, `node:assert/strict` y datos sintéticos. El patrón entre comillas lo resuelve Node.js, también en Windows. No dependas de servidores, credenciales, red o bases de datos. Mantén las futuras pruebas de integración y funcionales separadas.
