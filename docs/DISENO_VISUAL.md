# Gestor Green Time · Diseño visual, identidad gráfica y experiencia de usuario

**Referencia oficial de 2.6.1.** Diseño y documentación aprobados por Oscar. Esta guía orienta las interfaces de la [fase 02](ROADMAP.md). Las [quince decisiones aprobadas](DECISIONES.md) se aplicarán de forma progresiva a partir de 2.6.2, previa autorización.

## 1. Propósito y principios de diseño

Gestor Green Time acompaña el trabajo operativo cotidiano de la empresa. Cada pantalla debe permitir reconocer en qué sección se está, qué requiere atención y qué acción puede realizarse a continuación.

- **Profesional y moderna.** Dar prioridad al contenido, con títulos descriptivos y una jerarquía visual clara. Reservar la presentación institucional para el acceso.
- **Compacta y productiva.** Mantener cerca los datos relacionados y sus acciones. Evitar grandes espacios vacíos, adornos y animaciones que retrasen tareas repetidas.
- **Consistente y reutilizable.** Dar a cada acción el mismo nombre, aspecto y comportamiento en todos los módulos.
- **Accesible.** Permitir completar las tareas con teclado, controles táctiles y tecnologías de asistencia. Conservar la legibilidad al aumentar el texto o reducir el ancho disponible.

## 2. Identidad corporativa

Green Time cuenta con un logotipo original de composición circular, con una hoja, una gota y el nombre **GREEN TIME**. Actualmente carece de manual de identidad corporativa y de sitio web institucional. Oscar autorizó definir la identidad del aplicativo conservando el logotipo original.

Usar el archivo original, con sus proporciones y composición intactas. Evitar redibujarlo, recortarlo, recolorearlo o sustituir su texto. Si el fondo dificulta su lectura, ajustar la superficie de apoyo. Darle un nombre accesible cuando identifique por sí solo a la empresa y evitar repetirlo cuando el texto adyacente ya cumpla esa función.

En 2.6.2.A se conservó el PNG original de 409 × 409 píxeles, con transparencia y 151 310 bytes. Su SHA-256 es `269d06dc54620bc52abd3bd41fe4de6788c7ae3713d22aec2c8a071b5aa413d2`. Presentar el logotipo original preferiblemente sobre una superficie blanca, incluso dentro de paneles institucionales oscuros. Las letras y la gota transparentes pierden contraste sobre verde profundo. Respetar su proporción y dejar espacio alrededor del aro.

El símbolo funcional combina aro, hoja bicolor y gota sin texto para espacios de 24, 32 y 40 px. El favicon simplifica la hoja en blanco sobre verde primario. Ambos complementan el original.

## 3. Paleta de colores aprobada

La paleta se inspira en el logotipo. Los valores fueron propuestos para el aplicativo y no proceden de una medición exacta del original. Centralizarlos en variables CSS y exponerlos a Tailwind CSS por función. Evitar hexadecimales repetidos en componentes. Aunque dos usos compartan valor, distinguir su significado, por ejemplo acción principal y éxito.

### Identidad

| Uso | Color | Aplicación |
| --- | --- | --- |
| Verde corporativo | `#16A34A` | Acentos de marca y elementos gráficos |
| Verde primario | `#15803D` | Acción principal con texto blanco |
| Verde profundo | `#14532D` | Panel institucional y texto destacado sobre fondos claros |
| Navegación oscura | `#18352B` | Fondo de la barra lateral |
| Verde suave | `#DCFCE7` | Selección o realce con texto oscuro |
| Fondo de énfasis | `#F0FDF4` | Información destacada con énfasis discreto |

### Neutros

| Uso | Color | Aplicación |
| --- | --- | --- |
| Fondo general | `#F5F7F8` | Espacio de trabajo |
| Superficies | `#FFFFFF` | Formularios, tablas, tarjetas y diálogos |
| Bordes | `#E2E8F0` | Separadores discretos |
| Texto secundario | `#64748B` | Ayudas sobre blanco |
| Texto habitual | `#334155` | Contenido, etiquetas y valores |
| Texto principal | `#0F172A` | Títulos y datos prioritarios |

### Semánticos

| Uso | Color | Ejemplo de significado |
| --- | --- | --- |
| Éxito | `#15803D` | Cambios guardados |
| Advertencia | `#B45309` | Atención necesaria antes de continuar |
| Error | `#B91C1C` | Valor que debe corregirse |
| Información | `#1D4ED8` | Orientación contextual |

### Combinaciones de referencia

Contrastes aproximados calculados para colores sólidos sin transparencia. Para texto de tamaño normal, tomar como referencia mínima 4,5:1. Comprobar de nuevo cada estado en su fondo efectivo.

| Combinación | Contraste | Criterio de uso |
| --- | ---: | --- |
| Blanco sobre verde primario | 5,02:1 | Botón principal |
| Blanco sobre verde corporativo | 3,30:1 | Evitar para texto normal |
| Blanco sobre verde profundo | 9,11:1 | Mensaje institucional |
| Blanco sobre navegación oscura | 13,27:1 | Etiquetas de navegación |
| Texto secundario sobre blanco | 4,76:1 | Ayuda de formulario |
| Texto secundario sobre fondo general | 4,43:1 | Usar texto habitual en su lugar |

El borde discreto sobre blanco alcanza solo 1,23:1. Cuando identificar un control dependa de su contorno, emplear un color de mayor contraste. Los indicadores de foco y los estados deben distinguirse también sobre superficies oscuras.

## 4. Tipografía e iconografía

Usar **Geist Sans** como fuente principal, aprovechando la configuración existente. No añadir fuentes. Mantener una jerarquía estable entre título de página, subtítulos, etiquetas, contenido y ayudas. Usar tamaño y peso para ordenar la lectura sin depender de textos tenues.

Alinear los números comparables por columna y utilizar cifras tabulares cuando faciliten leer cantidades, importes o totales. Mantener visibles unidades y encabezados.

**Lucide React** será la biblioteca de iconos a partir de 2.6.2. Mantener tamaños y trazos consistentes y usar un mismo símbolo para la misma acción. Evitar adornos. Un botón que solo muestra un icono necesita nombre accesible y foco visible. Los iconos redundantes junto a texto se omiten de la lectura asistida.

## 5. Tema y densidad visual

El tema inicial será claro, con navegación lateral oscura. Usar superficies blancas sobre el fondo general, bordes discretos y sombras moderadas para capas superpuestas. El modo oscuro completo queda para una evolución posterior.

Aplicar una escala de espaciado compartida. Dejar menos separación entre etiqueta, campo y ayuda que entre grupos de campos. Aprovechar el ancho en escritorio para relacionar datos y comparar filas. En tablas administrativas, distinguir encabezados, filas, selección y acciones sin reducir las áreas táctiles para ganar densidad.

## 6. Diseño del inicio de sesión

### Escritorio

Organizar dos áreas complementarias. La persona debe localizar el formulario y su acción principal al abrir la página.

| Área institucional | Área funcional |
| --- | --- |
| Fondo verde profundo con el logotipo original sobre una superficie blanca | Fondo claro y título «Iniciar sesión» |
| Identificación de Green Time | Campos «Correo electrónico» y «Contraseña» con etiquetas visibles |
| Mensaje propuesto «Organiza. Controla. Crece.» | Control «Mostrar contraseña» o «Ocultar contraseña» |
| Texto breve propuesto «Centraliza las operaciones de tu empresa en Gestor Green Time.» | Botón «Iniciar sesión», estado de procesamiento y errores |
| | «Acceso exclusivo para usuarios autorizados. Si necesitas ayuda, contacta al administrador.» |

Ocultar la contraseña al inicio. Cambiar el nombre accesible del control al alternar la visibilidad y conservar el foco. Permitir enviar con Enter, pegar credenciales y usar gestores de contraseñas. Mientras se procesa la solicitud, anunciar el progreso y evitar envíos duplicados.

Explicar los errores de formato junto al campo. Ante credenciales rechazadas, conservar el mensaje uniforme del servidor sin revelar existencia o estado de la cuenta. Si se agota la cuota, indicar la espera recibida sin reintentar automáticamente. Distinguir la indisponibilidad del servicio de un rechazo de credenciales.

No ofrecer registro público, «Recordar sesión», recuperación por correo, acceso social ni otras modalidades no aprobadas.

### Tabletas y celulares

Cuando el ancho deje de permitir dos áreas legibles, reducir la identidad a un encabezado compacto. Priorizar el formulario en una columna y mantener accesibles la acción principal y los errores con el teclado virtual abierto.

## 7. Layout privado

| Región | Contenido y comportamiento |
| --- | --- |
| Encabezado superior | Control para plegar o desplegar la navegación, logotipo, nombre Gestor Green Time e identificación del usuario autenticado. El menú de cuenta ofrece cambio voluntario de contraseña y cierre de sesión. |
| Barra lateral izquierda | Fondo de navegación oscura. Agrupar opciones por módulo, con iconos y etiquetas consistentes. Distinguir la opción activa mediante forma o peso además de color e indicar la página actual a tecnologías de asistencia. |
| Área principal | Fondo claro, título de sección y contenido flexible. Añadir referencias de navegación solo si aclaran la ubicación. Incluir accesos rápidos cuando faciliten tareas disponibles y autorizadas. |

En escritorio, plegar la barra libera espacio para el contenido sin perder la identificación accesible de las opciones. En móvil, mostrar la navegación bajo demanda, permitir cerrarla con Escape y devolver el foco al control que la abrió. Evitar que el encabezado o el panel oculten el elemento enfocado.

La página inicial debe reflejar el acceso real del usuario. Omitir cifras simuladas, módulos futuros y enlaces sin destino. Habilitar opciones administrativas a medida que existan las rutas, las operaciones y sus controles de autorización.

## 8. Navegación y autorización

Combinar estado de sesión, estado de credencial, permisos efectivos y disponibilidad del módulo. Aplicar los [contratos de autenticación y autorización](ARQUITECTURA.md#contratos-públicos-de-b2) y las [reglas de negocio](REGLAS_NEGOCIO.md).

| Estado | Experiencia permitida |
| --- | --- |
| `UNAUTHENTICATED` | Presentar el acceso sin contenido privado. |
| `DENIED` | Informar de la restricción con orientación segura. Permitir cerrar la sesión cuando corresponda. |
| `PASSWORD_CHANGE_REQUIRED` | Limitar la experiencia al cambio obligatorio y al cierre. Tras el cambio, solicitar una nueva autenticación. |
| `AUTHENTICATED` | Mostrar el espacio ordinario con las opciones implementadas para las que el usuario tenga permisos efectivos. |

Mientras se resuelve la sesión o si falla la consulta, evitar mostrar contenido privado, incluso transitoriamente. Diferenciar un error de servicio de la ausencia de acceso. Ocultar una opción solo orienta la navegación. El servidor debe verificar cada acceso y operación, incluido el acceso directo por URL.

**Protección desde la primera exposición.** La división de 2.6 es organizativa. Si falta protección efectiva, mantener la ruta privada sin exponer. En 2.6.6 se concretarán los mecanismos de protección y navegación por permisos.

## 9. Componentes transversales

Implementar los componentes progresivamente cuando una pantalla los necesite. Usar Tailwind CSS y las variables comunes, sin incorporar inicialmente una biblioteca completa de componentes UI.

| Elemento | Criterio compartido |
| --- | --- |
| Botones | Destacar la acción principal del grupo. Dar menor peso a opciones secundarias. Nombrar las acciones destructivas con un verbo preciso y confirmar las sensibles. |
| Campos, etiquetas y ayudas | Mantener la etiqueta visible, indicar campos opcionales y asociar las instrucciones al control. No usar el texto de ejemplo como única etiqueta. |
| Validación | Explicar qué se debe corregir, asociar el mensaje al campo y facilitar el desplazamiento al primer error. Conservar entradas no sensibles cuando proceda. |
| Procesamiento | Anunciar la tarea en curso, impedir envíos repetidos y recuperar los controles al finalizar. |
| Tarjetas y superficies | Agrupar información relacionada. Evitar encadenar contenedores sin una función clara. |
| Tablas administrativas | Identificar columnas, orden y acciones por fila. Mantener alineación numérica, filtros y paginación cuando correspondan. |
| Indicadores de estado | Combinar texto con color y, si ayuda, un icono. Usar el mismo término en tablas, detalle y formularios. |
| Diálogos de confirmación | Identificar la operación y su consecuencia, ofrecer cancelación y gestionar el foco al abrir y cerrar. |
| Notificaciones | Anunciar el resultado sin interrumpir tareas ajenas. Mantener disponibles los mensajes que exijan una decisión. |
| Estados vacíos | Distinguir entre falta de registros y filtros sin resultados. Ofrecer una acción pertinente solo si está autorizada. |
| Acceso denegado | Explicar la restricción sin revelar datos protegidos. Ofrecer una salida segura o contacto con el administrador. |

## 10. Accesibilidad y diseño responsive

Tomar como referencia los criterios aplicables de **WCAG 2.2 nivel AA** y el requisito RNF-006 de [requerimientos](REQUERIMIENTOS.md). La conformidad efectiva deberá verificarse durante la implementación.

- **Teclado y foco.** Recorrer acciones en orden lógico, con foco visible y sin trampas de teclado. Comprobar menús, diálogos y formularios sin ratón.
- **Lectura y comunicación.** Asociar etiquetas y ayudas, anunciar errores y cambios de estado, y comprobar que cada función sea comprensible sin distinguir colores.
- **Contraste.** Verificar texto, iconos significativos, controles, selección y foco en sus estados reales. Revisar las combinaciones al cambiar fondo, opacidad o interacción.
- **Escritorio.** Priorizar comparación de datos, navegación estable y acceso rápido a acciones frecuentes.
- **Tabletas.** Plegar la navegación si reduce demasiado el área útil. Reorganizar formularios y mantener controles táctiles separados.
- **Celulares y ampliación.** Priorizar una columna, permitir el ajuste del texto y evitar desplazamiento horizontal de la página. Si una tabla exige dos dimensiones, limitar el desplazamiento a su propio contenedor y conservar el contexto de cada columna.

En 2.6.8 se comprobará en navegador el recorrido completo, incluidos formularios, cookies, redirecciones, cambio obligatorio, cierre, navegación y estados de acceso.

## 11. Separación de identidad y componentes reutilizables

| Identidad de Green Time | Infraestructura visual reutilizable |
| --- | --- |
| Logotipo, nombre, paleta, textos institucionales y recursos gráficos | Layouts, navegación, formularios, tablas, botones, diálogos, estados y demás controles transversales |

Mantener la identidad en recursos, constantes de marca y variables CSS. Un botón debe expresar una función como «principal» o «destructiva» sin incluir colores corporativos literales. Los componentes de composición podrán recibir el nombre y el logotipo sin acoplar los controles básicos a Green Time.

No desarrollar un motor de temas, personalización dinámica ni infraestructura multiempresa. Tras completar y aprobar la fase 02 y antes de iniciar la fase 03 se evaluará la extracción de una plantilla empresarial independiente y reutilizable, según la [decisión de planificación](DECISIONES.md#evaluación-de-una-plantilla-empresarial-reutilizable). Se excluirán datos reales, secretos, credenciales y lógica específica del negocio.

## 12. Organización prevista

Las rutas siguientes orientan el trabajo futuro. Los archivos existentes se adaptarán en su actividad correspondiente. Crear los demás recursos y directorios solo cuando sean necesarios.

| Ruta | Responsabilidad |
| --- | --- |
| `public/branding/logo.png` | Logotipo original sin cambios |
| `public/branding/symbol.svg` | Símbolo compacto vectorial |
| `src/app/favicon.ico` | Icono único de Next.js con tamaños de 16, 32 y 48 px |
| `src/app/globals.css` | Variables de color y estilos transversales |
| `src/app/layout.tsx` | Tipografía base y metadatos globales |
| `src/components/ui/` | Controles reutilizables |
| `src/components/auth/` | Formularios y estados de autenticación |
| `src/components/layout/` | Encabezado, navegación y composición privada |
| `src/constants/branding.ts` | Nombre, textos institucionales y referencias de marca |

`BRANDING` centraliza nombre, empresa, descripción, lema y rutas públicas del PNG y el SVG. El layout raíz utiliza el nombre y la descripción para los metadatos en español. Next.js descubre el ICO por convención. La portada provisional utiliza el PNG sin transformación.
