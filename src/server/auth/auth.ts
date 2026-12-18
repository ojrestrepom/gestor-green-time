import "server-only";

import { eq } from "drizzle-orm";
import { sessions, users } from "../db/schema";
import { getEffectivePermissions } from "./authorization.service";
import { db } from "../db";
import { createAuthInstances } from "./auth.config";

import { appendAuthCookies, publicSession } from "./auth-http";
import { getSessionAccess, isSessionCurrent } from "./session";
import { presentedToken, signOut as closeSession } from "./session.service";

let instances: ReturnType<typeof createAuthInstances> | undefined;
function runtime() {
  return instances ??= createAuthInstances(db, process.env);
}

export const signIn = (input: import("../../validators/auth.validation").SignInInput) => runtime().signIn(input);
export const getAccess = (headers: Headers) => getSessionAccess(db, runtime().auth, headers);
export const signOut = (headers: Headers) => closeSession(runtime().auth, headers);

export const readSignedToken = (headers: Headers) => presentedToken(runtime().auth, headers);

export async function sessionProfile(headers: Headers) {
  const access = await getAccess(headers);
  if (access.status !== "AUTHENTICATED") return publicSession(access);
  const [user] = await db.select({
    id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email,
  }).from(users).where(eq(users.id, access.userId));
  const permissions = await getEffectivePermissions(db, access.userId);
  const current = await getAccess(headers);
  if (current.status !== "AUTHENTICATED") return publicSession(current);
  if (!user || current.userId !== user.id || current.sessionId !== access.sessionId) {
    return { status: "UNAUTHENTICATED" as const };
  }
  return publicSession(current, user, permissions);
}

// La vía excepcional no consulta perfiles, cuentas ni permisos.
export async function revokePresentedToken(token: string) {
  return db.transaction(async tx => {
    const match = eq(sessions.token, token);
    const [row] = await tx.select({ created: sessions.createdAt, expires: sessions.expiresAt })
      .from(sessions).where(match).for("update");
    if (!row || !isSessionCurrent(row.created, row.expires)) return false;
    const deleted = await tx.delete(sessions).where(match).returning({ id: sessions.id });
    if (deleted.length !== 1 || await tx.$count(sessions, match)) throw new Error("Revocación no confirmada.");
    return true;
  });
}

export async function attachCookies(response: Response, headers: Headers) {
  const { authCookies } = await runtime().auth.$context;
  const names = [authCookies.sessionToken, authCookies.sessionData, authCookies.dontRememberToken]
    .map(cookie => cookie.name);
  return appendAuthCookies(response, headers, names);
}

export async function clearedResponse(response: Response) {
  // Sin token, el endpoint oficial solo genera las expiraciones configuradas.
  const result = await runtime().auth.api.signOut({ headers: new Headers(), returnHeaders: true });
  return attachCookies(response, result.headers);
}
