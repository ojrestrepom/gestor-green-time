import { z } from "zod";

const databaseUrl = z.string().trim().refine((value) => {
  if (!/^postgres(?:ql)?:\/\//i.test(value) || !URL.canParse(value)) {
    return false;
  }
  return Boolean(new URL(value).hostname);
});

export class DatabaseConfigError extends Error {}

const authSecret = z.string().min(32).regex(/^\S+$/).refine((value) => {
  // Misma estimación de diversidad que Better Auth 1.7.30. No garantiza aleatoriedad.
  return value.length * Math.log2(new Set(value).size) >= 120;
});

const authUrl = z.string().trim().refine((value) => {
  if (!/^https?:\/\/[^/?#@*\\\s]+\/?$/i.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" || process.env.NODE_ENV !== "production";
});

export function getBetterAuthSecret(env: NodeJS.Dict<string> = process.env) {
  const result = authSecret.safeParse(env.BETTER_AUTH_SECRET);
  if (!result.success) {
    throw new Error("BETTER_AUTH_SECRET requiere al menos 32 caracteres aleatorios sin espacios.");
  }
  return result.data;
}

export function getBetterAuthUrl(env: NodeJS.Dict<string> = process.env) {
  const result = authUrl.safeParse(env.BETTER_AUTH_URL);
  if (!result.success) {
    throw new Error("BETTER_AUTH_URL requiere un origen HTTP o HTTPS. En producción exige HTTPS.");
  }
  return new URL(result.data).origin;
}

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
