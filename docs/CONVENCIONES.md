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

Valida las entradas con Zod en el servidor, incluso cuando el cliente ya las haya validado. El diseño previsto contempla `AppError` para representar errores y `handleApiError` para convertirlos en respuestas HTTP seguras. Ambos están pendientes de implementación.

| Resultado | Respuesta prevista |
| --- | --- |
| Éxito con contenido | `ok: true` y `data` |
| Fallo | `ok: false` y `error` con `code` y, cuando sea útil y seguro, `details` |

Usa el estado HTTP apropiado para cada resultado. Nunca envíes errores internos, consultas SQL, credenciales ni trazas de ejecución al cliente.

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
| `npm run lint` | Reglas de ESLint |
| `npm run typecheck` | Generación de tipos de rutas y verificación de TypeScript |
| `npm run build` | Compilación de producción |
| `npm run db:check` | Conexión de solo lectura, base, usuario y versión de PostgreSQL |

Las pruebas funcionales, unitarias y de integración se incorporarán según avance el proyecto.
