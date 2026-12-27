export const groups = {
  "units-of-measure": "Unidades de medida",
  "product-categories": "Categorías de productos",
  warehouses: "Bodegas y ubicaciones",
  "supplier-categories": "Categorías de proveedores",
  currencies: "Monedas",
  "expense-categories": "Categorías de gastos",
} as const;

export type Group = keyof typeof groups;
export type Catalog = Group | "locations";
export const magnitudes = {
  COUNT: "Cantidad", MASS: "Masa", LENGTH: "Longitud", AREA: "Área",
  VOLUME: "Volumen", TIME: "Tiempo", OTHER: "Otra",
};

export function hierarchical(key: Catalog) {
  return key === "product-categories" || key === "expense-categories";
}

export type Category = { id: string; name: string; parentId: string | null };

export function ancestors(id: string | null, nodes: Map<string, Category>) {
  const path: Category[] = [];
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    const node = nodes.get(id);
    if (!node) break;
    path.push(node);
    id = node.parentId;
  }
  return path.reverse();
}
