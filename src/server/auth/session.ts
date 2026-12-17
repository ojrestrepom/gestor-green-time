import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "../db/schema";
import type { createAuthInstances } from "./auth.config";

export type SessionDb = NodePgDatabase<typeof schema>;
export type SessionAuth = ReturnType<typeof createAuthInstances>["auth"];
export const sessionLifetimeSeconds = 24 * 60 * 60;

export type SessionAccess =
  | { status: "UNAUTHENTICATED" }
  | { status: "DENIED" }
  | { status: "PASSWORD_CHANGE_REQUIRED"; userId: string; sessionId: string }
  | { status: "AUTHENTICATED"; userId: string; sessionId: string };

const { users, sessions } = schema;
export const credentialFields = {
  isActive: users.isActive,
  mustChangePassword: users.mustChangePassword,
  temporaryPasswordExpiresAt: users.temporaryPasswordExpiresAt,
};

export function credentialStatus(user: Pick<typeof users.$inferSelect, keyof typeof credentialFields>) {
  if (!user.isActive) return "DENIED";
  if (!user.mustChangePassword) return "AUTHENTICATED";
  const expires = user.temporaryPasswordExpiresAt?.getTime();
  return expires && Number.isFinite(expires) && expires > Date.now()
    ? "PASSWORD_CHANGE_REQUIRED" : "DENIED";
}

export function isSessionCurrent(created: Date, expires: Date) {
  const now = Date.now();
  return created.getTime() <= now && now < expires.getTime() &&
    now < created.getTime() + sessionLifetimeSeconds * 1000;
}

export async function getSessionAccess(
  db: SessionDb, auth: SessionAuth, headers: Headers,
): Promise<SessionAccess> {
  const result = await auth.api.getSession({ headers });
  if (!result) return { status: "UNAUTHENTICATED" };

  const { id: sessionId, userId } = result.session;
  const [row] = await db.select({
    ...credentialFields, created: sessions.createdAt, expires: sessions.expiresAt,
  }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));

  if (!row || !isSessionCurrent(row.created, row.expires)) {
    return { status: "UNAUTHENTICATED" };
  }
  const status = credentialStatus(row);
  if (status === "DENIED") return { status };
  return { status, userId, sessionId };
}
