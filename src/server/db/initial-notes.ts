import { z } from "zod";

// El borrador conserva las observaciones junto a la línea hasta crear la unidad física.
const notes = z.object({serialNotes:z.array(z.tuple([z.string(),z.string()])), position:z.int().nonnegative().optional()});
function initialMetadata(text:string|null) {
  if (text?.startsWith('{"serialNotes":')) {
    try {
      const parsed = notes.safeParse(JSON.parse(text));
      if (parsed.success) return parsed.data;
    } catch { /* Una observación libre no es una colección de series. */ }
  }
  return undefined;
}

export function serialNotes(text:string|null) {
  return new Map(initialMetadata(text)?.serialNotes);
}

export function initialPosition(text:string|null) {
  return initialMetadata(text)?.position ?? Number.MAX_SAFE_INTEGER;
}
