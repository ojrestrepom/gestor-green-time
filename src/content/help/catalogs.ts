export const catalogs = {
  "catalogs": {
    "id": "GT-007",
    "group": "Catálogos",
    "title": "Organizar los catálogos",
    "summary": "Los catálogos permiten que varias fichas compartan el mismo criterio de clasificación o medida.",
    "keywords": "activar inactivar nombre código registros maestros",
    "sources": [
      "CAT-02",
      "CAT-03",
      "CAT-04",
      "CAT-18"
    ],
    "related": [
      "units-of-measure",
      "product-categories",
      "warehouses",
      "supplier-categories",
      "currencies",
      "expense-categories"
    ],
    "sections": {
      "Código": "Identifica el registro dentro del catálogo. En ubicaciones es único dentro de la bodega. Usa una clave breve que puedas reconocer al seleccionar el registro.",
      "Nombre": "Escribe una denominación descriptiva. Si corriges el nombre o el código, edita el registro existente para conservar su identidad y sus relaciones.",
      "Cómo registrar": "Abre un grupo en Catálogos. Busca primero por nombre o código y revisa el estado. Para dar de alta un valor, pulsa Nuevo registro o la opción específica de bodega o ubicación. Completa los campos del grupo y pulsa Guardar.",
      "Activar e inactivar": "Si un valor deja de usarse, inactívalo para conservar los datos anteriores. Antes de reactivarlo comprueba que conserva el mismo significado. Evita reutilizar un registro para representar otra cosa."
    }
  },
  "units-of-measure": {
    "id": "GT-008",
    "group": "Catálogos",
    "title": "Unidades de medida",
    "summary": "Una unidad determina cómo interpretar las cantidades. Define su símbolo, qué mide y si permite dividirla.",
    "keywords": "kg kilogramo cantidad fracciones magnitud decimales",
    "sources": [
      "CAT-06",
      "CAT-07",
      "CAT-08",
      "BOM-15"
    ],
    "related": [
      "references",
      "composition",
      "catalogs"
    ],
    "sections": {
      "Magnitud": "Es la propiedad medida. Elige Masa para kg, Longitud para metros, Volumen para litros y Cantidad para piezas. El símbolo identifica la unidad concreta.",
      "Admite cantidades fraccionarias": "Marca esta opción si tiene sentido registrar una parte, como 0,25 kg. Déjala sin marcar si solo se admiten unidades enteras, como tornillos.",
      "Antes de guardar": "En Nuevo registro completa código, nombre y símbolo. Comprueba cómo medirás tanto el mínimo como los componentes. No hay conversión automática entre unidades.",
      "¿Por qué no puedo cambiar la unidad?": "Un cambio puede invalidar cantidades existentes. Revisa mínimos y composiciones vigentes antes de alterar la magnitud o retirar fracciones."
    }
  },
  "product-categories": {
    "id": "GT-009",
    "group": "Catálogos",
    "title": "Categorías de productos",
    "summary": "Ordena las referencias en una jerarquía útil para buscarlas. Cada referencia pertenece a una categoría.",
    "keywords": "familia árbol clasificación padre",
    "sources": [
      "CAT-09",
      "CAT-10",
      "CAP-02"
    ],
    "related": [
      "references",
      "capabilities",
      "expense-categories",
      "catalogs"
    ],
    "sections": {
      "Categoría superior": "Elige el grupo que contiene a la nueva categoría. Para iniciar una rama selecciona Sin categoría superior. Una categoría no puede depender de sí misma ni de sus descendientes.",
      "Ejemplo": "Registra primero Equipos y luego Extractores con Equipos como superior. En el producto selecciona Extractores. Las capacidades se definen en la ficha, independientemente de la categoría."
    }
  },
  "warehouses": {
    "id": "GT-010",
    "group": "Catálogos",
    "title": "Bodegas y ubicaciones",
    "summary": "Una bodega reúne ubicaciones. Usa la ubicación para detallar dónde se identifica un material dentro de la bodega.",
    "keywords": "almacén virtual física estante general",
    "sources": [
      "CAT-11",
      "CAT-12",
      "CAT-13"
    ],
    "related": [
      "catalogs",
      "locations"
    ],
    "sections": {
      "Tipo de bodega": "Física representa un espacio real como el almacén central. Virtual permite una agrupación lógica, por ejemplo material en tránsito, sin inventar un espacio físico.",
      "Nueva bodega": "Introduce código y nombre, selecciona el tipo y guarda. Cada alta crea la ubicación General. Pulsa Ubicaciones en la fila de la bodega para revisar su detalle.",
      "Recomendación": "Añade divisiones solo si necesitas distinguirlas. Crear la bodega no registra saldos."
    }
  },
  "locations": {
    "id": "GT-011",
    "group": "Catálogos",
    "title": "Ubicaciones dentro de una bodega",
    "summary": "Una ubicación distingue zonas de la misma bodega y evita crear una bodega por estante.",
    "keywords": "posición almacén pasillo general",
    "sources": [
      "CAT-11",
      "CAT-13"
    ],
    "related": [
      "warehouses",
      "catalogs"
    ],
    "sections": {
      "Ubicación": "Comprueba el nombre de la bodega antes de pulsar Nueva ubicación. Usa un código único dentro de ella y un nombre que permita encontrar el lugar.",
      "Ejemplo": "En Almacén central, A01 puede identificar Pasillo A, estante 01. Conserva General si basta una sola ubicación."
    }
  },
  "supplier-categories": {
    "id": "GT-012",
    "group": "Catálogos",
    "title": "Categorías de proveedores",
    "summary": "Agrupan proveedores por criterios comunes. El catálogo es plano, sin categorías superiores.",
    "keywords": "suministros servicios proveedor",
    "sources": [
      "CAT-14"
    ],
    "related": [
      "catalogs",
      "product-categories"
    ],
    "sections": {
      "Recomendación": "En Nuevo registro define un código y nombre por especialidad, por ejemplo Mecanizado o Suministros eléctricos. Evita combinar varias especialidades en un solo nombre.",
      "Alcance": "Aquí preparas las categorías. El registro de proveedores y su asignación a varias categorías todavía no están disponibles."
    }
  },
  "currencies": {
    "id": "GT-013",
    "group": "Catálogos",
    "title": "Monedas y moneda base",
    "summary": "La moneda base es la referencia común de la instalación. Verifica la moneda de cada precio por separado.",
    "keywords": "divisas COP ISO 4217 decimales monetarios",
    "sources": [
      "CAT-15",
      "CAT-16",
      "INF-10"
    ],
    "related": [
      "commercial",
      "catalogs"
    ],
    "sections": {
      "Código y símbolo": "Usa las tres letras de la moneda según ISO 4217, por ejemplo COP para peso colombiano. Varias monedas pueden compartir el símbolo $.",
      "Decimales monetarios": "Indican la precisión admitida en los precios. Con dos decimales puedes expresar 10,25. Revisa los precios existentes antes de reducir la precisión.",
      "Moneda base": "Si tienes autorización, elige una moneda activa, pulsa Usar como base y confirma Cambiar moneda base. Revisa la elección con el responsable. Este cambio no convierte los precios registrados. Para inactivar la moneda base, elige antes otra como base."
    }
  },
  "expense-categories": {
    "id": "GT-014",
    "group": "Catálogos",
    "title": "Categorías de gastos",
    "summary": "Organiza conceptos de gasto de lo general a lo particular para mantener criterios uniformes.",
    "keywords": "egresos jerarquía padre árbol",
    "sources": [
      "CAT-17"
    ],
    "related": [
      "catalogs",
      "product-categories"
    ],
    "sections": {
      "Categoría superior": "Usa Sin categoría superior para un grupo principal. Para una subdivisión elige el grupo que la contiene. Evita dependencias que vuelvan a la misma categoría.",
      "Ejemplo": "Crea Mantenimiento y luego Repuestos con Mantenimiento como superior. Esto prepara la clasificación. El registro de gastos aún no está disponible."
    }
  }
} as const;
