export const gettingStarted = {
  "start": {
    "id": "GT-001",
    "group": "Primeros pasos",
    "title": "Cómo orientarse en Gestor Green Time",
    "summary": "Organiza las referencias de la empresa, describe de qué se componen y distribuye responsabilidades.",
    "keywords": "inicio alcance ayuda navegación",
    "sources": [
      "AYU-01",
      "RF-PRD-012",
      "BOM-01"
    ],
    "related": [
      "initial-load",
      "inventory-basics",
      "extraction",
      "roles",
      "sessions"
    ],
    "sections": {
      "Qué puedes hacer": "Administración determina quién puede actuar. Catálogos reúne valores compartidos como unidades y categorías. Productos identifica lo que se compra, transforma o vende y conserva sus fichas y composiciones.",
      "Registro y operación": "Crear una referencia deja disponible su descripción. Marcar Compra no genera un pedido. Publicar una composición tampoco fabrica unidades ni cambia existencias. Inventarios permite registrar conteos iniciales, ajustes y transferencias. Las operaciones de compra, fabricación y venta todavía no están disponibles.",
      "Cómo consultar ayuda": "Abre la navegación con el menú en pantallas pequeñas. Usa Centro de ayuda para buscar una palabra o explorar temas. Mientras diligencias datos, pulsa Ayuda o el icono de información. Cierra el panel con Cerrar o Escape para seguir en el formulario.",
      "¿Falta una opción?": "La navegación y las acciones dependen de tus permisos. Consulta al responsable si falta una tarea de tu cargo. Antes de crear algo que no encuentras, revisa filtros, registros inactivos y códigos anteriores."
    }
  },
  "initial-load": {
    "id": "GT-002",
    "group": "Primeros pasos",
    "title": "Carga inicial de información",
    "summary": "Secuencia recomendada para pasar de una lista de materiales a fichas y composiciones revisadas. Puedes completar las fichas por etapas.",
    "keywords": "primeros pasos empezar registrar orden dependencias",
    "sources": [
      "AYU-07",
      "PRD-12",
      "PRD-18",
      "BOM-17"
    ],
    "related": [
      "catalogs",
      "references",
      "capabilities",
      "specifications",
      "commercial",
      "files",
      "composition",
      "publishing",
      "extraction"
    ],
    "sections": {
      "1 · Preparar los catálogos": "Revisa las unidades y su fraccionamiento antes de crear otras equivalentes. Prepara las monedas si vas a registrar precios. Las bodegas pueden esperar para dar de alta productos.",
      "2 · Organizar categorías": "Crea primero los grupos generales y después sus subdivisiones. Elige criterios que permitan localizar los productos sin repetir la misma referencia en varias ramas.",
      "3 · Identificar referencias": "Busca por nombre y código, incluso entre inactivos. Separa variantes que debas distinguir al pedirlas o entregarlas. En Nuevo producto elige código automático o manual, escribe el nombre y selecciona la categoría.",
      "4 · Escoger unidad base": "Es obligatoria, al igual que la categoría. Decide si medirás por masa, longitud o piezas. Comprueba que permita todas las cantidades necesarias.",
      "5 · Revisar capacidades": "Marca los usos previstos y pulsa Crear producto. Puedes volver a General y ajustarlos cuando se aclaren. Revisa Inventario, que empieza marcado.",
      "6 · Completar información": "Añade características en Especificaciones, el mínimo en General y el precio en Comercial cuando los conozcas. Guarda cada cambio en su propia sección.",
      "7 · Asociar archivos": "Carga imágenes y documentos útiles para identificar la referencia. Elige una imagen principal. Estos adjuntos son opcionales.",
      "8 · Construir composiciones": "Registra antes las referencias que vas a seleccionar. Conviene comenzar por las piezas, seguir por los subconjuntos y terminar por el equipo. Cada ficha recoge solo sus componentes directos.",
      "9 · Revisar y publicar": "Contrasta la salida con las cantidades de toda la lista. Comprueba las unidades y el estado de cada referencia. El responsable autorizado puede publicar cuando la revisión esté completa."
    }
  },
  "extraction": {
    "id": "GT-003",
    "group": "Primeros pasos",
    "title": "Ejemplo ficticio · Equipo de extracción de aceites esenciales",
    "summary": "Ejercicio ilustrativo para aprender a registrar información. Las cantidades son inventadas. No representan la estructura real de Green Time ni una especificación técnica o un procedimiento aprobado.",
    "keywords": "ejercicio destilador ejemplo multinivel extractor ficticio",
    "sources": [
      "AYU-16",
      "CAP-01",
      "BOM-05",
      "PRD-14"
    ],
    "related": [
      "initial-load",
      "units-of-measure",
      "references",
      "composition",
      "publishing"
    ],
    "sections": {
      "Clasificación posible": "Crea una raíz Equipos de extracción con ramas Materiales, Componentes comprados, Piezas, Subconjuntos y Terminados. Usa kg con magnitud Masa y fracciones permitidas. Usa unidad con magnitud Cantidad y sin fracciones para todo lo que se cuenta.",
      "Capacidades del ejemplo": "Marca Inventario en todas las referencias. Añade solo las capacidades indicadas a continuación. Son elecciones ilustrativas que puedes adaptar.",
      "Materiales y compras": "Lámina de acero es materia prima en kg con Compra. Tornillo M6 y Válvula A son componentes comprados en unidades con Compra.",
      "Piezas y subconjuntos": "Placa de soporte es una pieza fabricada en unidades con Fabricación. Soporte armado es un subconjunto en unidades con Fabricación. Distinguir ambos permite identificar qué se necesita en cada nivel.",
      "Producto terminado": "Extractor E10 se mide en unidades. Activa Fabricación, Venta y Serie además de Inventario si quieres distinguir cada equipo físico por su serie.",
      "Nivel 1 · Placa de soporte": "En su ficha crea un borrador con salida de 4 unidades y un componente directo, Lámina de acero, por 1,6 kg en total. Revisa y publica. La cantidad de lámina corresponde a las cuatro placas juntas.",
      "Nivel 2 · Soporte armado": "Para una salida de 1 unidad agrega 2 unidades de Placa de soporte y 4 de Tornillo M6. Publica tras revisar. La lámina ya está descrita en la placa.",
      "Nivel 3 · Extractor E10": "Para una salida de 1 equipo agrega 1 Soporte armado y 1 Válvula A. Si repitieras los tornillos del soporte en este nivel estarías contando componentes dos veces.",
      "¿Versión o referencia?": "Si detectas que la lista del mismo soporte debía indicar 6 tornillos, copia su versión, corrige el total y publica tras revisar. Si ofreces además un Extractor E20 de capacidad distinta que se pide por separado, regístralo como otra referencia."
    }
  }
} as const;
