import { z } from "zod";

const id = z.uuid().toLowerCase();
const version = z.int().positive();
const note = z.string().trim().min(1).refine(v => !v.includes("\0"));
const serialNumber = note.refine(v => /^[\p{L}\p{N}_.-]+$/u.test(v));
const amount = z.string().regex(/^\d{1,18}(?:\.\d{1,6})?$/);
const balance = z.string().regex(/^\d{1,30}(?:\.\d{1,6})?$/);
const selection = z.union([z.strictObject({ unitId: id }), z.strictObject({ serialNumber })]);
const line = z.strictObject({
  productId: id, unitId: id, notes: note.nullish(), quantity: amount.optional(),
  count: z.strictObject({ counted: balance, reviewedBalance: balance, reviewedVersion: z.int().nonnegative() }).optional(),
  units: z.array(selection).default([]),
}).refine(l => !!l.count !== (l.quantity !== undefined));
const draft = z.strictObject({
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

export type InventoryCommand = z.infer<typeof inventoryCommand>;
export type Draft = z.infer<typeof draft>;
export type Selection = z.infer<typeof selection>;
