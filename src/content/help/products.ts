export const products = {
  "products": {
    "id": "GT-015",
    "group": "Productos",
    "title": "Buscar, filtrar y exportar productos",
    "summary": "Comprueba si ya existe una referencia antes de crearla. Una coincidencia con un código anterior conduce a la misma ficha.",
    "keywords": "listado buscar CSV descargar filtros historial",
    "sources": [
      "RF-PRD-011",
      "PRD-10"
    ],
    "related": [
      "references",
      "capabilities",
      "initial-load"
    ],
    "sections": {
      "Localizar la ficha": "En Buscar escribe el nombre, el código actual o uno anterior. Verifica el código actual en los resultados y abre la ficha para consultar sus secciones.",
      "Combinar filtros": "Selecciona categoría y estado. Al marcar varias capacidades solo aparecen referencias que cumplen todas. Si faltan resultados retira los filtros y revisa los inactivos.",
      "Exportar CSV": "Comprueba los filtros y usa Exportar CSV para descargar el listado filtrado. Si no hay coincidencias, ajusta la búsqueda antes de exportar.",
      "Alta": "Si necesitas una referencia distinta, pulsa Nuevo producto. Prepara una categoría y una unidad activas antes de comenzar."
    }
  },
  "references": {
    "id": "GT-016",
    "group": "Productos",
    "title": "General · Crear e identificar una referencia",
    "summary": "Una referencia describe un producto reconocible a lo largo del tiempo. Puede ser material, componente, pieza, subconjunto o equipo terminado.",
    "keywords": "nuevo producto identidad historial código comercial automático manual variantes activar mínimo",
    "sources": [
      "PRD-01",
      "PRD-03",
      "PRD-10",
      "PRD-12",
      "PRD-14",
      "INF-07"
    ],
    "related": [
      "products",
      "product-categories",
      "units-of-measure",
      "capabilities",
      "specifications",
      "commercial",
      "files",
      "composition",
      "inventory-stock"
    ],
    "sections": {
      "¿Cuándo separarlas?": "Si necesitas distinguir dos variantes al comprarlas, fabricarlas o venderlas, crea referencias independientes. Una corrección de nombre o código conserva la misma ficha. Dos ejemplares físicos del mismo modelo pueden compartir referencia.",
      "Asignación del código": "Automático asigna un consecutivo PRD. Elige Manual si ya tienes una clave comercial propia. Usa hasta 50 caracteres con letras A-Z, números, punto, guion o guion bajo. Se guarda en mayúsculas.",
      "Identidad e historial": "Cambiar código conserva la identidad. Los códigos anteriores sirven para buscar y no pueden pasar a otra referencia.",
      "Categoría": "Selecciona una categoría activa que describa el producto. La clasificación no determina si se compra, fabrica o vende.",
      "Unidad base": "Elige la unidad activa en que contarás o medirás esta referencia. El mínimo, el precio por unidad y las composiciones dependen de ella. No hay conversión implícita.",
      "Cómo registrar": "En Nuevo producto completa el nombre, código según la modalidad, categoría y unidad. Revisa las capacidades y pulsa Crear producto. La descripción es opcional. Usa Editar información para corregir la ficha.",
      "Inventario mínimo": "Se compara con las existencias internas consolidadas en la unidad base. Vacío significa que aún no se definió. Cero fija explícitamente el mínimo en cero. Pulsa Guardar mínimo por separado. El aviso Bajo mínimo no bloquea operaciones.",
      "Estado y cambios": "Inactiva referencias que dejaste de utilizar para conservar el historial. La unidad base queda protegida si la referencia participa en una composición vigente o tiene historial de Inventarios. Para cambiarla también debes retirar el mínimo y el precio si existen. Revisa también los borradores antes de publicarlos."
    }
  },
  "capabilities": {
    "id": "GT-017",
    "group": "Productos",
    "title": "Capacidades operativas",
    "summary": "Describe qué usos admite la referencia. Puedes combinar capacidades o dejar una ficha preliminar sin ninguna.",
    "keywords": "compra fabricación venta inventario serie serialización",
    "sources": [
      "CAP-01",
      "CAP-05",
      "CAP-06",
      "CAP-09",
      "CAP-12"
    ],
    "related": [
      "references",
      "extraction",
      "composition",
      "inventory-stock"
    ],
    "sections": {
      "Compra": "Marca si puedes adquirir esta referencia de un proveedor, incluso si también puedes fabricarla.",
      "Fabricación": "Marca si puedes obtenerla por transformación propia o externa. Puedes completar su composición más adelante.",
      "Venta": "Marca si puedes ofrecerla por separado, por ejemplo un repuesto que también forma parte de un equipo.",
      "Inventario": "Indica si llevarás control de existencias. Está marcado inicialmente. La pestaña Inventario de la ficha muestra existencias y ubicaciones si tienes permiso de consulta.",
      "Serie": "Exige Inventario. Indica que cada unidad física deberá distinguirse individualmente. Registra el número al ingresar una nueva unidad mediante Inventario inicial o un ajuste de entrada.",
      "Ejemplo": "Una válvula comprada y revendida como repuesto puede tener Compra, Venta e Inventario. La categoría no activa ninguna de estas opciones."
    }
  },
  "specifications": {
    "id": "GT-018",
    "group": "Productos",
    "title": "Especificaciones técnicas",
    "summary": "Describe atributos de la referencia para distinguirla y comparar opciones sin extender su nombre.",
    "keywords": "característica valor unidad opcional orden ficha técnica",
    "sources": [
      "INF-01",
      "INF-03",
      "INF-04"
    ],
    "related": [
      "references",
      "files"
    ],
    "sections": {
      "Característica": "Pulsa Agregar característica y escribe qué vas a describir, por ejemplo Capacidad nominal. Usa el mismo término en fichas comparables.",
      "Valor": "Introduce el dato como texto, por ejemplo 10 o Acero inoxidable. Separa la unidad si corresponde.",
      "Unidad opcional": "Es texto libre, por ejemplo L. Déjala vacía para cualidades como color. No modifica la unidad base del producto.",
      "Orden": "Los números menores aparecen primero. Deja espacios entre posiciones, por ejemplo 10 y 20. Pulsa Guardar característica y repite para cada dato."
    }
  },
  "commercial": {
    "id": "GT-019",
    "group": "Productos",
    "title": "Comercial · Precio de venta de referencia",
    "summary": "Registra un importe orientativo por unidad base. Es opcional y no representa el costo del producto.",
    "keywords": "impuestos IVA moneda precio comercial",
    "sources": [
      "INF-09",
      "INF-10",
      "INF-11"
    ],
    "related": [
      "currencies",
      "references"
    ],
    "sections": {
      "Precio por unidad": "Escribe el importe de una sola unidad base sin separadores de miles. Si la unidad es kg, indica el precio por kg aunque normalmente vendas varios.",
      "Moneda": "Selecciona la moneda en que está expresado el importe y respeta sus decimales. Revisa el código, pues el símbolo puede coincidir con otra moneda.",
      "Impuestos": "Indica si el importe ya los incluye. Evita que quien consulte el precio los cuente dos veces.",
      "Guardar o retirar": "Revisa los tres datos juntos y pulsa Guardar precio. Si deja de existir una referencia comercial válida usa Retirar precio."
    }
  },
  "files": {
    "id": "GT-020",
    "group": "Productos",
    "title": "Archivos · Imágenes y documentos",
    "summary": "Adjunta material visual o técnico que corresponda a la variante seleccionada.",
    "keywords": "foto PDF JPEG PNG WebP miniatura descargar",
    "sources": [
      "INF-13",
      "INF-14",
      "INF-15",
      "INF-17"
    ],
    "related": [
      "references",
      "specifications"
    ],
    "sections": {
      "Archivos asociados": "Selecciona imágenes JPEG, PNG o WebP de hasta 10 MB cada una y documentos PDF de hasta 25 MB cada uno. Pulsa Cargar archivos y revisa el resultado individual antes de reintentar.",
      "Imagen principal": "Elige una vista reconocible del producto y pulsa Usar como principal. Su miniatura identifica la referencia en el listado.",
      "Revisión": "Abre la imagen o descarga el original para confirmar la versión del documento. Antes de usar Retirar comprueba que estás en la ficha correcta y que el archivo ya no se necesita."
    }
  }
} as const;
