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

La paleta se inspira en el logotipo. Los valores fueron propuestos para el aplicativo y no proceden de una medición exacta del original. En `src/app/globals.css`, `:root` define los valores y `@theme inline` los expone a Tailwind CSS 4 mediante `--color-*`, sin duplicar hexadecimales. Evitar hexadecimales repetidos en componentes. Aunque dos usos compartan valor, distinguir su significado, por ejemplo acción principal y éxito.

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
| Texto atenuado (`--muted-foreground`) | `#64748B` | Ayudas sobre blanco |
| Texto habitual (`--text-secondary`) | `#334155` | Contenido, etiquetas y valores |
| Texto principal | `#0F172A` | Títulos y datos prioritarios |

### Semánticos

| Uso | Color | Ejemplo de significado |
| --- | --- | --- |
| Éxito | `#15803D` | Cambios guardados |
| Advertencia | `#B45309` | Atención necesaria antes de continuar |
| Error | `#B91C1C` | Valor que debe corregirse |
| Información | `#1D4ED8` | Orientación contextual |

### Variables y utilidades de 2.6.2.B

| Grupo | Variables de `:root` |
| --- | --- |
| Identidad | `--brand`, `--primary`, `--primary-hover`, `--primary-soft`, `--accent` |
| Superficies y navegación | `--background`, `--surface`, `--border`, `--sidebar` |
| Texto | `--foreground`, `--text-secondary`, `--muted-foreground` |
| Estados | `--success`, `--warning`, `--danger`, `--info` |

Las utilidades conservan el nombre semántico, como `bg-surface`, `hover:bg-primary-hover` y `border-border`. Para `--text-secondary` se usa `text-secondary`. Se reutiliza `text-surface` sobre acciones principales y navegación oscura. Reservar `border-muted-foreground` para límites esenciales sobre blanco o fondo general. No se necesitaron colores adicionales.

### Combinaciones de referencia

Contrastes aproximados calculados para colores sólidos sin transparencia. Para texto de tamaño normal, tomar como referencia mínima 4,5:1. Comprobar de nuevo cada estado en su fondo efectivo.

| Combinación | Contraste | Criterio de uso |
| --- | ---: | --- |
| Blanco sobre verde primario | 5,02:1 | Botón principal |
| Blanco sobre verde corporativo | 3,30:1 | Evitar para texto normal |
| Blanco sobre verde profundo | 9,11:1 | Mensaje institucional |
| Blanco sobre navegación oscura | 13,27:1 | Etiquetas de navegación |
| Texto atenuado sobre blanco | 4,76:1 | Ayuda de formulario |
| Texto atenuado sobre fondo general | 4,43:1 | Usar texto habitual en su lugar |
| Texto principal sobre blanco / fondo general | 17,85 / 16,61:1 | Lectura principal |
| Texto habitual sobre blanco / fondo general | 10,35 / 9,64:1 | Contenido y ayudas |
| Verde profundo sobre verde suave | 8,30:1 | Estado de la portada |
| Éxito, advertencia, error e información sobre blanco | 5,02 / 5,02 / 6,47 / 6,70:1 | Acompañar el color con texto |
| Selección de texto principal sobre verde suave | 16,26:1 | Selección global |

Según la luminancia relativa de los colores sRGB, exigir al menos 3:1 para indicadores y límites esenciales frente al color adyacente y para texto grande (18 pt o 14 pt en negrita). El borde atenuado alcanza 4,76:1 sobre blanco y 4,43:1 sobre fondo general. El foco de teclado combina un contorno azul de 2 px (6,70:1 sobre blanco y 6,24:1 sobre fondo general) con una franja blanca de 2 px para fondos oscuros (13,27:1 sobre navegación). En colores forzados se utiliza el indicador del sistema `Highlight`.

El borde discreto sobre blanco alcanza solo 1,23:1. Cuando identificar un control dependa de su contorno, emplear un color de mayor contraste. Los indicadores de foco y los estados deben distinguirse también sobre superficies oscuras.

## 4. Tipografía e iconografía

El cuerpo usa **Geist Sans** a 0,875 rem (14 px de referencia) con interlineado 1,5. Geist Mono sigue disponible. Mantener la raíz ajustable por el navegador. Como guía, usar 0,75–0,8125 rem para texto secundario (12–13 px), 1,5 rem para títulos de página (24 px) y 1,125 rem para secciones (18 px). La portada institucional conserva su escala propia. No añadir fuentes. Mantener una jerarquía estable entre título de página, subtítulos, etiquetas, contenido y ayudas. Usar tamaño y peso para ordenar la lectura sin depender de textos tenues.

Alinear los números comparables por columna y utilizar cifras tabulares cuando faciliten leer cantidades, importes o totales. Mantener visibles unidades y encabezados.

**Lucide React 1.94.0** está disponible desde 2.6.2.B. Importar explícitamente cada icono necesario. Mantener tamaños y trazos consistentes y usar un mismo símbolo para la misma acción. Evitar adornos. Un botón que solo muestra un icono necesita nombre accesible y foco visible. Los iconos redundantes junto a texto se omiten de la lectura asistida.

## 5. Tema y densidad visual

El tema es claro estable (`color-scheme: light`), con navegación lateral oscura prevista. Se respeta la reducción de movimiento con desplazamiento inmediato y sin animaciones globales. Para futuras transiciones, preferir `motion-safe:`. Usar superficies blancas sobre el fondo general, bordes discretos y sombras moderadas para capas superpuestas. El modo oscuro completo queda para una evolución posterior.

Referencias flexibles en píxeles con la escala de espaciado de Tailwind. Campos de 40, botones de 36–40, filas de 40–44, radios de 6–8, encabezado de 56 y navegación de 240 desplegada o 64 plegada. Permitir que el contenido crezca con el texto. Procurar objetivos de al menos 24 × 24 px CSS con separación suficiente.

Aplicar una escala de espaciado compartida. Dejar menos separación entre etiqueta, campo y ayuda que entre grupos de campos. Aprovechar el ancho en escritorio para relacionar datos y comparar filas. En tablas administrativas, distinguir encabezados, filas, selección y acciones sin reducir las áreas táctiles para ganar densidad.

**Comprobación en Edge de 2.6.2.B.** La portada compilada mantuvo la superficie blanca, Geist a 14/21 px en el cuerpo y los colores previstos a 1280 × 800 y 390 × 844, con preferencia oscura en móvil. Sin desbordamiento horizontal, también al simular 200 % mediante 640 × 400 píxeles CSS a escala 2. En una comprobación temporal aislada se verificaron las utilidades de color, el cambio al pasar el puntero, el foco con Tab y los colores forzados. Queda pendiente validar el contraste de cada estado, el recorrido con teclado y la visibilidad del foco en los componentes y flujos de las interfaces funcionales. Estas comprobaciones parciales no acreditan conformidad integral con WCAG 2.2 AA.

## 6. Diseño del inicio de sesión

### Composición de 2.6.3.A y 2.6.3.B

La ruta pública `src/app/(auth)/login/page.tsx` compone la página y define «Iniciar sesión» como título bajo la plantilla institucional. El grupo no cambia la URL `/login`. Se conserva `/` sin redirección. En `src/components/auth/`, `AuthShell.tsx` usa `BRANDING` en servidor y `LoginAccess.tsx` decide entre `LoginForm.tsx` y `SessionStatus.tsx` en el cliente. No hay layout adicional.

### Escritorio

Desde el punto de corte `lg` se usan dos columnas iguales. El formulario se centra con un máximo de 25 rem (400 px de referencia). La persona debe localizar el formulario y su acción principal al abrir la página.

| Área institucional | Área funcional |
| --- | --- |
| Fondo verde profundo con el logotipo original sobre una superficie blanca | Fondo claro y título «Iniciar sesión» |
| Identificación de Green Time | Campos «Correo electrónico» y «Contraseña» con etiquetas visibles |
| Lema «Organiza. Controla. Crece.» | Control «Mostrar contraseña» o «Ocultar contraseña» |
| Descripción «Sistema de gestión empresarial» | Botón «Iniciar sesión», estado de procesamiento y errores |
| | Icono de escudo y «Acceso exclusivo para usuarios autorizados» |

**Aprobación visual de 2.6.3.B.** Oscar aprobó en escritorio y móvil el formulario habilitado, los estados provisionales de sesión y la recuperación. El único título principal identifica el formulario. Dos `FormField` asocian etiquetas, obligatoriedad y errores a `Input` (correo, `username`) y `PasswordInput` (contraseña oculta, `current-password`). El botón de visibilidad conserva el valor y el foco. Se permite pegar. Los valores se leen directamente de los controles para incluir el autocompletado. React mantiene los errores y el estado de presentación, sin guardar la contraseña en su estado.

Al perder el foco se valida el campo con el esquema correspondiente de `signInSchema.shape`. Cada envío valida de nuevo ambos controles con `signInSchema.safeParse` y enfoca el primer error. `noValidate` evita los mensajes nativos sin quitar `required`. Cuando el conjunto es válido, el esquema devuelve el correo recortado y en minúsculas y la contraseña intacta. Se usa la regla de credencial actual, sin aplicar la política de creación ni imponer `maxLength`.

**Estrategia de envío seguro aprobada en 2.6.3.B.** El HTML inicial solo presenta «Verificando sesión» y un aviso para quienes no tengan JavaScript. No hay campos antes de la hidratación. Tras consultar la sesión, el formulario permite clic e Intro cuando corresponde. Se conserva `method="dialog"` fuera de un diálogo como defensa adicional frente al envío nativo, comprobada en Edge. `preventDefault()` cancela el envío y el único transporte de credenciales es el POST JSON del mismo origen. Se retiró el aviso provisional. Queda pendiente la compatibilidad con gestores reales.

Durante el inicio se deshabilitan los controles y se anuncia el procesamiento. Al resolverse el POST, incluso con error, se vacía la contraseña y se restablece el modo oculto. Se espera la sesión efectiva antes de cambiar de vista. Los encabezados reciben el foco al cambiar de estado. Las incidencias de campo se asocian con `FormField` y los errores generales se anuncian mediante `Alert`.

| Estado efectivo | Presentación dentro de `AuthShell` |
| --- | --- |
| UNAUTHENTICATED | Formulario de inicio de sesión |
| DENIED | Formulario con aviso de acceso no permitido |
| AUTHENTICATED | Transición a `/home` y nueva comprobación de la sesión en el servidor |
| PASSWORD_CHANGE_REQUIRED | Llave, «Establece tu contraseña», formulario de cambio obligatorio y cierre disponible mientras no se procesa el cambio |
| Verificación fallida o resultado incierto | «No se pudo verificar la sesión» y «Volver a consultar» |

Ambos cierres se bloquean durante la operación. La recuperación consulta el servidor sin reenviar credenciales. No se muestra el perfil ni la lista de permisos. El acceso a `/home` se limita a sesiones normales.

Explicar los errores de formato junto al campo. Ante credenciales rechazadas, conservar el mensaje uniforme del servidor sin revelar existencia o estado de la cuenta. Si se agota la cuota, indicar la espera recibida sin reintentar automáticamente. Distinguir la indisponibilidad del servicio de un rechazo de credenciales.

No ofrecer registro público, «Recordar sesión», recuperación por correo, acceso social ni otras modalidades no aprobadas.

### Cambio obligatorio de contraseña

**2.6.4.A · Completada y aprobada.** Oscar aprobó la presentación en escritorio y móvil, incluidos los mensajes de validación, el bloqueo provisional de «Cambiar contraseña» y la acción secundaria «Cerrar sesión», disponible sin completar el cambio.

**2.6.4.B · Completada y aprobada.** Oscar aprobó la integración funcional y la presentación en escritorio y móvil. El panel de `/login` conserva `AuthShell`. Bajo la llave y el título se explica la sustitución de la contraseña temporal y la necesidad de volver a iniciar sesión. Tres controles `PasswordInput` dentro de `FormField` permiten mostrar cada valor por separado. Se utiliza `current-password` para la contraseña actual y `new-password` para la nueva y su confirmación.

Al perder el foco se muestran errores asociados al campo. Al editar se vuelven a evaluar los campos visitados. La ayuda indica de 15 a 128 caracteres, contados como puntos de código Unicode. Los valores se leen directamente de los controles y se conservan literalmente. La confirmación queda fuera de `changePasswordSchema`. «Cambiar contraseña» es el único botón de envío. Admite clic e Intro. Los controles de visibilidad y «Cerrar sesión» usan `type="button"`. El cierre sigue fuera del formulario.

Durante «Cambiando contraseña…» quedan bloqueados los ocho controles. Los errores locales conservan los valores y llevan el foco al primer campo inválido. Los rechazos sin campo inequívoco muestran una indicación general. Los campos limpiados vuelven a quedar ocultos.

Tras un cambio confirmado, «Contraseña actualizada» se anuncia en el formulario de inicio de sesión. Si el resultado es incierto, «No se pudo confirmar el cambio» ofrece «Volver a consultar». La consulta puede devolver el formulario restringido vacío o el inicio de sesión con un aviso neutral. Solo la confirmación estricta del cambio muestra éxito.

**Comprobaciones adicionales de A en Edge.** Se utilizó HTTPS local con una identidad sintética restringida de TEST. Se revisaron escritorio, móvil, ancho mínimo de 320 px y una ampliación equivalente al 200 % mediante ventana de 720 × 450 y escala 2. No hubo desbordamiento horizontal, incluso con errores a 320 px. Se comprobaron tabulación, foco visible, etiquetas, mensajes asociados, visibilidad independiente, espacios y Unicode, valores válidos y cierre efectivo. La edición, Enter y los intentos de envío nativo no generaron solicitudes HTTP. La captura de procesamiento corresponde al componente renderizado por separado, sin operación real.

El contraste calculado del aviso sobre su fondo es 6,16:1 y el del texto de error sobre blanco es 6,47:1. En B el botón habilitado recupera el contraste del primario (5,02:1). Se comprobó en Edge sin desbordamiento horizontal a 1440, 390 y 320 px y con ampliación equivalente al 200 %. Se revisaron los errores, la operación en curso, la recuperación y la confirmación. Quedan pendientes lectores de pantalla, gestores de credenciales y teclados virtuales en dispositivos físicos. No se acredita conformidad integral con WCAG 2.2 AA.

### Tabletas y celulares

Cuando el ancho deje de permitir dos áreas legibles, reducir la identidad a un encabezado compacto. Priorizar el formulario en una columna y mantener accesibles la acción principal y los errores con el teclado virtual abierto.

En 2.6.3.A el panel superior conserva logotipo sobre blanco, nombre, descripción y lema. Se permite desplazamiento vertical sin alturas fijas. Se verificó en Edge el HTML compilado de `/login` a 1280 × 800, 1440 × 900, 768 × 1024, 390 × 844 y 320 × 640, además de 640 × 400 a escala 2. Sin desbordamiento horizontal ni deformación del logotipo.

**Contraste.** Sobre verde profundo, el blanco alcanza 9,11:1 y el verde suave 8,30:1. Sobre blanco, texto secundario 10,35:1, bordes de campos 4,76:1, foco 6,70:1 y escudo 5,02:1. El botón activo alcanza 5,02:1. La opacidad reducida del bloqueo provisional de A ya no corresponde al botón habilitado. El procesamiento conserva el contraste del botón activo.

## 7. Layout privado

**2.6.5 · Completada y aprobada.** Oscar aprobó la presentación y el funcionamiento del espacio privado. La cabecera blanca muestra la marca, el nombre del usuario y la acción de cierre. En pantallas pequeñas conserva el logotipo y compacta la acción con un icono etiquetado. La opción activa se identifica por el fondo verde, el peso del texto y `aria-current="page"`. En 2.7, Administración muestra Usuarios con `users.read` y Roles con `roles.read`. Ambos usan tablas adaptables y formularios modales. En Roles, los permisos se agrupan por módulo con descripciones en español. La bienvenida utiliza el nombre de pila, la fecha de Colombia y el lema institucional.

| Región | Contenido y comportamiento |
| --- | --- |
| Encabezado superior | Control para plegar o desplegar la navegación, logotipo, nombre Gestor Green Time e identificación del usuario autenticado. El cierre está disponible directamente. El cambio voluntario de contraseña queda para una intervención posterior. |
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

**Protección desde la primera exposición.** La división de 2.6 es organizativa. Si falta protección efectiva, mantener la ruta privada sin exponer. Desde 2.6.6 el servidor aplica la misma regla de acceso al enlace y a la página. «Inicio» y «Centro de ayuda» están disponibles para toda sesión normal.

**Ayuda contextual.** Situar el icono de información junto a la etiqueta, fuera del elemento que activa el campo. Usar un botón Ayuda para la sección activa. En el panel lateral adaptable, permitir ampliar una explicación, consultar artículos relacionados y volver sin navegar fuera del formulario. Al abrir, enfocar el encabezado. Al cerrar con Escape o Cerrar, devolver el foco al botón de origen y mantener el diálogo inferior. Reservar la navegación en la misma pestaña para el centro independiente.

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

### Componentes básicos de 2.6.2.C

Importar por nombre desde cada archivo de `@/components/ui/`. Solo `PasswordInput` declara `"use client"`. Los demás se pueden renderizar en servidor. Los eventos, los valores controlados y las referencias interactivas se gestionan en el árbol cliente. Los controles y mensajes admiten `className` para espaciado o composición sin resolver automáticamente utilidades Tailwind contradictorias.

| Componente | Contrato y comportamiento |
| --- | --- |
| `Button` | Propiedades de botón nativo. Por defecto `type="button"`, `variant="primary"`, `size="md"` y `loading={false}`. También admite `secondary`, `danger` y `ghost`. Mínimos flexibles de 32, 40 y 44 px para `sm`, `md` y `lg`. `icon` recibe un icono de Lucide. Proporcionar texto o nombre accesible. |
| `Input` | Propiedades nativas y `ref` de React 19 en el campo. Altura mínima de 40 px, contorno visible y borde reforzado ante `aria-invalid`. Acompañar el estado con un mensaje de corrección. |
| `PasswordInput` | Propiedades de Input salvo `type`. Conserva un único campo, su referencia y el valor controlado o no controlado. Solo mantiene en estado la visibilidad. El botón nativo de 32 px alterna «Mostrar contraseña» y «Ocultar contraseña» sin enviar el formulario. Se deshabilita junto con el campo. |
| `FormField` | `label`, `htmlFor`, `required`, `description`, `error` y un único control directo. El consumidor aporta las ayudas y errores. |
| `Alert` | `variant` admite `info` (predeterminado), `success`, `warning` y `error`. Recibe título opcional en `title` y contenido en `children`. El icono es decorativo y la categoría tiene texto para lectores de pantalla. |

Durante `loading`, Button se deshabilita, marca `aria-busy` y reemplaza el icono con un indicador que solo gira si se permite el movimiento. Presenta `loadingText` o conserva el contenido. El consumidor controla el procesamiento y la operación empresarial debe garantizar su propia idempotencia. Un botón independiente puede seguir deshabilitado al finalizar.

Para contraseñas indicar `current-password` o `new-password` según corresponda. El componente no impone políticas, no transforma ni persiste el valor y permite pegar. Evitar enviar credenciales desde Server Components.

**Asociaciones.** FormField clona exclusivamente su control directo (Input o PasswordInput) para transmitir las propiedades sin recorrer descendientes. No interponer fragmentos ni contenedores. Prevalece `htmlFor`, seguido del `id` del control y finalmente de `useId()`. Si el consumidor especifica identificadores, debe garantizar que sean únicos. La etiqueta y el campo comparten el identificador. El indicador visual y el atributo nativo usan el mismo valor de obligatoriedad, con prioridad de `required` del grupo. Los identificadores de ayuda y error se generan por instancia y se añaden a las referencias previas de `aria-describedby`. El error establece `aria-invalid` y añade el texto «Error». En ausencia de error se conserva el atributo original.

```tsx
<FormField label="Nombre" htmlFor="name" required description="Nombre completo" error={error}>
  <Input name="name" autoComplete="name" />
</FormField>
<FormField label="Contraseña" required>
  <PasswordInput name="password" autoComplete="current-password" />
</FormField>
<Button type="submit" loading={saving} loadingText="Guardando">Guardar</Button>
<Alert variant="info" title="Aviso">Revisa los datos.</Alert>
<Alert variant="success" role="status">Cambios guardados.</Alert>
<Alert variant="error" role="alert">No se pudo guardar.</Alert>
```

En mensajes estáticos omitir `role`. Para actualizaciones dinámicas indicar `status` si pueden esperar y reservar `alert` para errores urgentes. La variante por sí sola no solicita anuncios.

### Fondos de mensajes y contraste

Los cuatro fondos complementan las 16 variables originales mediante `@theme inline`. Se midió por luminancia relativa el mismo color para texto e icono sobre cada fondo sólido.

| Variante | Fondo | Color de contenido | Contraste |
| --- | --- | --- | ---: |
| Éxito | `--success-soft` reutiliza `--accent` (#F0FDF4) | `--success` | 4,79:1 |
| Error | `--danger-soft` (#FEF2F2) | `--danger` | 5,91:1 |
| Advertencia | `--warning-soft` (#FFFBEB) | `--warning` | 4,84:1 |
| Información | `--info-soft` (#EFF6FF) | `--info` | 6,16:1 |

El texto blanco de los botones primario y destructivo alcanza 5,02:1 y 6,47:1 respectivamente. El borde habitual del campo sobre blanco alcanza 4,76:1.

**Alcance de la comprobación.** En Edge, una demostración local en memoria a 1220 y 390 px de ancho permitió revisar la composición sin desbordamiento, el foco con Tab y Mayús+Tab, los vínculos del DOM, el bloqueo durante el procesamiento y la alternancia con Intro y Espacio en ambos modos de contraseña. Se conservó el valor ficticio con espacios y Unicode, el elemento y el foco del botón, sin envíos. Se emularon colores forzados y reducción de movimiento. Quedan por validar lectores de pantalla, gestores de credenciales y recorridos en interfaces funcionales. No se acredita conformidad integral con WCAG.

## 10. Accesibilidad y diseño responsive

Tomar como referencia los criterios aplicables de **WCAG 2.2 nivel AA** y el requisito RNF-006 de [requerimientos](REQUERIMIENTOS.md). La conformidad efectiva deberá verificarse durante la implementación.

- **Teclado y foco.** Recorrer acciones en orden lógico, con foco visible y sin trampas de teclado. Comprobar menús, diálogos y formularios sin ratón.
- **Lectura y comunicación.** Asociar etiquetas y ayudas, anunciar errores y cambios de estado, y comprobar que cada función sea comprensible sin distinguir colores.
- **Contraste.** Verificar texto, iconos significativos, controles, selección y foco en sus estados reales. Revisar las combinaciones al cambiar fondo, opacidad o interacción.
- **Escritorio.** Priorizar comparación de datos, navegación estable y acceso rápido a acciones frecuentes.
- **Tabletas.** Plegar la navegación si reduce demasiado el área útil. Reorganizar formularios y mantener controles táctiles separados.
- **Celulares y ampliación.** Priorizar una columna, permitir el ajuste del texto y evitar desplazamiento horizontal de la página. Si una tabla exige dos dimensiones, limitar el desplazamiento a su propio contenedor y conservar el contexto de cada columna.

En 2.6.8 se consolidaron las evidencias de formularios, cookies, redirecciones, cambio obligatorio, cierre, navegación y estados de acceso. Se conserva el diseño aprobado de «Inicio».

## 11. Separación de identidad y componentes reutilizables

| Identidad de Green Time | Infraestructura visual reutilizable |
| --- | --- |
| Logotipo, nombre, paleta, textos institucionales y recursos gráficos | Layouts, navegación, formularios, tablas, botones, diálogos, estados y demás controles transversales |

Mantener la identidad en recursos, constantes de marca y variables CSS. Un botón debe expresar una función como «principal» o «destructiva» sin incluir colores corporativos literales. Los componentes de composición podrán recibir el nombre y el logotipo sin acoplar los controles básicos a Green Time.

Conservar la identidad visual de Green Time tras la publicación independiente de Gestor Base v1.0.0. No desarrollar un motor de temas, personalización dinámica ni infraestructura multiempresa.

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

## Fase 03

- UX-01 · Incorporar Catálogos y Productos dentro de la sección Gestión operativa del menú lateral.
- UX-02 · Reutilizar los componentes visuales, patrones de navegación y mecanismos de administración existentes.
- UX-03 · Definir cuatro permisos comunes para la administración de catálogos.
- UX-04 · Definir nueve permisos específicos para la administración de productos.
- UX-05 · Incorporar los nuevos permisos al rol SYSTEM_ADMIN mediante la sincronización existente.
- UX-06 · Mantener los roles operativos configurables, sin establecer roles de negocio obligatorios desde el código.
- UX-07 · Conservar los patrones de búsqueda automática, filtros inmediatos y paginación de 20 registros.
- UX-08 · Administrar categorías jerárquicas mediante formularios y listados sencillos.
- UX-09 · Utilizar un listado compacto de productos con indicadores visuales de sus capacidades.
- UX-10 · Permitir la búsqueda por códigos vigentes, códigos históricos y nombres de productos.
- UX-11 · Separar la creación básica de productos de la administración de su información complementaria.
- UX-12 · Organizar la ficha del producto en pestañas General, Especificaciones, Comercial, Archivos y Composición.
- UX-13 · Permitir la edición y persistencia independiente de las secciones de la ficha.
- UX-14 · Proporcionar unidades de medida y monedas iniciales mediante un mecanismo explícito de inicialización, sin datos ficticios de negocio.
- UX-15 · Incorporar textos de ayuda breves en los campos relevantes para orientar el diligenciamiento.
- UX-16 · Diferir la importación masiva e incorporar una exportación sencilla de productos a CSV.
- UX-17 · Extender la auditoría existente y aplicar verificaciones selectivas proporcionales al riesgo, con autonomía técnica para Codex.
- UX-18 · Preparar una primera entrega operativa independiente de DEV y TEST, una vez completada la fase 03 y satisfechas las condiciones de despliegue.

### Recorrido operativo

En 3.4 los listados de catálogos reducen el espacio vertical y conservan el total cuando se oculta la paginación de una sola página. Productos muestra las capacidades activas mediante etiquetas y lleva las acciones de edición, código y estado a la ficha General según permisos. Desde 3.5 el listado presenta una miniatura privada de la imagen principal o un icono neutro.

En Catálogos, mostrar seis accesos para unidades de medida, categorías de productos, bodegas con sus ubicaciones, categorías de proveedores, monedas y categorías de gastos. Mostrar el superior en los listados jerárquicos y excluir la propia categoría y sus descendientes del selector.

En Productos, mostrar miniatura cuando exista, código actual, nombre, categoría, unidad base, capacidades con etiquetas accesibles, estado y acciones autorizadas. Filtrar por categoría, estado y capacidades. Identificar la coincidencia histórica sin sustituir el código actual. Reutilizar la pausa de 350 ms de Usuarios y volver a la primera página al cambiar criterios.

El alta solo pide modalidad automática o código manual, nombre, categoría, unidad base, descripción opcional y capacidades. Tras guardar, abrir la ficha. Cada pestaña conserva sus cambios locales y muestra sus propios errores y confirmación. Guardar una sección no sobrescribe las demás. En General, separar el cambio de código y el de estado. En General, guardar el mínimo por separado. En Comercial, gestionar exclusivamente el precio por unidad base, moneda e impuestos. En Especificaciones, editar el orden numérico de cada característica. En Archivos, mostrar el avance por archivo, permitir abrir la imagen y descargar los originales. En Composición, distinguir guardar borrador de publicar versión. Aplicar la [matriz de permisos](ARQUITECTURA.md#fase-03).

## Inventarios

Productos es la referencia gráfica de los listados operativos. Inventarios reutiliza su jerarquía de título y acciones, buscador con icono, etiquetas sobre controles, tarjetas blancas, encabezados gris claro, identidad de producto y enlaces verdes. Las cantidades se alinean a la derecha y se presentan con formato colombiano. Los contenedores de tablas desplazan horizontalmente solo su propio contenido.

Las consultas comparten una navegación interna, encabezados breves, filtros agrupados y tablas con desplazamiento horizontal local. Los filtros de selección se aplican de inmediato y la búsqueda escrita espera una pausa breve. Código, serie, fecha y cantidad permanecen en bloques legibles. El mínimo se muestra como advertencia independiente del estado físico. Existencias y la ficha de producto reutilizan la distribución por ubicación.

Al imprimir, el contenido vuelve al flujo del documento, se ocultan navegación y controles y se repite el encabezado de tabla. El encabezado privado y el menú lateral permanecen en el área visible en pantalla. El contenido principal y el menú tienen áreas de desplazamiento independientes. En pantalla estrecha la navegación se abre en un diálogo. En una verificación visual hay que usar el motor que compila Tailwind en `npm run dev`. Un HTML sin esas utilidades no permite validar la distribución real.

Aplicar los prototipos de [A a F](../DISENO_FUNCIONAL_INVENTARIOS.md) como referencia de interacción. Reutilizar navegación privada, selectores, tablas, alertas y diálogos adaptables, con teclado en escritorio y detalle legible en móvil.

- **Navegación**. Un módulo con Existencias como entrada, Inventario inicial, Ajustes, Transferencias, Kardex, Números de serie y Valoración. Aplicar la [matriz de acceso](REGLAS_NEGOCIO.md#permisos-efectivos) también a enlaces, acciones y campos. Sexta pestaña Inventario de solo consulta en fichas autorizadas con control activo, con desglose y enlaces a Kardex y series.
- **Existencias**. Mostrar imagen principal disponible, código, nombre, categoría, unidad, internas, externas, total y mínimo. Desplegar ubicación o consultar por bodega completa o ubicación. Evitar sumas de referencias distintas. Distinguir pendiente de conteo, cero y positivo por combinación. Añadir Bajo mínimo solo si el total interno es inferior al mínimo configurado. No implica reserva ni bloquea operaciones.
- **Consultas**. Buscar automáticamente con breve espera por código vigente, histórico o nombre y por serie actual o histórica en unidades, incluidas las retiradas. Filtros inmediatos y limpiables, orden estable y páginas de 20 desde el servidor. CSV de ambas vistas de existencias, Kardex, series y valoración con todas las coincidencias, filtros, permisos y protección contra fórmulas.
- **Kardex**. Filtrar producto, intervalo, bodega, ubicación y tipo. Mostrar confirmación, documento, tipo, ubicación, entrada, salida, saldo local resultante, responsable y motivo. Relacionar ambos movimientos de traslado en el consolidado y mostrar solo el local al filtrar. Permitir seguir la historia individual.
- **Valoración**. Mostrar únicamente con autorización los costos unitarios e individuales, importes conocidos, estimados y documentados y pendientes. Rotular la cobertura incompleta sin inferir valor por porcentaje de referencias. Aplicar bodega y ubicación también a importes e indicadores económicos según INV-89, aun cuando el ejemplo E.4 ilustra indicadores globales.
- **Captura**. Listados por grupo con código, estado, fechas, responsables, ubicaciones, detalle y continuación autorizada. Formulario común por ubicación, destino distinto para traslado, selección automática si solo hay una ubicación activa, búsqueda rápida y líneas mixtas editables por teclado. Mostrar unidad base y fecha de conteo cuando corresponda. Derivar cantidad de series, seleccionar unidades para salidas y traslados y permitir costo común con excepciones individuales en borrador autorizado.
- **Confirmación**. Separar guardar, descartar y confirmar. Solo confirmar requiere resumen previo de ubicaciones, referencias y cantidades. Deshabilitar reenvío durante la operación. Ofrecer ajuste por cantidad o diferencia física con motivo, exigir nueva revisión si cambió el saldo. Explicar cómo resolver saldo insuficiente, inicial duplicada, serie ocupada o desactivación bloqueada sin revelar costos.

### Plan de ayuda de 4.7

INV-99 a INV-103. Los 26 temas orientativos pueden agruparse. Esta tabla organiza contenidos pendientes de redacción.

| Grupo | Cobertura de los bloques |
| --- | --- |
| Fundamentos de inventarios | A, B y D. Propiedad, custodia, General, material en terceros, consignación, referencia y unidad física. |
| Inventario inicial | A, D y E. Jornadas, fechas, fracciones, cero frente a pendiente, identificación y etiquetado manual, costo opcional y costo cero justificado. |
| Operaciones de inventario | B, C y D. Borrador, efecto permanente, ajustes frente a compras o ventas, diferencias, insuficiencia, traslado, compensación, retiro y reincorporación. |
| Consultas y valoración | B a F. Mínimos, historial y CSV, costo frente a precio, promedio con ejemplo numérico, costo individual, estimaciones, ajustes, conservación del valor en traslados y conciliación. |
| Administración de inventarios | C a F. Roles, separación económica, restricciones de configuración y correcciones auditadas de serie y costo. |

Reutilizar la ayuda contextual sin perder el formulario. Priorizar bodega virtual, cero, costo inicial, número de serie, confirmación, mínimo y ajuste.
