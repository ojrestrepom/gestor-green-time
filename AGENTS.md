<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## Gestor Green Time

**Desarrollar con calidad suficiente para operar de manera confiable, aprender del uso real y mejorar progresivamente.**

- Aplica la [metodología incremental basada en riesgos](docs/ROADMAP.md#metodología-de-implementación). Prioriza funcionalidades completas, soluciones sencillas y valor empresarial. Documenta las decisiones significativas.

- Para trabajar en interfaces, consulta la [guía oficial de diseño visual](docs/DISENO_VISUAL.md). Mantén la autorización en el servidor desde la primera versión de cada ruta privada.

- Consulta el [modelo de datos](docs/MODELO_DATOS.md) y respeta las [reglas de negocio aprobadas](docs/REGLAS_NEGOCIO.md) durante la implementación.

- Antes de implementar cambios, lee la documentación técnica relevante. Sigue las [convenciones](docs/CONVENCIONES.md), la [arquitectura](docs/ARQUITECTURA.md) y las [decisiones aprobadas](docs/DECISIONES.md).
- Usa inglés para el código, archivos, entidades, atributos, funciones y rutas. Escribe la interfaz y la documentación en español.
- Mantén el código compacto, legible y fácil de mantener. Prefiere soluciones sencillas y justifica cada dependencia nueva.
- Limita los cambios a la actividad solicitada. No alteres funciones ajenas, inventes reglas de negocio ni crees directorios vacíos o estructuras anticipadas.
- Resuelve las decisiones ordinarias de implementación dentro de las convenciones. Solicita aprobación previa de Oscar para refactorizaciones generales y decisiones empresariales, arquitectónicas o de seguridad con consecuencias relevantes. Los commits y las publicaciones requieren autorización explícita.
- Protege las credenciales y los datos sensibles. No ejecutes operaciones destructivas en bases de datos ni `drizzle-kit push`.
- Antes de implementar, consulta los [requerimientos](docs/REQUERIMIENTOS.md) y la [hoja de ruta](docs/ROADMAP.md). Los requerimientos propuestos o pendientes de validación no autorizan automáticamente su implementación.

### Eficiencia en el uso de recursos

- Limita el análisis a los archivos pertinentes. Reutiliza las decisiones y garantías ya comprobadas. Evita repetir revisiones y duplicar documentación.
- Ejecuta las verificaciones técnicas proporcionales al impacto del cambio. Reserva las compilaciones completas, las pruebas integrales y la automatización del navegador para cuando aporten garantías relevantes.
- Deja a Oscar las comprobaciones visuales sencillas, la validación funcional y las operaciones que requieran autorización. Evita pedir comprobaciones redundantes.
- Mantén los controles esenciales de seguridad, autorización, aislamiento de entornos e integridad de datos.
- Finaliza cuando se cumplan los criterios de aceptación. Resume los cambios, resultados, riesgos y pendientes sin reproducir salidas completas de pruebas satisfactorias.

### Autonomía y validación incremental

- Prioriza entregas con utilidad operativa independiente. Reutiliza patrones sencillos cuando exista una necesidad concreta.
- Decide sin solicitar aprobación los detalles técnicos ordinarios coherentes con la arquitectura. Consulta a Oscar ante contradicciones funcionales, decisiones de negocio relevantes o consecuencias difíciles de revertir.
- Aprovecha las restricciones nativas de PostgreSQL. Valida en el servidor las entradas, la autorización y las reglas de negocio. Evita duplicar comprobaciones sin una garantía adicional.
- Prueba selectivamente los comportamientos nuevos según su riesgo. Reserva preferentemente las suites integrales y compilaciones completas para cierres de módulos o fases. Informa brevemente del resultado y los riesgos pendientes.
- Agrupa las operaciones técnicas ordinarias ya autorizadas por el alcance sin pedir reconfirmación. Incluyen diagnósticos, migraciones incrementales aprobadas en DEV y TEST, sincronización e inicialización autorizadas y creación y limpieza de datos sintéticos en TEST. Verifica identidad y aislamiento y respeta los controles del entorno. Solicita autorización expresa para operaciones destructivas, cambios sensibles, actualizaciones de dependencias, intervenciones operativas, cambios en otros proyectos, commits y publicaciones.

### Ayuda al usuario

A partir de la implementación del sistema de ayuda en 3.7, toda funcionalidad nueva o modificada deberá incorporar o actualizar, cuando corresponda, la ayuda necesaria para su uso autónomo. Incluye conceptos, criterios de negocio, instrucciones y ejemplos. Mantén el contenido coherente con las funciones disponibles y las decisiones aprobadas.

### Criterios permanentes por módulo

- SEG-T01 · Cada nuevo módulo deberá definir sus permisos funcionales.
- SEG-T02 · Los permisos se incorporarán al catálogo central existente.
- SEG-T03 · El rol protegido SYSTEM_ADMIN recibirá los nuevos permisos mediante la sincronización establecida.
- SEG-T04 · Los demás roles conservarán sus permisos y podrán recibir los nuevos mediante la administración de roles.
- SEG-T05 · Las interfaces, rutas, servicios y operaciones deberán respetar los permisos efectivos del usuario.

Antes de cerrar cada fase, comprueba que cada funcionalidad relevante tenga documentación funcional y ayuda correspondiente. Distingue tres niveles. La documentación funcional explica propósito, reglas, límites y ejemplos. La técnica explica la implementación y sus garantías. El Centro de ayuda y la ayuda contextual enseñan a operar y resolver problemas. Mantén una fuente funcional común para desarrollo, ayuda y una futura asistencia inteligente limitada a consultas. Conserva la trazabilidad a las decisiones aprobadas.
