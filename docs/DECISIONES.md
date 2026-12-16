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

## Propuestas

La gestión centralizada mediante `AppError` y `handleApiError` se describe en las [convenciones](CONVENCIONES.md). Su contrato definitivo sigue abierto.

## Pendientes

- **Diseño de dominio.** Quedan por definir el modelo de datos y el método de valoración de inventario, dentro de los [principios de arquitectura](ARQUITECTURA.md).
- **Dependencias de desarrollo.** Dar seguimiento al aviso moderado [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) de `esbuild` 0.18.20, dependencia transitiva de Drizzle Kit a través de `@esbuild-kit/esm-loader` y `@esbuild-kit/core-utils`. La auditoría de producción registrada como antecedente reportó cero vulnerabilidades. Evaluar la compatibilidad de la actualización y repetir la auditoría antes de cerrar el seguimiento. No ejecutar `npm audit fix --force` sin evaluación previa.
