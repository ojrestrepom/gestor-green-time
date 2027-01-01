import "server-only";
import { and, eq, or, sql } from "drizzle-orm";
import { AUDIT_ACTIONS as A, type AuditAction } from "@/constants/audit.constants";
import { hierarchical, type Catalog } from "@/constants/catalogs";
import { PERMISSIONS as P } from "@/constants/permissions";
import { catalogCommand, fields, type CatalogCommand } from "@/validators/catalog.validation";
import { catalogRequestLimit } from "../auth/rate-limit";
import { authorization } from "../auth/request-authorization";
import { isSessionCurrent, type SessionDb } from "../auth/session";
import { acquireAdministrationLock, type AdministrationTransaction as Tx } from "../db/administration-lock";
import { products, currencies, expenseCategories, productCategories, supplierCategories, unitsOfMeasure,
  warehouses, warehouseLocations, users, sessions } from "../db/schema";
import { AppError } from "../errors/app-error";
import { recordAudit } from "./audit.service";

const tables = {
  "product-categories": productCategories, "expense-categories": expenseCategories,
  "supplier-categories": supplierCategories, "units-of-measure": unitsOfMeasure,
  warehouses, locations: warehouseLocations, currencies,
};
type Table = typeof tables[Catalog];
type Row = Table["$inferSelect"];
export type CatalogRow = Pick<Row, "id" | "name" | "code" | "isActive"> & {
  symbol?: string; magnitude?: string; allowsFractions?: boolean; decimalPlaces?: number;
  isBase?: boolean; parentId?: string | null; kind?: string; warehouseId?: string; isGeneral?: boolean; description?: string | null;
};

function visible(row: Row): CatalogRow {
  const { id, code, name, isActive } = row;
  const result = { id, code, name, isActive };
  if ("parentId" in row) return { ...result, parentId: row.parentId };
  if ("kind" in row) return { ...result, kind: row.kind, description: row.description };
  if ("warehouseId" in row) return { ...result, warehouseId: row.warehouseId, isGeneral: row.isGeneral, description: row.description };
  if ("isBase" in row) return { ...result, symbol: row.symbol, decimalPlaces: row.decimalPlaces, isBase: row.isBase };
  if ("magnitude" in row) return { ...result, symbol: row.symbol, magnitude: row.magnitude, allowsFractions: row.allowsFractions };
  return result;
}

function conflict(message: string): never {
  throw new AppError(message, 409, "CONFLICT");
}

export async function auditCatalog(tx: Tx, actorId: string | null, catalog: Catalog, action: AuditAction,
  next: Row, previous?: Row) {
  const snapshot = (row: Row) => ({
    catalog, ...Object.fromEntries(Object.entries(visible(row)).filter(([key]) => key !== "id")),
  });
  const event = await recordAudit(tx, {
    actorId, entityId: next.id, entityType: "catalog", action,
    previousValues: previous ? snapshot(previous) : null, newValues: snapshot(next),
  });
  if (!event.recorded) conflict("No hay cambios para guardar.");
}

async function list(db: SessionDb, headers: Headers, c: Extract<CatalogCommand, { action: "list" }>) {
  return db.transaction(async tx => {
    const { permissions } = await authorization(tx, headers).requirePermission(P.CATALOGS_READ);
    const table = tables[c.catalog];
    const where = and(
      c.warehouseId ? eq(warehouseLocations.warehouseId, c.warehouseId) : undefined,
      c.status === "all" ? undefined : eq(table.isActive, c.status === "active"),
      c.search ? or(sql`strpos(lower(${table.name}), lower(${c.search})) > 0`,
        sql`strpos(lower(${table.code}), lower(${c.search})) > 0`) : undefined,
    );
    const totalItems = await tx.$count(table, where);
    const totalPages = Math.ceil(totalItems / 20);
    const page = Math.min(c.page, totalPages || 1);
    const rows = await tx.select().from(table).where(where).orderBy(table.name, table.id).limit(20).offset((page - 1) * 20);
    const tree = c.catalog === "product-categories" ? productCategories : expenseCategories;
    const categories = hierarchical(c.catalog)
      ? await tx.select({ id: tree.id, name: tree.name, parentId: tree.parentId }).from(tree).orderBy(tree.name, tree.id)
      : [];
    return { items: rows.map(visible), categories, permissions, pagination: { totalItems, totalPages, page } };
  }, { isolationLevel: "repeatable read" });
}

export type CatalogList = Awaited<ReturnType<typeof list>>;

async function changeBase(tx: Tx, actor: string, row: typeof currencies.$inferSelect) {
  if (!row.isActive || row.isBase) conflict("Selecciona otra moneda activa.");
  const [old] = await tx.select().from(currencies).where(eq(currencies.isBase, true));
  for (const currency of old ? [old, row] : [row]) {
    const [next] = await tx.update(currencies).set({ isBase: currency.id === row.id, updatedBy: actor })
      .where(eq(currencies.id, currency.id)).returning();
    await auditCatalog(tx, actor, "currencies", A.CATALOGS_BASE, next, currency);
  }
}

async function mutate(tx: Tx, actor: string, c: Exclude<CatalogCommand, { action: "list" }>) {
  const table = tables[c.catalog];
  const id = "id" in c ? c.id : undefined;
  const [old] = id ? await tx.select().from(table).where(and(eq(table.id, id),
    c.warehouseId ? eq(warehouseLocations.warehouseId, c.warehouseId) : undefined)).for("update") : [];
  if (id && !old) conflict("El registro no está disponible en este catálogo.");
  if (c.action === "base") {
    if (!old || !("isBase" in old)) conflict("Moneda no disponible.");
    await changeBase(tx, actor, old);
    return old.id;
  }
  if (c.action === "status" && old && "isBase" in old && old.isBase && !c.active) {
    conflict("Elige otra moneda base antes de inactivar esta moneda.");
  }
  const input = c.action === "status" ? { isActive: c.active } : fields[c.catalog].parse(c.input);
  if ("parentId" in input && input.parentId) {
    const tree = c.catalog === "product-categories" ? productCategories : expenseCategories;
    const result = await tx.execute(sql`with recursive parents as (
      select id, parent_id from ${tree} where id = ${input.parentId}
      union select t.id, t.parent_id from ${tree} t join parents p on t.id = p.parent_id
    ) select id from parents`);
    if (!result.rows.length || result.rows.some(r => r.id === id)) conflict("La categoría superior no existe o genera un ciclo.");
  }
  if (old) {
    if ("magnitude" in old && "magnitude" in input && "allowsFractions" in input &&
        (old.magnitude !== input.magnitude || !input.allowsFractions)) {
      const incompatible = await tx.execute(sql`select 1 from product_boms b where b.status = 'ACTIVE' and (
        (b.unit_id = ${old.id} and (b.unit_magnitude <> ${input.magnitude} or
          (not ${input.allowsFractions} and b.output_quantity <> trunc(b.output_quantity))))
        or exists (select 1 from product_bom_items i where i.bom_id = b.id and i.unit_id = ${old.id}
          and (i.unit_magnitude <> ${input.magnitude} or (not ${input.allowsFractions} and i.quantity <> trunc(i.quantity))))
      ) limit 1`);
      if (incompatible.rows.length) conflict("El cambio es incompatible con cantidades de una composición vigente.");
    }
    if ("allowsFractions" in input && !input.allowsFractions && await tx.$count(products, and(
      eq(products.baseUnitId, old.id), sql`${products.minimumStock} <> trunc(${products.minimumStock})`))) {
      conflict("Existen productos con mínimos fraccionarios en esta unidad.");
    }
    if ("decimalPlaces" in input && typeof input.decimalPlaces === "number" && "decimalPlaces" in old && input.decimalPlaces < old.decimalPlaces &&
      await tx.$count(products, and(eq(products.saleCurrencyId, old.id),
        sql`min_scale(${products.referenceSalePrice}) > ${input.decimalPlaces}`))) {
      conflict("Existen precios que requieren más decimales.");
    }
    const [next] = await tx.update(table).set({ ...input, updatedBy: actor }).where(eq(table.id, old.id)).returning();
    await auditCatalog(tx, actor, c.catalog, c.action === "status" ? A.CATALOGS_STATUS : A.CATALOGS_UPDATED, next, old);
    return old.id;
  }
  if (!("code" in input)) conflict("Faltan los datos del registro.");
  const stamp = { createdBy: actor, updatedBy: actor };
  const [created] = await tx.insert(table).values({ ...input, ...stamp,
    ...(c.warehouseId ? { warehouseId: c.warehouseId } : {}) }).returning();
  await auditCatalog(tx, actor, c.catalog, A.CATALOGS_CREATED, created);
  if (c.catalog === "warehouses") {
    const [location] = await tx.insert(warehouseLocations).values({
      ...stamp, warehouseId: created.id, code: "GENERAL", name: "General", isGeneral: true,
    }).returning();
    await auditCatalog(tx, actor, "locations", A.CATALOGS_CREATED, location);
  }
  return created.id;
}

const required = { create: P.CATALOGS_CREATE, update: P.CATALOGS_UPDATE, base: P.CATALOGS_UPDATE,
  status: P.CATALOGS_CHANGE_STATUS };

export async function manageCatalogs(db: SessionDb, headers: Headers, body: unknown) {
  const c = catalogCommand.parse(body);
  await catalogRequestLimit(process.env, c.action).check(db);
  if (c.action === "list") return list(db, headers, c);
  return db.transaction(async tx => {
    const auth = authorization(tx, headers);
    const authorize = () => auth.requireAllPermissions([P.CATALOGS_READ, required[c.action]]);
    const { userId, sessionId } = await authorize();
    // El mismo bloqueo que usan los cambios de permisos serializa las escrituras breves de catálogos.
    await acquireAdministrationLock(tx);
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
    const [session] = await tx.select().from(sessions)
      .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId))).for("update");
    const actor = await authorize();
    if (!session || actor.userId !== userId || actor.sessionId !== sessionId) {
      throw new AppError("La sesión ya no es válida.", 401, "UNAUTHORIZED");
    }
    const id = await mutate(tx, userId, c);
    if (!isSessionCurrent(session.createdAt, session.expiresAt)) throw new AppError("La sesión venció.", 401, "UNAUTHORIZED");
    return { id, created: c.action === "create" };
  }, { isolationLevel: "read committed" });
}
