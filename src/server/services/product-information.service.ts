import "server-only";
import { and, eq } from "drizzle-orm";
import { AUDIT_ACTIONS as A } from "@/constants/audit.constants";
import { PERMISSIONS as P } from "@/constants/permissions";
import { informationCommand } from "@/validators/product-information.validation";
import { productRequestLimit } from "../auth/rate-limit";
import type { SessionDb } from "../auth/session";
import { currencies, products, unitsOfMeasure, productSpecifications as specs } from "../db/schema";
import { AppError } from "../errors/app-error";
import { recordAudit } from "./audit.service";
import { changeFile } from "./product-file.service";
import { productWrite } from "./product.service";

function conflict(message: string): never {
  throw new AppError(message, 409, "CONFLICT");
}

function specification(row: typeof specs.$inferSelect) {
  const { id, name, value, unit, sortOrder } = row;
  return { id, name, value, unit, sortOrder };
}

export async function saveInformation(db: SessionDb, headers: Headers, body: unknown) {
  const c = informationCommand.parse(body);
  await productRequestLimit(process.env, c.action).check(db);
  if (c.action === "primary" || c.action === "remove-file") return changeFile(db, headers, c);
  const permission = c.action === "price" ? P.PRODUCTS_MANAGE_PRICES : P.PRODUCTS_UPDATE;
  return productWrite(db, headers, permission, async (tx, actorId) => {
    const [row] = await tx.select().from(products).where(eq(products.id, c.id)).for("update");
    if (!row) throw new AppError("Producto no encontrado.", 404, "NOT_FOUND");
    const audit = { actorId, entityId: row.id, entityType: "product" as const };
    const updatedBy = actorId;
    const record = async (event: Parameters<typeof recordAudit>[1]) => {
      const result = await recordAudit(tx, event);
      if (!result.recorded) conflict("No hay cambios para guardar.");
      return result;
    };
    if ("baseUnitId" in c && c.baseUnitId !== row.baseUnitId) conflict("La unidad base cambió. Vuelve a consultar la ficha.");

    if (c.action === "minimum") {
      const [unit] = await tx.select().from(unitsOfMeasure).where(eq(unitsOfMeasure.id, row.baseUnitId));
      if (!unit.allowsFractions && c.minimumStock?.includes(".")) conflict("Esta unidad solo admite cantidades enteras.");
      const next = { minimumStock: c.minimumStock };
      await tx.update(products).set({ ...next, updatedBy }).where(eq(products.id, row.id));
      return record({ ...audit, action: A.PRODUCTS_MINIMUM,
        previousValues: { minimumStock: row.minimumStock }, newValues: next });
    }
    if (c.action === "price") {
      if (c.price) {
        const [currency] = await tx.select().from(currencies).where(eq(currencies.id, c.price.saleCurrencyId));
        if (!currency?.isActive) conflict("Selecciona una moneda activa.");
        if ((c.price.referenceSalePrice.split(".")[1]?.length ?? 0) > currency.decimalPlaces) {
          conflict(`La moneda admite hasta ${currency.decimalPlaces} decimales.`);
        }
      }
      const next = c.price ?? { referenceSalePrice: null, saleCurrencyId: null, salePriceIncludesTax: null };
      await tx.update(products).set({ ...next, updatedBy }).where(eq(products.id, row.id));
      const { referenceSalePrice, saleCurrencyId, salePriceIncludesTax } = row;
      return record({ ...audit, action: A.PRODUCTS_PRICE,
        previousValues: { referenceSalePrice, saleCurrencyId, salePriceIncludesTax }, newValues: next });
    }
    const where = c.specificationId ? and(eq(specs.productId, row.id), eq(specs.id, c.specificationId)) : undefined;
    const [before] = where ? await tx.select().from(specs).where(where) : [];
    if (where && !before) conflict("La especificación ya no está disponible.");
    let after;
    if (c.action === "remove-specification") {
      if (!where) conflict("Especificación no válida.");
      await tx.delete(specs).where(where);
    } else {
      [after] = where ? await tx.update(specs).set({ ...c.input, updatedBy }).where(where).returning()
        : await tx.insert(specs).values({ ...c.input, productId: row.id, createdBy: actorId, updatedBy }).returning();
    }
    return record({ ...audit, action: A.PRODUCTS_SPECIFICATION,
      previousValues: { specification: before ? specification(before) : null },
      newValues: { specification: after ? specification(after) : null } });
  });
}
