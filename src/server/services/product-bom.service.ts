import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { AUDIT_ACTIONS as A } from "@/constants/audit.constants";
import { PERMISSIONS as P } from "@/constants/permissions";
import { bomCommand, type BomCommand } from "@/validators/product-bom.validation";
import { productRequestLimit } from "../auth/rate-limit";
import { authorization } from "../auth/request-authorization";
import type { SessionDb } from "../auth/session";
import type { AdministrationTransaction as Tx } from "../db/administration-lock";
import { productBoms as boms, productBomItems as items, products, unitsOfMeasure as units } from "../db/schema";
import { AppError } from "../errors/app-error";
import { recordAudit } from "./audit.service";
import { productWrite } from "./product.service";

type Bom = typeof boms.$inferSelect;
type Item = typeof items.$inferSelect;
type Header = Pick<Bom, "description" | "outputQuantity">;
type Snapshot = Pick<Bom, "unitId" | "unitCode" | "unitName" | "unitSymbol" | "unitMagnitude" | "unitAllowsFractions">;

function conflict(message: string): never {
  throw new AppError(message, 409, "CONFLICT");
}

function missing(): never {
  throw new AppError("No se encontró la composición o la referencia.", 404, "NOT_FOUND");
}

function audit(actorId: string, entityId: string) {
  return { actorId, entityId, entityType: "product_bom" as const };
}

function unitSnapshot({ unitId, unitCode, unitName, unitSymbol, unitMagnitude, unitAllowsFractions }: Snapshot) {
  return { unitId, unitCode, unitName, unitSymbol, unitMagnitude, unitAllowsFractions };
}

async function references(tx: Tx, ids: string[]) {
  const rows = await tx.select({
    id: products.id, name: products.name, code: products.currentCode, active: products.isActive,
    unitId: units.id, unitName: units.name, unitCode: units.code, unitSymbol: units.symbol,
    unitMagnitude: units.magnitude, unitAllowsFractions: units.allowsFractions,
  }).from(products).innerJoin(units, eq(products.baseUnitId, units.id)).where(inArray(products.id, ids));
  const byId = new Map(rows.map(row => [row.id, row]));
  return (id: string) => byId.get(id) ?? missing();
}

type Reference = ReturnType<Awaited<ReturnType<typeof references>>>;

function validate(ref: Reference, quantity: string, original?: Pick<Snapshot, "unitId"> & Partial<Snapshot>) {
  if (original?.unitId && (original.unitId !== ref.unitId ||
      (original.unitMagnitude && original.unitMagnitude !== ref.unitMagnitude))) {
    conflict("Cambió la unidad base de " + ref.code + ". Revisa las cantidades antes de continuar.");
  }
  if (!/^\d+(\.\d+)?$/.test(quantity) || !/[1-9]/.test(quantity)) conflict("La cantidad debe ser positiva.");
  if (!ref.unitAllowsFractions && /\.\d*[1-9]/.test(quantity)) conflict(ref.code + " solo admite cantidades enteras.");
}

function lines(tx: Tx, bomId: string) {
  return tx.select().from(items).where(eq(items.bomId, bomId)).orderBy(items.sortOrder, items.id);
}

async function read(db: SessionDb, headers: Headers, productId: string, bomId?: string) {
  return db.transaction(async tx => {
    const { permissions } = await authorization(tx, headers).requirePermission(P.PRODUCTS_READ);
    const versions = await tx.select({ id: boms.id, version: boms.version, status: boms.status })
      .from(boms).where(eq(boms.productId, productId)).orderBy(desc(boms.version));
    const selected = bomId ? versions.find(v => v.id === bomId) ?? missing()
      : versions.find(v => v.status === "ACTIVE") ?? versions[0];
    const [bom] = selected ? await tx.select().from(boms).where(eq(boms.id, selected.id)) : [];
    const components = bom ? await lines(tx, bom.id) : [];
    const ref = await references(tx, [productId, ...components.map(i => i.componentId)]);
    const output = ref(productId);
    return {
      versions, permissions, output,
      selected: bom ? {
        id: bom.id, version: bom.version, status: bom.status, outputQuantity: bom.outputQuantity,
        description: bom.description, unit: unitSnapshot(bom.unitId ? bom : output),
        items: components.map(i => {
          const component = ref(i.componentId);
          return { ...itemValues(i), name: component.name, code: component.code, active: component.active,
            unit: unitSnapshot(i.unitId ? i : component) };
        }),
      } : null,
    };
  }, { isolationLevel: "repeatable read" });
}

export type BomView = Awaited<ReturnType<typeof read>>;

function itemValues({ id, componentId, quantity, notes, sortOrder }: Item) {
  return { id, componentId, quantity, notes, sortOrder };
}

async function itemEvent(tx: Tx, actor: string, bomId: string, before?: Item, after?: Item) {
  const event = await recordAudit(tx, { ...audit(actor, bomId), action: A.BOMS_ITEM,
    previousValues: { item: before ? itemValues(before) : null },
    newValues: { item: after ? itemValues(after) : null } });
  if (!event.recorded) conflict("No hay cambios para guardar.");
}

async function createDraft(tx: Tx, actor: string, productId: string, header: Header & { unitId: string | null }, source?: Bom) {
  await tx.select({ id: products.id }).from(products).where(eq(products.id, productId)).for("update");
  const [latest] = await tx.select().from(boms).where(eq(boms.productId, productId)).orderBy(desc(boms.version)).limit(1);
  if (latest?.status === "DRAFT") conflict("Ya hay un borrador de esta referencia.");
  const previous = source ? await lines(tx, source.id) : [];
  const ref = await references(tx, [productId, ...previous.map(i => i.componentId)]);
  validate(ref(productId), header.outputQuantity, source ?? header);
  const stamp = { createdBy: actor, updatedBy: actor };
  const values = { productId, version: (latest?.version ?? 0) + 1,
    outputQuantity: header.outputQuantity, description: header.description };
  const [draft] = await tx.insert(boms).values({ ...values, ...stamp }).returning();
  await recordAudit(tx, { ...audit(actor, draft.id), action: A.BOMS_CREATED, previousValues: null,
    newValues: { ...values, sourceId: source?.id ?? null } });
  for (const line of previous) {
    const { componentId, quantity, notes, sortOrder } = line;
    validate(ref(componentId), quantity, line);
    const [added] = await tx.insert(items).values({ ...stamp, bomId: draft.id, componentId, quantity, notes, sortOrder }).returning();
    await itemEvent(tx, actor, draft.id, undefined, added);
  }
  return draft.id;
}

async function publish(tx: Tx, actor: string, bom: Bom) {
  const components = await lines(tx, bom.id);
  if (!components.length) conflict("Agrega al menos un componente antes de publicar.");
  const ids = components.map(i => i.componentId);
  if (ids.includes(bom.productId) || new Set(ids).size !== ids.length) conflict("Revisa los componentes duplicados o propios.");
  const ref = await references(tx, [bom.productId, ...ids]);
  const output = ref(bom.productId);
  if (!output.active || ids.some(id => !ref(id).active)) conflict("El resultado y todos los componentes deben estar activos.");
  validate(output, bom.outputQuantity);
  for (const i of components) validate(ref(i.componentId), i.quantity);

  // Las primeras aristas son las propuestas. UNION visita cada referencia una sola vez.
  const cycle = await tx.execute(sql`with recursive reachable(id) as (
    select component_id from product_bom_items where bom_id = ${bom.id}
    union
    select i.component_id from reachable r
      join product_boms b on b.product_id = r.id and b.status = 'ACTIVE' and b.product_id <> ${bom.productId}
      join product_bom_items i on i.bom_id = b.id
  ) select 1 from reachable where id = ${bom.productId} limit 1`);
  if (cycle.rows.length) conflict("Esta publicación generaría una dependencia circular.");

  const [archived] = await tx.update(boms).set({ status: "ARCHIVED", updatedBy: actor })
    .where(and(eq(boms.productId, bom.productId), eq(boms.status, "ACTIVE"))).returning({ id: boms.id });
  if (archived) await recordAudit(tx, { ...audit(actor, archived.id), action: A.BOMS_ARCHIVED,
    previousValues: { status: "ACTIVE" }, newValues: { status: "ARCHIVED" } });
  for (const i of components) {
    await tx.update(items).set({ ...unitSnapshot(ref(i.componentId)), updatedBy: actor }).where(eq(items.id, i.id));
  }
  await tx.update(boms).set({ ...unitSnapshot(output), status: "ACTIVE", publishedAt: sql`clock_timestamp()`,
    publishedBy: actor, updatedBy: actor }).where(eq(boms.id, bom.id));
  await recordAudit(tx, { ...audit(actor, bom.id), action: A.BOMS_PUBLISHED,
    previousValues: { status: "DRAFT" }, newValues: { status: "ACTIVE" } });
}

type Mutation = Exclude<BomCommand, { action: "list" }>;
async function mutate(tx: Tx, actor: string, c: Mutation) {
  if (c.action === "create") return createDraft(tx, actor, c.productId, c);
  const [bom] = await tx.select().from(boms).where(eq(boms.id, c.bomId)).for("update");
  if (!bom) missing();
  if (c.action === "copy") return createDraft(tx, actor, bom.productId, bom, bom);
  if (bom.status !== "DRAFT") conflict("Solo se puede modificar o publicar un borrador.");
  if (c.action === "publish") {
    await publish(tx, actor, bom);
  } else if (c.action === "update") {
    const ref = await references(tx, [bom.productId]);
    validate(ref(bom.productId), c.outputQuantity, c);
    const next = { outputQuantity: c.outputQuantity, description: c.description };
    await tx.update(boms).set({ ...next, updatedBy: actor }).where(eq(boms.id, bom.id));
    const event = await recordAudit(tx, { ...audit(actor, bom.id), action: A.BOMS_UPDATED,
      previousValues: { outputQuantity: bom.outputQuantity, description: bom.description }, newValues: next });
    if (!event.recorded) conflict("No hay cambios para guardar.");
  } else {
    const [before] = c.itemId ? await tx.select().from(items)
      .where(and(eq(items.bomId, bom.id), eq(items.id, c.itemId))) : [];
    if (c.itemId && !before) missing();
    let after: Item | undefined;
    if (c.action === "remove") {
      await tx.delete(items).where(eq(items.id, before.id));
    } else {
      if (c.componentId === bom.productId) conflict("El resultado no puede ser su propio componente.");
      const ref = await references(tx, [c.componentId]);
      validate(ref(c.componentId), c.quantity, c);
      const [duplicate] = await tx.select({ id: items.id }).from(items)
        .where(and(eq(items.bomId, bom.id), eq(items.componentId, c.componentId)));
      if (duplicate && duplicate.id !== c.itemId) conflict("El componente ya está en este borrador.");
      const values = { componentId: c.componentId, quantity: c.quantity, notes: c.notes, sortOrder: c.sortOrder, updatedBy: actor };
      [after] = before ? await tx.update(items).set(values).where(eq(items.id, before.id)).returning()
        : await tx.insert(items).values({ ...values, bomId: bom.id, createdBy: actor }).returning();
    }
    await itemEvent(tx, actor, bom.id, before, after);
    await tx.update(boms).set({ updatedBy: actor }).where(eq(boms.id, bom.id));
  }
  return bom.id;
}

export async function manageBoms(db: SessionDb, headers: Headers, body: unknown) {
  const c = bomCommand.parse(body);
  await productRequestLimit(process.env, "bom-" + c.action).check(db);
  if (c.action === "list") return read(db, headers, c.productId, c.bomId);
  const permission = c.action === "publish" ? P.PRODUCTS_PUBLISH_BOMS : P.PRODUCTS_MANAGE_BOMS;
  return productWrite(db, headers, permission, async (tx, actor) => ({ bomId: await mutate(tx, actor, c) }));
}
