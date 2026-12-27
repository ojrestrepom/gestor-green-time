import "server-only";
import { and, eq, exists, ne, or, sql } from "drizzle-orm";
import { AUDIT_ACTIONS as A } from "@/constants/audit.constants";
import { PERMISSIONS as P, type PermissionCode } from "@/constants/permissions";
import { capabilities, capabilityKeys } from "@/constants/products";
import { exportQuery, productCommand, type Filters, type ProductCommand } from "@/validators/product.validation";
import { authorization } from "../auth/request-authorization";
import { productRequestLimit } from "../auth/rate-limit";
import { isSessionCurrent, type SessionDb } from "../auth/session";
import { acquireAdministrationLock, type AdministrationTransaction as Tx } from "../db/administration-lock";
import { productCodes as codes, products as p, productCategories as categories, unitsOfMeasure as units,
  currencies, productSpecifications as specs, productFiles as files, sessions, users } from "../db/schema";
import { AppError } from "../errors/app-error";
import { recordAudit } from "./audit.service";

type Product = typeof p.$inferSelect;
type Query = Extract<ProductCommand, { action: "list" | "detail" }>;
const required = { create: P.PRODUCTS_CREATE, update: P.PRODUCTS_UPDATE,
  status: P.PRODUCTS_CHANGE_STATUS, code: P.PRODUCTS_CHANGE_CODE };

function conflict(message: string): never {
  throw new AppError(message, 409, "CONFLICT");
}

function general(row: Product) {
  const { name, description, categoryId, baseUnitId, isPurchasable, isManufacturable,
    isSellable, tracksInventory, requiresSerialNumber } = row;
  return { name, description, categoryId, baseUnitId, isPurchasable, isManufacturable,
    isSellable, tracksInventory, requiresSerialNumber };
}

function matches(tx: Tx, filters: Filters) {
  const { search, categoryId, status } = filters;
  return and(
    categoryId ? eq(p.categoryId, categoryId) : undefined,
    status === "all" ? undefined : eq(p.isActive, status === "active"),
    ...filters.capabilities.map(key => eq(p[key], true)),
    search ? or(sql`strpos(lower(${p.name}), lower(${search})) > 0`,
      exists(tx.select({ id: codes.productId }).from(codes).where(and(eq(codes.productId, p.id),
        sql`strpos(${codes.code}, upper(${search})) > 0`)))) : undefined,
  );
}

function listRows(tx: Tx, filters: Filters) {
  const historical = filters.search ? sql<string | null>`(
    select code from product_codes where product_id = ${p.id} and code <> ${p.currentCode}
    and strpos(code, upper(${filters.search})) > 0 and strpos(${p.currentCode}, upper(${filters.search})) = 0
    order by code limit 1)` : sql<null>`null`;
  return tx.select({
    id: p.id, currentCode: p.currentCode, name: p.name, category: categories.name, unit: units.name, unitId: units.id,
    isActive: p.isActive, isPurchasable: p.isPurchasable, isManufacturable: p.isManufacturable,
    isSellable: p.isSellable, tracksInventory: p.tracksInventory, requiresSerialNumber: p.requiresSerialNumber,
    historical, primaryImageId: files.id,
  }).from(p).innerJoin(categories, eq(categories.id, p.categoryId)).innerJoin(units, eq(units.id, p.baseUnitId))
    .leftJoin(files, and(eq(files.productId, p.id), eq(files.isPrimary, true)))
    .where(matches(tx, filters)).orderBy(p.name, p.id);
}

async function read(db: SessionDb, headers: Headers, c: Query) {
  return db.transaction(async tx => {
    const { permissions } = await authorization(tx, headers).requirePermission(P.PRODUCTS_READ);
    const options = {
      permissions,
      categories: await tx.select({ id: categories.id, code: categories.code, name: categories.name,
        active: categories.isActive }).from(categories).orderBy(categories.name, categories.code),
      units: await tx.select({ id: units.id, code: units.code, name: units.name,
        active: units.isActive }).from(units).orderBy(units.name, units.code),
    };
    if (c.action === "detail") {
      const [row] = await tx.select().from(p).where(eq(p.id, c.id));
      if (!row) throw new AppError("Producto no encontrado.", 404, "NOT_FOUND");
      const history = await tx.select({ code: codes.code }).from(codes)
        .where(and(eq(codes.productId, row.id), ne(codes.code, row.currentCode)))
        .orderBy(codes.createdAt, codes.code);
      return { ...options, product: { ...general(row), id: row.id, isActive: row.isActive, currentCode: row.currentCode },
        history: history.map(h => h.code),
        minimumStock: row.minimumStock, referenceSalePrice: row.referenceSalePrice,
        saleCurrencyId: row.saleCurrencyId, salePriceIncludesTax: row.salePriceIncludesTax,
        currencies: await tx.select({ id: currencies.id, code: currencies.code, decimals: currencies.decimalPlaces,
          active: currencies.isActive, base: currencies.isBase }).from(currencies).orderBy(currencies.code),
        specifications: await tx.select({ id: specs.id, name: specs.name, value: specs.value, unit: specs.unit,
          sortOrder: specs.sortOrder }).from(specs).where(eq(specs.productId, row.id)).orderBy(specs.sortOrder, specs.id),
        files: await tx.select({ id: files.id, kind: files.kind, originalName: files.originalName,
          mediaType: files.mediaType, sizeBytes: files.sizeBytes, isPrimary: files.isPrimary })
          .from(files).where(eq(files.productId, row.id)).orderBy(files.createdAt, files.id),
      };
    }
    const total = await tx.$count(p, matches(tx, c));
    const pages = Math.ceil(total / 20);
    const page = Math.min(c.page, pages || 1);
    const items = await listRows(tx, c).limit(20).offset((page - 1) * 20);
    return { ...options, items, total, pages, page };
  }, { isolationLevel: "repeatable read" });
}

export type ProductView = Awaited<ReturnType<typeof read>>;
export type ProductDetail = Extract<ProductView, { product: unknown }>;

function cell(value: string) {
  const safe = /^[\s\p{C}]*[=+@\-＝＋－＠]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export async function exportProducts(db: SessionDb, headers: Headers, body: unknown) {
  const filters = exportQuery.parse(body);
  await productRequestLimit(process.env, "export").check(db);
  return db.transaction(async tx => {
    await authorization(tx, headers).requirePermission(P.PRODUCTS_READ);
    const rows = await listRows(tx, filters);
    const lines = [["Código", "Nombre", "Categoría", "Unidad base", ...Object.values(capabilities), "Estado"],
      ...rows.map(r => [r.currentCode, r.name, r.category, r.unit, ...capabilityKeys.map(k => r[k] ? "Sí" : "No"),
        r.isActive ? "Activo" : "Inactivo"])];
    return "\uFEFF" + lines.map(line => line.map(cell).join(",")).join("\r\n") + "\r\n";
  }, { isolationLevel: "repeatable read" });
}

async function automatic(tx: Tx) {
  const result = await tx.execute(sql`select nextval('product_code_seq')::text as n`);
  return "PRD-" + String(result.rows[0].n).padStart(5, "0");
}

async function reserve(tx: Tx, productId: string, code: string, actorId: string) {
  const [added] = await tx.insert(codes).values({ productId, code, createdBy: actorId })
    .onConflictDoNothing({ target: codes.code }).returning({ code: codes.code });
  return !!added;
}

async function mutate(tx: Tx, actorId: string, c: Exclude<ProductCommand, Query>) {
  const [old] = c.action === "create" ? [] : await tx.select().from(p).where(eq(p.id, c.id)).for("update");
  if (c.action !== "create" && !old) throw new AppError("Producto no encontrado.", 404, "NOT_FOUND");
  if ("input" in c) {
    const { categoryId, baseUnitId } = c.input;
    if (old && old.baseUnitId !== baseUnitId) {
      const used = await tx.execute(sql`select 1 from product_boms b where b.status = 'ACTIVE' and
        (b.product_id = ${old.id} or exists (select 1 from product_bom_items i
          where i.bom_id = b.id and i.component_id = ${old.id})) limit 1`);
      if (used.rows.length) conflict("La unidad base está en uso en una composición vigente.");
    }
    if (old && old.baseUnitId !== baseUnitId && (old.minimumStock !== null || old.referenceSalePrice !== null)) {
      conflict("Retira el mínimo y el precio de referencia antes de cambiar la unidad base.");
    }
    if (categoryId !== old?.categoryId && !await tx.$count(categories, and(eq(categories.id, categoryId), eq(categories.isActive, true)))) {
      conflict("Selecciona una categoría activa.");
    }
    if (baseUnitId !== old?.baseUnitId && !await tx.$count(units, and(eq(units.id, baseUnitId), eq(units.isActive, true)))) {
      conflict("Selecciona una unidad activa.");
    }
  }
  const updatedBy = actorId;
  if (c.action === "create") {
    let currentCode = c.code ?? await automatic(tx);
    const [row] = await tx.insert(p).values({ ...c.input, currentCode, createdBy: actorId, updatedBy }).returning();
    while (!await reserve(tx, row.id, currentCode, actorId)) {
      if (c.code) conflict("Este código ya pertenece a otra referencia.");
      currentCode = await automatic(tx);
    }
    if (row.currentCode !== currentCode) await tx.update(p).set({ currentCode }).where(eq(p.id, row.id));
    await recordAudit(tx, { actorId, entityType: "product", entityId: row.id, action: A.PRODUCTS_CREATED,
      previousValues: null, newValues: { ...general(row), currentCode, isActive: row.isActive } });
    return row.id;
  }
  if (c.action === "code" && !await reserve(tx, c.id, c.code, actorId)) {
    const [owner] = await tx.select().from(codes).where(eq(codes.code, c.code));
    if (owner.productId !== c.id) conflict("Este código ya pertenece a otra referencia.");
  }
  const patch = c.action === "code" ? { currentCode: c.code } : c.action === "status" ? { isActive: c.active } : c.input;
  const [next] = await tx.update(p).set({ ...patch, updatedBy }).where(eq(p.id, c.id)).returning();
  const snapshot = (row: Product) => c.action === "code" ? { currentCode: row.currentCode }
    : c.action === "status" ? { isActive: row.isActive } : general(row);
  const event = await recordAudit(tx, { actorId, entityType: "product", entityId: c.id,
    action: c.action === "code" ? A.PRODUCTS_CODE : c.action === "status" ? A.PRODUCTS_STATUS : A.PRODUCTS_UPDATED,
    previousValues: snapshot(old), newValues: snapshot(next) });
  if (!event.recorded) conflict("No hay cambios para guardar.");
  return c.id;
}

export async function manageProducts(db: SessionDb, headers: Headers, body: unknown) {
  const c = productCommand.parse(body);
  await productRequestLimit(process.env, c.action).check(db);
  if (c.action === "list" || c.action === "detail") return read(db, headers, c);
  return productWrite(db, headers, required[c.action], async (tx, userId) => {
    const id = await mutate(tx, userId, c);
    return { id, created: c.action === "create" };
  });
}

export function productWrite<T>(db: SessionDb, headers: Headers, permission: PermissionCode,
  write: (tx: Tx, actorId: string) => Promise<T>) {
  return db.transaction(async tx => {
    const auth = authorization(tx, headers);
    const authorize = () => auth.requireAllPermissions([P.PRODUCTS_READ, permission]);
    const { userId, sessionId } = await authorize();
    // El grafo se publica en exclusión con otras publicaciones y cambios de productos o unidades.
    const exclusive = permission === P.PRODUCTS_PUBLISH_BOMS || permission === P.PRODUCTS_MANAGE_BOMS;
    await acquireAdministrationLock(tx, exclusive ? "exclusive" : "shared");
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("share");
    const [session] = await tx.select().from(sessions)
      .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId))).for("share");
    const actor = await authorize();
    if (!session || actor.userId !== userId || actor.sessionId !== sessionId) {
      throw new AppError("La sesión ya no es válida.", 401, "UNAUTHORIZED");
    }
    const result = await write(tx, userId);
    if (!isSessionCurrent(session.createdAt, session.expiresAt)) throw new AppError("La sesión venció.", 401, "UNAUTHORIZED");
    return result;
  }, { isolationLevel: "read committed" });
}
