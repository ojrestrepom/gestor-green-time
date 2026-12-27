export const compositions = {
  "composition": {
    "id": "GT-021",
    "group": "Composiciones",
    "title": "Composición · Crear y editar un borrador",
    "summary": "La composición teórica indica qué componentes directos se necesitan para obtener una cantidad de un único producto. No genera movimientos ni representa una fabricación ejecutada.",
    "keywords": "lista de materiales fórmula BOM producto resultante borrador salida",
    "sources": [
      "BOM-01",
      "BOM-04",
      "BOM-05",
      "BOM-06",
      "BOM-12",
      "BOM-15"
    ],
    "related": [
      "components",
      "publishing",
      "extraction",
      "references"
    ],
    "sections": {
      "Producto resultante": "Es la referencia cuya ficha tienes abierta. Comprueba el nombre antes de pulsar Nuevo borrador. No hace falta que todo producto fabricable tenga una composición.",
      "Cantidad de salida": "Indica cuántas unidades base del resultado obtienes con toda la lista. Debe ser positiva y respetar las fracciones admitidas. Puede ser distinta de uno.",
      "Descripción opcional": "Resume el propósito o el cambio de esta versión, por ejemplo Ajuste de cantidades para cuatro soportes. Usa las notas de componente para aclaraciones de una sola línea.",
      "Crear y editar": "Pulsa Crear borrador y luego Agregar componente para cada entrada directa. Para corregir la salida usa Editar cabecera y Guardar cabecera. Revisa todas las cantidades si cambia la salida.",
      "Ejemplo": "Si 1,6 kg de lámina producen cuatro placas, escribe 4 como salida y 1,6 como cantidad de lámina. Dividir la lámina entre cuatro mientras mantienes salida 4 subestimaría el consumo.",
      "¿Ya hay borrador?": "Usa Ver borrador o el selector Versión. Solo puede haber uno por producto. Guardarlo deja intacta la versión vigente."
    }
  },
  "components": {
    "id": "GT-022",
    "group": "Composiciones",
    "title": "Componentes directos, niveles y ciclos",
    "summary": "Incluye solo las referencias que entran directamente en el resultado. Un componente puede tener a su vez su propia composición.",
    "keywords": "buscar componente cantidad notas orden ciclo circular multinivel",
    "sources": [
      "BOM-02",
      "BOM-03",
      "BOM-15",
      "BOM-16"
    ],
    "related": [
      "composition",
      "publishing",
      "extraction"
    ],
    "sections": {
      "Buscar componente": "En Agregar componente busca una referencia activa por nombre o código y selecciónala. Si falta, verifica su estado y que ya se haya registrado. El propio resultado no puede ser componente.",
      "Cantidad": "Introduce el total de ese componente para toda la salida en la unidad base indicada. Debe ser positivo y entero si la unidad no admite fracciones. Reúne en una sola línea las cantidades de la misma referencia.",
      "Orden": "Los números menores aparecen primero. Es un orden de presentación, no una secuencia de fabricación.",
      "Notas opcionales": "Aclara el uso específico de la línea, por ejemplo Tornillos para ambos lados. Pulsa Guardar componente. Para corregir usa Editar o Retirar en el borrador.",
      "Evitar duplicaciones": "Si un equipo incorpora un soporte armado, incluye el soporte. Registra los tornillos del soporte en su propia composición. Solo agrega tornillos al equipo si se necesitan otros adicionales directamente.",
      "¿Qué es un ciclo?": "Si A necesita B y B necesita C, C no puede necesitar A. Al publicar se revisan también los niveles indirectos. Sigue las dependencias hasta encontrar la que regresa al resultado y corrige la lista."
    }
  },
  "publishing": {
    "id": "GT-023",
    "group": "Composiciones",
    "title": "Versiones, publicación e historial",
    "summary": "Revisa una composición antes de hacerla vigente. Las versiones publicadas quedan fijas y conservan las cantidades y unidades con que se aprobaron.",
    "keywords": "publicar versión vigente archivada copiar historial autorización",
    "sources": [
      "BOM-07",
      "BOM-09",
      "BOM-10",
      "BOM-11",
      "BOM-17"
    ],
    "related": [
      "composition",
      "components",
      "roles",
      "references"
    ],
    "sections": {
      "Versión": "Borrador permite cambios. Vigente es la última versión publicada. Archivada fue sustituida y sigue disponible para consulta. Selecciona Versión para revisar el historial.",
      "Crear otra versión": "Si no hay borrador, selecciona una versión anterior y pulsa Copiar versión para partir de sus componentes o Nuevo borrador para empezar vacío. La numeración es consecutiva. Si un cambio de unidad impide copiar la versión, empieza un borrador vacío y vuelve a determinar las cantidades.",
      "Publicar versión": "Selecciona el borrador. Verifica la salida y al menos un componente, cantidades válidas, referencias activas, ausencia de duplicados y de ciclos. Pulsa Publicar versión y confirma solo tras revisar. La vigente anterior quedará archivada.",
      "Responsabilidades": "Consultar exige lectura de productos. Administrar borradores permite crear, copiar y editar. Publicar requiere una autorización distinta. Si falta una acción comprueba primero el estado de la versión y después tus permisos.",
      "¿Otra versión u otro producto?": "Si corriges la lista para el mismo resultado, crea otra versión. Si el resultado es una variante que se debe identificar y entregar por separado, crea otra referencia."
    }
  }
} as const;
