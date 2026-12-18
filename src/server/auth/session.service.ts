import { parseCookies, verifySignedCookieValue } from "better-call";
import { eq } from "drizzle-orm";
import { sessions, users } from "../db/schema";
import type { SessionAuth, SessionDb } from "./session";

export async function revokeSession(db: SessionDb, sessionId: string) {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export async function revokeUserSessions(db: SessionDb, userId: string) {
  await db.transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
    await tx.delete(sessions).where(eq(sessions.userId, userId));
  });
}

export async function presentedToken(auth: SessionAuth, headers: Headers) {
  const { authCookies, secret } = await auth.$context;
  const name = authCookies.sessionToken.name;
  const parts = (headers.get("cookie") ?? "").split(";").map(part => part.trim())
    .filter(part => part.split("=", 1)[0].trim() === name);
  if (parts.length !== 1 || !parts[0].startsWith(name + "=")) return null;
  const raw = parts[0].slice(name.length + 1);
  if (raw.length > 180) return null;
  let decoded;
  try { decoded = decodeURIComponent(raw); } catch { return null; }
  if (!/^[A-Za-z0-9_-]{32}\.[A-Za-z0-9+/]{43}=$/.test(decoded)) return null;
  const signed = await verifySignedCookieValue(decoded, secret);
  return signed ? signed.value : null;
}

export async function signOut(auth: SessionAuth, headers: Headers) {
  const { authCookies, secret } = await auth.$context;
  const value = parseCookies(headers.get("cookie") ?? "").get(authCookies.sessionToken.name);
  const signed = value && await verifySignedCookieValue(value, secret);
  const token = signed && signed.value;
  const result = await auth.api.signOut({ headers, returnHeaders: true });
  // Better Auth puede borrar la cookie aunque falle la eliminación en PostgreSQL.
  const { adapter } = await auth.$context;
  if (token && await adapter.findOne({
    model: "session", where: [{ field: "token", value: token }], select: ["id"],
  })) {
    throw new Error("No se pudo confirmar el cierre de sesión.");
  }
  return result.headers;
}
