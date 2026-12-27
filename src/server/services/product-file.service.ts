import "server-only";
import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";
import { AUDIT_ACTIONS as A } from "@/constants/audit.constants";
import { PERMISSIONS as P } from "@/constants/permissions";
import type { InformationCommand } from "@/validators/product-information.validation";
import { productRequestLimit } from "../auth/rate-limit";
import { authorization } from "../auth/request-authorization";
import type { SessionDb } from "../auth/session";
import { productFiles as files, products } from "../db/schema";
import { AppError } from "../errors/app-error";
import { readStored, removeStored, stageFile, storageRoot } from "../storage/product-files";
import { recordAudit } from "./audit.service";
import { productWrite } from "./product.service";

type FileCommand = Extract<InformationCommand, { action: "primary" | "remove-file" }>;
const permission = P.PRODUCTS_MANAGE_FILES;
const idSchema = z.uuid().toLowerCase();

function missing(): never {
  throw new AppError("El archivo o la referencia no está disponible.", 404, "NOT_FOUND");
}

function evidence({ id, mediaType, sizeBytes, isPrimary }: typeof files.$inferSelect) {
  return { file: { id, mediaType, sizeBytes, isPrimary } };
}

async function lockProduct(tx: SessionDb, id: string) {
  const [row] = await tx.select({ id: products.id }).from(products).where(eq(products.id, id)).for("update");
  if (!row) missing();
}

function reconcile() {
  console.warn("Comprobar archivos de productos pendientes de conciliación.");
}

export async function uploadFile(db: SessionDb, request: Request) {
  const id = idSchema.parse(new URL(request.url).searchParams.get("productId"));
  await productRequestLimit(process.env, "upload").check(db);
  const actor = await authorization(db, request.headers).requireAllPermissions([P.PRODUCTS_READ, permission]);
  if (!await db.$count(products, eq(products.id, id))) missing();
  const root = await storageRoot(db);
  const staged = await stageFile(root, request);
  let promoted = false;
  try {
    return await productWrite(db, request.headers, permission, async (tx, actorId) => {
      if (actorId !== actor.userId) throw new AppError("La sesión cambió.", 403, "FORBIDDEN");
      await lockProduct(tx, id);
      const [row] = await tx.insert(files).values({ ...staged.values, productId: id,
        createdBy: actorId, updatedBy: actorId }).returning();
      await recordAudit(tx, { actorId, entityId: id, entityType: "product", action: A.PRODUCTS_FILE,
        previousValues: { file: null }, newValues: evidence(row) });
      await staged.promote();
      promoted = true;
      await staged.discard();
      return { id: row.id };
    });
  } catch (error) {
    if (promoted) {
      try {
        const key = staged.values.storageKey;
        if (!await db.$count(files, eq(files.storageKey, key))) await removeStored(root, key);
      } catch { reconcile(); }
    }
    throw error;
  } finally {
    await staged.discard().catch(reconcile);
  }
}

export async function changeFile(db: SessionDb, headers: Headers, c: FileCommand) {
  const key = await productWrite(db, headers, permission, async (tx, actorId) => {
    await lockProduct(tx, c.id);
    const where = and(eq(files.productId, c.id), eq(files.id, c.fileId));
    const [row] = await tx.select().from(files).where(where);
    if (!row) missing();
    const audit = { actorId, entityId: c.id, entityType: "product" as const };
    if (c.action === "remove-file") {
      await tx.delete(files).where(where);
      await recordAudit(tx, { ...audit, action: A.PRODUCTS_FILE, previousValues: evidence(row), newValues: { file: null } });
      return row.storageKey;
    }
    if (row.kind !== "IMAGE" || row.isPrimary) throw new AppError("Elige otra imagen.", 409, "CONFLICT");
    const [previous] = await tx.update(files).set({ isPrimary: false, updatedBy: actorId })
      .where(and(eq(files.productId, c.id), eq(files.isPrimary, true))).returning({ id: files.id });
    await tx.update(files).set({ isPrimary: true, updatedBy: actorId }).where(where);
    await recordAudit(tx, { ...audit, action: A.PRODUCTS_PRIMARY,
      previousValues: { imageId: previous?.id ?? null }, newValues: { imageId: row.id } });
    return null;
  });
  if (key) {
    try { await removeStored(await storageRoot(db), key); } catch { reconcile(); }
  }
}

export async function serveFile(db: SessionDb, request: Request, fileId: string) {
  const params = new URL(request.url).searchParams;
  const productId = idSchema.parse(params.get("productId"));
  const id = idSchema.parse(fileId);
  await productRequestLimit(process.env, "list").check(db);
  await authorization(db, request.headers).requirePermission(P.PRODUCTS_READ);
  const [row] = await db.select().from(files).where(and(eq(files.productId, productId), eq(files.id, id)));
  if (!row) missing();
  const root = await storageRoot(db);
  const bytes = await readStored(root, row.storageKey, row.sizeBytes).catch(missing);
  const thumbnail = params.has("thumbnail") && row.kind === "IMAGE";
  const attachment = params.has("download") || row.kind === "DOCUMENT";
  const name = encodeURIComponent(row.originalName).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16));
  const content = thumbnail ? await sharp(bytes, { limitInputPixels: 40000000 }).rotate().resize(112, 112).webp().toBuffer() : bytes;
  return new Response(new Uint8Array(content), { headers: {
    "Content-Type": thumbnail ? "image/webp" : row.mediaType,
    "Content-Disposition": attachment ? "attachment; filename*=UTF-8''" + name : "inline",
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
