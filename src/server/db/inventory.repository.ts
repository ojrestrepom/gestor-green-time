import "server-only";
import { serialNotes } from "./initial-notes";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Draft, Selection } from "../../validators/inventory.validation";
import type { AdministrationTransaction as Tx } from "./administration-lock";
import { inventoryDocuments as docs, inventoryLines as lines, inventoryLineUnits as selections,
  inventoryEntryCosts as costs, inventoryBalances as balances, inventoryUnits as units,
  inventorySerialNumbers as serials, inventoryMovements as movements, inventoryMovementUnits as links,
  inventoryInitializations as initials, products, unitsOfMeasure, warehouses, warehouseLocations } from "./schema";
import { AppError } from "../errors/app-error";

export type Document = typeof docs.$inferSelect;
export function conflict(message: string): never {
  throw new AppError(message, 409, "CONFLICT");
}

export async function readLines(tx: Tx, documentId: string) {
  const rows = await tx.select().from(lines).where(eq(lines.documentId, documentId)).orderBy(lines.productId);
  const selected = await tx.select().from(selections).where(inArray(selections.lineId, rows.map(l => l.id)));
  return rows.map(row => ({ ...row, units: selected.filter(u => u.lineId === row.id)
    .map((u): Selection => u.unitId ? { unitId: u.unitId } : { serialNumber: u.serialNumber! }) }));
}
type Stored = Awaited<ReturnType<typeof readLines>>[number];

export async function readBalance(tx: Tx, productId: string, locationId: string) {
  const [row] = await tx.select().from(balances).where(and(eq(balances.productId,productId),
    eq(balances.locationId,locationId)));
  return { quantity: row?.quantity ?? "0", version: row?.version ?? 0 };
}

export async function lockInventory(tx: Tx, draft: Draft) {
  const ids = draft.lines.map(l => l.productId);
  const places = [draft.locationId, ...(draft.destinationId ? [draft.destinationId] : [])];
  const refs = await tx.select({ id: products.id, unitId: products.baseUnitId, serial: products.requiresSerialNumber,
    fractions: unitsOfMeasure.allowsFractions }).from(products)
    .innerJoin(unitsOfMeasure,eq(products.baseUnitId,unitsOfMeasure.id))
    .where(and(inArray(products.id,ids),eq(products.isActive,true),eq(products.tracksInventory,true)))
    .orderBy(products.id).for("update",{ of: products });
  if (refs.length !== ids.length) conflict("Revisa los productos activos con control de inventario.");
  const placesFound = await tx.select({ id: warehouseLocations.id }).from(warehouseLocations)
    .innerJoin(warehouses,eq(warehouses.id,warehouseLocations.warehouseId))
    .where(and(inArray(warehouseLocations.id,places),eq(warehouseLocations.isActive,true),eq(warehouses.isActive,true)))
    .orderBy(warehouseLocations.id).for("update",{ of: warehouseLocations });
  if (placesFound.length !== places.length) conflict("Selecciona bodegas y ubicaciones activas.");
  if (draft.correctsId && !await tx.$count(docs,and(eq(docs.id,draft.correctsId),eq(docs.status,"CONFIRMED")))) {
    conflict("Selecciona un documento confirmado para compensar.");
  }
  await tx.select({ id: balances.productId }).from(balances)
    .where(and(inArray(balances.productId,ids),inArray(balances.locationId,places)))
    .orderBy(balances.productId,balances.locationId).for("update");
  const selected = draft.lines.flatMap(l => l.units.flatMap(u => "unitId" in u ? [u.unitId] : []));
  const locked = await tx.select().from(units).where(and(inArray(units.id,selected),inArray(units.productId,ids)))
    .orderBy(units.id).for("update");
  if (locked.length !== selected.length) conflict("Revisa las unidades seleccionadas o repetidas.");
  return { refs, locked };
}

export async function availableSerial(tx: Tx, productId: string, value: string) {
  if (await tx.$count(serials,and(eq(serials.productId,productId),sql`upper(${serials.serialNumber}) = upper(${value})`))) {
    conflict("El número de serie ya está reservado para este producto.");
  }
}

export async function validatePhysical(tx: Tx, draft: Draft) {
  const { refs, locked } = await lockInventory(tx,draft);
  const incoming = draft.type === "ADJUSTMENT_IN";
  const result = [];
  for (const ref of refs) {
    const line = draft.lines.find(l => l.productId === ref.id)!;
    const place = draft.locationId;
    if (line.unitId !== ref.unitId) conflict("Revisa la unidad base del producto.");
    if (draft.type === "INITIAL" && (await tx.$count(initials,and(eq(initials.productId,ref.id),eq(initials.locationId,place))) ||
        await tx.$count(movements,and(eq(movements.productId,ref.id),eq(movements.locationId,place))))) {
      conflict("Ya existe historial en la ubicación. Usa un ajuste.");
    }
    let quantity = line.quantity!;
    if (line.count) {
      const { counted, reviewedBalance, reviewedVersion } = line.count;
      const balance = await readBalance(tx,ref.id,place);
      const { rows: [review] } = await tx.execute(sql`select ${balance.quantity}::numeric = ${reviewedBalance}::numeric as same,
        trim_scale((${counted}::numeric - ${balance.quantity}::numeric) * ${incoming ? 1 : -1}::numeric)::text as delta`);
      if (!review.same || balance.version !== reviewedVersion) conflict("El saldo cambió. Revisa el conteo nuevamente.");
      quantity = String(review.delta);
    }
    if (!/^\d{1,18}(\.\d{1,6})?$/.test(quantity) || (draft.type !== "INITIAL" && /^0+(\.0+)?$/.test(quantity))) {
      conflict("Revisa el sentido y la cantidad de la operación.");
    }
    if ((ref.serial || !ref.fractions) && /\.\d*[1-9]/.test(quantity)) conflict("La cantidad debe ser entera.");
    if (ref.serial ? BigInt(quantity.split(".")[0]) !== BigInt(line.units.length) : line.units.length > 0) {
      conflict("La cantidad debe coincidir con las unidades identificadas.");
    }
    const seen = new Set<string>();
    for (const item of line.units) {
      if ("serialNumber" in item) {
        if (!incoming && draft.type !== "INITIAL") conflict("Selecciona unidades existentes del origen.");
        const key = item.serialNumber.toUpperCase();
        if (seen.has(key)) conflict("Número de serie repetido.");
        seen.add(key);
        await availableSerial(tx,ref.id,item.serialNumber);
      } else {
        const unit = locked.find(u => u.id === item.unitId && u.productId === ref.id);
        if (!unit || draft.type === "INITIAL" || (incoming ? unit.status !== "OUT_OF_STOCK" : unit.locationId !== place)) {
          conflict("La unidad no está disponible para esta operación.");
        }
      }
    }
    result.push({ ...line, quantity, serial: ref.serial });
  }
  return result;
}

function identity(item: Selection) {
  return "unitId" in item ? item.unitId : "serial:" + item.serialNumber;
}

export async function saveLines(tx: Tx, doc: Document, old: Stored[],
  next: Awaited<ReturnType<typeof validatePhysical>>, canRemove: boolean) {
  // Conservar las asociaciones por identidad, aunque cambie el orden de captura.
  const previous = new Map(old.map(row => [row.productId,row]));
  for (const row of old) {
    const replacement = next.find(l => l.productId === row.productId);
    if (replacement?.unitId === row.unitId) continue;
    if (await tx.$count(costs,eq(costs.lineId,row.id))) {
      if (!canRemove) conflict("El cambio requiere revisión autorizada.");
      await tx.delete(costs).where(eq(costs.lineId,row.id));
    }
    await tx.delete(selections).where(eq(selections.lineId,row.id));
    await tx.delete(lines).where(eq(lines.id,row.id));
    previous.delete(row.productId);
  }
  for (const line of next) {
    const values = { quantity: line.quantity, notes: line.notes ?? null, counted: line.count?.counted ?? null,
      reviewedBalance: line.count?.reviewedBalance ?? null, reviewedVersion: line.count?.reviewedVersion ?? null };
    const prior = previous.get(line.productId);
    const [saved] = prior
      ? await tx.update(lines).set(values).where(eq(lines.id,prior.id)).returning()
      : await tx.insert(lines).values({ ...values, documentId: doc.id,
          productId: line.productId, unitId: line.unitId }).returning();
    const pending = new Map(line.units.map(item => [identity(item),item]));
    if (prior?.units.length) {
      const existing = await tx.select().from(selections).where(eq(selections.lineId,prior.id));
      for (const item of existing) {
        const key = identity(item.unitId ? { unitId:item.unitId } : { serialNumber:item.serialNumber! });
        if (pending.delete(key)) continue;
        if (await tx.$count(costs,eq(costs.lineUnitId,item.id))) {
          if (!canRemove) conflict("El cambio requiere revisión autorizada.");
          await tx.delete(costs).where(eq(costs.lineUnitId,item.id));
        }
        await tx.delete(selections).where(eq(selections.id,item.id));
      }
    }
    if (pending.size) await tx.insert(selections).values([...pending.values()].map(u => ({
      ...u, lineId: saved.id, productId: line.productId,
    })));
  }
}

async function move(tx: Tx, line: Stored, locationId: string, outgoing: boolean, ids: string[]) {
  const { productId } = line;
  const delta = outgoing ? "-" + line.quantity : line.quantity;
  const [after] = outgoing
    ? await tx.update(balances).set({ quantity: sql`${balances.quantity} + ${delta}::numeric`,
        version: sql`${balances.version} + 1` }).where(and(eq(balances.productId,productId),
        eq(balances.locationId,locationId),sql`${balances.quantity} >= ${line.quantity}::numeric`)).returning()
    : await tx.insert(balances).values({ productId, locationId, quantity: delta }).onConflictDoUpdate({
        target: [balances.productId,balances.locationId],
        set: { quantity: sql`${balances.quantity} + excluded.quantity`, version: sql`${balances.version} + 1` },
      }).returning();
  if (!after) conflict("Existencias insuficientes en el origen. Revisa el saldo disponible.");
  const [movement] = await tx.insert(movements).values({ productId, locationId, lineId: line.id,
    quantity: delta, balanceAfter: after.quantity, version: after.version }).returning();
  if (ids.length) await tx.insert(links).values(ids.map(unitId => ({ movementId: movement.id, productId, unitId })));
}

export async function postPhysical(tx: Tx, doc: Document, rows: Stored[], actor: string) {
  const outgoing = doc.type === "TRANSFER" || doc.type === "ADJUSTMENT_OUT";
  const locationId = doc.destinationId ?? (outgoing ? null : doc.locationId);
  const status = locationId ? "IN_STOCK" : "OUT_OF_STOCK";
  for (const line of rows) {
    const { productId } = line;
    if (doc.type === "INITIAL") {
      await tx.insert(initials).values({ lineId: line.id, productId, locationId: doc.locationId });
      if (/^0+(\.0+)?$/.test(line.quantity)) continue;
    }
    const notes = doc.type==="INITIAL" ? serialNotes(line.notes) : new Map<string,string>();
    const ids = [];
    for (const selection of line.units) {
      if ("unitId" in selection) {
        await tx.update(units).set({ locationId, status, version: sql`${units.version}+1` })
          .where(eq(units.id,selection.unitId));
        ids.push(selection.unitId);
      } else {
        const [unit] = await tx.insert(units).values({ productId, locationId, status, notes:notes.get(selection.serialNumber) }).returning();
        await tx.insert(serials).values({ productId, unitId: unit.id, serialNumber: selection.serialNumber, createdBy: actor });
        ids.push(unit.id);
      }
    }
    await move(tx,line,doc.locationId,outgoing,ids);
    if (doc.destinationId) await move(tx,line,doc.destinationId,false,ids);
    if (ids.length) {
      for (const place of [doc.locationId,doc.destinationId]) {
        if (!place) continue;
        const balance = await readBalance(tx,productId,place);
        const count = await tx.$count(units,and(eq(units.productId,productId),eq(units.locationId,place)));
        if (BigInt(balance.quantity.split(".")[0]) !== BigInt(count)) conflict("Revisa las unidades y el saldo de la ubicación.");
      }
    }
  }
}
