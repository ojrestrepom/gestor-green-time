import { z } from "zod";

const id = z.uuid().toLowerCase();
const version = z.int().positive();
const note = z.string().trim().min(1).refine(v => !v.includes("\0"));
export const serialNumber = note.refine(v => /^[\p{L}\p{N}_.-]+$/u.test(v));
export const amount = z.string().regex(/^\d{1,18}(?:\.\d{1,6})?$/);
const balance = z.string().regex(/^\d{1,30}(?:\.\d{1,6})?$/);
const selection = z.union([z.strictObject({ unitId: id }), z.strictObject({ serialNumber })]);
const line = z.strictObject({
  productId: id, unitId: id, notes: note.nullish(), quantity: amount.optional(),
  count: z.strictObject({ counted: balance, reviewedBalance: balance, reviewedVersion: z.int().nonnegative() }).optional(),
  units: z.array(selection).default([]),
}).refine(l => !!l.count !== (l.quantity !== undefined));
export const draft = z.strictObject({
  type: z.enum(["INITIAL","ADJUSTMENT_IN","ADJUSTMENT_OUT","TRANSFER"]),
  locationId: id, destinationId: id.nullish(), correctsId: id.nullish(),
  countedOn: z.iso.date().nullish(), reason: note.nullish(), notes: note.nullish(),
  lines: z.array(line).min(1),
}).refine(d => new Set(d.lines.map(l => l.productId)).size === d.lines.length,
  "Consolida cada producto en una línea.")
  .refine(d => (d.type === "TRANSFER") === !!d.destinationId && d.destinationId !== d.locationId)
  .refine(d => d.type !== "INITIAL" || (!!d.countedOn && !d.correctsId))
  .refine(d => d.type.startsWith("ADJUSTMENT") ? !!d.reason : d.lines.every(l => !l.count) && (!d.correctsId || !!d.reason));

export const inventoryCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("read"), id }),
  z.strictObject({ action: z.literal("balance"), productId: id, locationId: id }),
  z.strictObject({ action: z.literal("create"), draft }),
  z.strictObject({ action: z.literal("update"), id, version, draft }),
  z.strictObject({ action: z.literal("discard"), id, version }),
  z.strictObject({ action: z.literal("confirm"), id, version }),
  z.strictObject({ action: z.literal("correct"), productId: id, unitId: id, version, serialNumber, reason: note }),
]);

const known = z.enum(["DOCUMENTED","ESTIMATED"]);
const price = z.strictObject({
  quality: known, unitCost: amount, reason: note.optional(), source: note.optional(),
}).refine(p => !!p.reason || !/^0+(\.0+)?$/.test(p.unitCost), "Justifica el costo cero.");
export const initialCost = z.union([price,
  z.strictObject({ quality:z.literal("PENDING"), source:note.optional() }),
]);
export const inputCost = z.union([initialCost,
  z.strictObject({ reuse:z.literal(true), reason:note }),
]);
export const valueCommand = z.strictObject({ action:z.literal("value"), id, version, quantity:balance,
  type:z.enum(["COMPLETE","CORRECT","RECONCILE"]), entryCostId:id.optional(), quality:known,
  unitCost:amount.optional(), amount:z.string().regex(/^\d{1,48}(?:\.\d{1,12})?$/).optional(), reason:note,
}).refine(c => (c.amount === undefined) !== (c.unitCost === undefined) && (!c.entryCostId || c.type === "COMPLETE"));
export const economicCommand = z.discriminatedUnion("action", [
  z.strictObject({ action:z.literal("costs"), id }),
  z.strictObject({ action:z.literal("capture"), id, version, lineId:id,
    common:inputCost.optional(), exceptions:z.array(z.strictObject({ lineUnitId:id, cost:inputCost })).default([]),
  }).refine(c => (!!c.common || c.exceptions.length > 0) &&
    new Set(c.exceptions.map(x=>x.lineUnitId)).size === c.exceptions.length),
  z.strictObject({ action:z.literal("valuation"), productId:id, locationId:id.optional(), warehouseId:id.optional() }),
  z.strictObject({ action:z.literal("history"), productId:id, unitId:id.optional() }),
  valueCommand,
]);
export type EconomicCommand = z.infer<typeof economicCommand>;
export type InventoryCommand = z.infer<typeof inventoryCommand>;
export type Draft = z.infer<typeof draft>;
export type Selection = z.infer<typeof selection>;
