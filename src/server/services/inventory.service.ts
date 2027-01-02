import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { AUDIT_ACTIONS as A } from "../../constants/audit.constants";
import { inventoryAccess as access } from "../../constants/permissions";
import { applyValuation, economicOperation, prepareValuation } from "./inventory-cost.service";
import { economicCommand, inventoryCommand, type Draft, type InventoryCommand } from "../../validators/inventory.validation";
import { authorization } from "../auth/request-authorization";
import { isSessionCurrent, type SessionDb } from "../auth/session";
import { acquireAdministrationLock, type AdministrationTransaction as Tx } from "../db/administration-lock";
import { availableSerial, conflict, postPhysical, readBalance, readLines, saveLines, validatePhysical,
  type Document } from "../db/inventory.repository";
import { inventoryDocuments as docs, inventoryUnits as units, inventorySerialNumbers as serials,
  products, sessions, users } from "../db/schema";
import { AppError } from "../errors/app-error";
import { recordAudit } from "./audit.service";

function required(type: Document["type"], confirm: boolean) {
  if (type === "INITIAL") return confirm ? access.confirmInitial : access.manageInitial;
  if (type === "TRANSFER") return confirm ? access.confirmTransfers : access.manageTransfers;
  return confirm ? access.confirmAdjustments : access.manageAdjustments;
}

async function correct(tx: Tx, actorId: string, c: Extract<InventoryCommand,{ action: "correct" }>) {
  await tx.select({ id: products.id }).from(products).where(eq(products.id,c.productId)).for("update");
  const [unit] = await tx.select().from(units).where(and(eq(units.id,c.unitId),eq(units.productId,c.productId))).for("update");
  if (!unit || unit.version !== c.version) conflict("Revisa la versión de la unidad.");
  const [old] = await tx.select().from(serials).where(and(eq(serials.unitId,c.unitId),eq(serials.isCurrent,true)));
  if (!old) conflict("La unidad no tiene una serie vigente.");
  await availableSerial(tx,c.productId,c.serialNumber);
  await tx.update(serials).set({ isCurrent:false }).where(eq(serials.id,old.id));
  await tx.insert(serials).values({ unitId:c.unitId, productId:c.productId, serialNumber:c.serialNumber,
    reason:c.reason, createdBy:actorId });
  const [updated] = await tx.update(units).set({ version:unit.version+1 }).where(eq(units.id,c.unitId)).returning();
  await recordAudit(tx,{ actorId, action:A.SERIAL_CORRECTED, entityType:"inventory_unit", entityId:unit.id,
    previousValues:null, newValues:{ previous:old.serialNumber, current:c.serialNumber, reason:c.reason } });
  return updated;
}

async function confirm(tx: Tx, doc: Document, actorId: string, lines: Awaited<ReturnType<typeof readLines>>) {
  const draft: Draft = { ...doc, lines: lines.map(l => ({
    ...l, count: l.counted === null ? undefined : { counted:l.counted,
      reviewedBalance:l.reviewedBalance!, reviewedVersion:l.reviewedVersion! },
  })) };
  const checked = await validatePhysical(tx,draft);
  if (!checked.length || checked.some((l,i) => l.quantity !== lines[i].quantity)) conflict("Revisa las cantidades del documento.");
  const base = await prepareValuation(tx,lines);
  await postPhysical(tx,doc,lines,actorId);
  await applyValuation(tx,doc,lines,base);
  const [result] = await tx.update(docs).set({ status:"CONFIRMED", confirmedAt:sql`clock_timestamp()`,
    confirmedBy:actorId, version:doc.version+1 }).where(eq(docs.id,doc.id)).returning();
  return result;
}

async function execute(tx: Tx, headers: Headers, c: InventoryCommand, actorId: string) {
  const auth = authorization(tx,headers);
  if (c.action === "balance") return readBalance(tx,c.productId,c.locationId);
  if (c.action === "correct") {
    await auth.requireAllPermissions(access.correctSerials);
    return correct(tx,actorId,c);
  }
  const [old] = c.action === "create" ? [] : await tx.select().from(docs).where(eq(docs.id,c.id))
    .for(c.action === "read" ? "share" : "update");
  if (c.action !== "create" && !old) throw new AppError("Documento no encontrado.",404,"NOT_FOUND");
  if (c.action === "read") return { ...old, lines:await readLines(tx,old.id) };
  const type = c.action === "create" ? c.draft.type : old.type;
  const actor = await auth.requireAllPermissions(required(type,c.action === "confirm"));
  if (old?.status === "CONFIRMED") {
    if (c.action === "confirm") return old;
    conflict("El documento está confirmado. Registra una compensación.");
  }
  if (c.action !== "create" && old.version !== c.version) conflict("El documento cambió. Vuelve a consultarlo.");
  const before = old ? await readLines(tx,old.id) : [];
  const canRemove = access.manageCosts.every(code => actor.permissions.includes(code));
  let doc: Document;
  if (c.action === "discard") {
    await saveLines(tx,old,before,[],canRemove);
    await tx.delete(docs).where(eq(docs.id,old.id));
    doc = old;
  } else if (c.action === "confirm") {
    doc = await confirm(tx,old,actorId,before);
  } else {
    const d = c.draft;
    if (old && old.type !== d.type) conflict("No se puede cambiar el tipo de documento.");
    const checked = await validatePhysical(tx,d);
    const fields = { type:d.type, locationId:d.locationId, destinationId:d.destinationId ?? null,
      countedOn:d.countedOn ?? null, reason:d.reason ?? null, notes:d.notes ?? null, correctsId:d.correctsId ?? null };
    [doc] = old ? await tx.update(docs).set({ ...fields, version:old.version+1 }).where(eq(docs.id,old.id)).returning()
      : await tx.insert(docs).values({ ...fields, createdBy:actorId }).returning();
    await saveLines(tx,doc,before,checked,canRemove);
  }
  const actions = { create:A.INVENTORY_CREATED, update:A.INVENTORY_UPDATED,
    discard:A.INVENTORY_DISCARDED, confirm:A.INVENTORY_CONFIRMED };
  await recordAudit(tx,{ actorId, entityType:"inventory_document", entityId:doc.id, action:actions[c.action],
    previousValues:null, newValues:{ code:doc.code, version:doc.version } });
  return c.action === "discard" ? { id:doc.id, discarded:true } : doc;
}

export function manageInventory(db: SessionDb, headers: Headers, input: unknown) {
  const command = inventoryCommand.parse(input);
  return inventoryTransaction(db,headers,(tx,userId) => execute(tx,headers,command,userId));
}

export function manageInventoryCosts(db: SessionDb, headers: Headers, input: unknown) {
  const c = economicCommand.parse(input);
  return inventoryTransaction(db,headers,async (tx,userId) => {
    const auth = authorization(tx,headers);
    await auth.requireAllPermissions(c.action === "capture" || c.action === "value" ? access.manageCosts : access.readCosts);
    if (c.action === "capture") {
      const [doc] = await tx.select().from(docs).where(eq(docs.id,c.id)).for("update");
      if (!doc) conflict("Documento no disponible.");
      await auth.requireAllPermissions(required(doc.type,false));
    }
    return economicOperation(tx,c,userId);
  });
}

export function inventoryTransaction<T>(db: SessionDb, headers: Headers, operation: (tx: Tx, userId: string) => Promise<T>) {
  return db.transaction(async tx => {
    const auth = authorization(tx,headers);
    const { userId, sessionId } = await auth.requireAllPermissions(access.read);
    await acquireAdministrationLock(tx,"shared");
    await tx.select({ id:users.id }).from(users).where(eq(users.id,userId)).for("share");
    const [session] = await tx.select().from(sessions).where(and(eq(sessions.id,sessionId),eq(sessions.userId,userId))).for("share");
    const actor = await auth.requireAllPermissions(access.read);
    if (!session || actor.userId !== userId || actor.sessionId !== sessionId) {
      throw new AppError("La sesión ya no es válida.",401,"UNAUTHORIZED");
    }
    const result = await operation(tx,userId);
    if (!isSessionCurrent(session.createdAt,session.expiresAt)) throw new AppError("La sesión venció.",401,"UNAUTHORIZED");
    return result;
  },{ isolationLevel:"read committed" });
}
