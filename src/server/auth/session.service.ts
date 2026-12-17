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

export async function signOut(auth: SessionAuth, headers: Headers) {
  const result = await auth.api.signOut({ headers, returnHeaders: true });
  // Better Auth puede borrar la cookie aunque falle la eliminación en PostgreSQL.
  if (await auth.api.getSession({ headers: new Headers(headers) })) {
    throw new Error("No se pudo confirmar el cierre de sesión.");
  }
  return result.headers;
}
