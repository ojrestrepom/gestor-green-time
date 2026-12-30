import "server-only";
import { randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, readFile, realpath, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { storageLocation, targetOf } from "../deployment";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import type { SessionDb } from "../auth/session";
import { AppError } from "../errors/app-error";

const formats = new Map([
  ["image/jpeg", ["jpg", "jpeg"]], ["image/png", ["png"]], ["image/webp", ["webp"]],
  ["application/pdf", ["pdf"]],
]);

function invalid(message = "El contenido no corresponde al formato indicado o el archivo está dañado."): never {
  throw new AppError(message, 400, "VALIDATION_ERROR");
}

function outsideProject(path: string, project: string) {
  const diff = relative(project, path);
  return isAbsolute(diff) || diff === ".." || diff.startsWith(".." + sep);
}

export async function storageRoot(db: SessionDb, env: NodeJS.Dict<string> = process.env) {
  const target = targetOf(env);
  const test = target === "TEST";
  const [identity] = (await db.execute(sql`select current_database() as db, current_user as username`)).rows;
  if (target === "PROD") {
    if (identity.db !== "green_time" || identity.username !== "green_time_prod_app") throw new Error("Destino operativo no autorizado.");
  } else if (identity.db !== (test ? "green_time_test" : "green_time_dev") ||
      identity.username !== (test ? "green_time_test_app" : "green_time_app")) throw new Error("Destino de archivos no autorizado.");
  const base = env.GREEN_TIME_STORAGE_ROOT ?? (target === "PROD" ? "" : join(homedir(), ".gestor-green-time", "product-files"));
  const project = await realpath(process.cwd());
  const root = resolve(base, storageLocation(target, base));
  if (!isAbsolute(base) || !outsideProject(root, project)) throw new Error("Raíz de archivos no permitida.");
  if (target !== "PROD") await mkdir(root, { recursive: true, mode: 0o700 });
  const info = await lstat(root);
  if (!info.isDirectory() || info.isSymbolicLink() || relative(root, await realpath(root)) !== "") {
    throw new Error("La raíz privada no admite enlaces.");
  }
  return root;
}

function pathFor(root: string, key: string) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key)) {
    throw new Error("Identificador físico no válido.");
  }
  return join(root, key);
}

export async function readStored(root: string, key: string, size: number) {
  const path = pathFor(root, key);
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size !== size || info.nlink !== 1) throw new Error("Archivo no disponible.");
  return readFile(path);
}

export async function removeStored(root: string, key: string) {
  await unlink(pathFor(root, key));
}

async function validate(path: string, mediaType: string) {
  const bytes = await readFile(path);
  if (mediaType === "application/pdf") {
    const tail = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(bytes.subarray(-2048).toString("latin1"));
    const offset = Number(tail?.[1]);
    if (!/^%PDF-(1\.[0-7]|2\.0)[\r\n]/.test(bytes.subarray(0, 12).toString("latin1")) ||
        !Number.isSafeInteger(offset) || offset < 9 || offset >= bytes.length ||
        !/^(xref\s|\d+\s+\d+\s+obj\s)/.test(bytes.subarray(offset, offset + 80).toString("latin1")) ||
        !bytes.includes("endobj")) invalid();
    return;
  }
  try {
    const image = sharp(bytes, { limitInputPixels: 40000000, failOn: "warning" });
    const metadata = await image.metadata();
    if ("image/" + metadata.format !== mediaType || (metadata.pages ?? 1) * metadata.width * metadata.height > 40000000) invalid();
    await image.resize(128, 128, { fit: "inside" }).raw().toBuffer();
  } catch {
    invalid();
  }
}

export async function stageFile(root: string, request: Request) {
  const mediaType = request.headers.get("content-type")?.toLowerCase() ?? "";
  let originalName: string;
  try {
    originalName = decodeURIComponent(request.headers.get("x-file-name") ?? "");
  } catch {
    invalid("Nombre de archivo no válido.");
  }
  const ext = originalName.split(".").pop()?.toLowerCase();
  if (!request.body || !originalName.includes(".") || !ext || !formats.get(mediaType)?.includes(ext) ||
      originalName.length > 255 || /[\\/:\p{C}]/u.test(originalName)) {
    invalid("Selecciona un archivo JPEG, PNG, WebP o PDF con nombre y formato válidos.");
  }
  const kind = mediaType === "application/pdf" ? "DOCUMENT" : "IMAGE";
  const mb = kind === "DOCUMENT" ? 25 : 10;
  const max = mb * 1024 * 1024;
  const tooLarge = new AppError(`El archivo supera el límite de ${mb} MB.`, 413, "PAYLOAD_TOO_LARGE");
  const length = request.headers.get("content-length");
  if (length && Number(length) > max) throw tooLarge;
  const storageKey = randomUUID();
  const target = pathFor(root, storageKey);
  const temp = target + ".part";
  const file = await open(temp, "wx", 0o600);
  const reader = request.body.getReader();
  let sizeBytes = 0;
  try {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sizeBytes += value.byteLength;
        if (sizeBytes > max) throw tooLarge;
        await file.writeFile(value);
      }
      if (!sizeBytes || (length !== null && sizeBytes !== Number(length))) invalid();
    } finally {
      await file.close();
      reader.releaseLock();
    }
    await validate(temp, mediaType);
    let discarded = false;
    return {
      values: { kind, originalName, storageKey, mediaType, sizeBytes },
      promote: () => link(temp, target),
      discard: async () => {
        if (!discarded) await unlink(temp);
        discarded = true;
      },
    };
  } catch (error) {
    await request.body.cancel().catch(() => {});
    await unlink(temp).catch(() => console.warn("Revisar temporales de archivos privados."));
    throw error;
  }
}
