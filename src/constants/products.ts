export const capabilities = {
  isPurchasable: "Compra",
  isManufacturable: "Fabricación",
  isSellable: "Venta",
  tracksInventory: "Inventario",
  requiresSerialNumber: "Serie",
} as const;
export type Capability = keyof typeof capabilities;
export const capabilityKeys = Object.keys(capabilities) as Capability[];
export const initialCapabilities = {
  isPurchasable: false, isManufacturable: false, isSellable: false,
  tracksInventory: true, requiresSerialNumber: false,
};
