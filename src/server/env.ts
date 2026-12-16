import { z } from "zod";

const databaseUrl = z.string().trim().refine((value) => {
  if (!/^postgres(?:ql)?:\/\//i.test(value) || !URL.canParse(value)) {
    return false;
  }
  return Boolean(new URL(value).hostname);
});

export class DatabaseConfigError extends Error {}

export function getDatabaseUrl() {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new DatabaseConfigError("Falta DATABASE_URL. Configúrela en .env.local.");
  }
  const result = databaseUrl.safeParse(process.env.DATABASE_URL);
  if (!result.success) {
    throw new DatabaseConfigError("DATABASE_URL debe ser una URL válida de PostgreSQL con host.");
  }
  return result.data;
}
