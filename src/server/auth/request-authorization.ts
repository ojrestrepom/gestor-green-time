import "server-only";
import { createAuthInstances } from "./auth.config";
import { createAuthorization, getEffectivePermissions } from "./authorization.service";
import { getSessionAccess, type SessionDb } from "./session";

export function authorization(db: SessionDb, headers: Headers) {
  const { auth } = createAuthInstances(db, process.env);
  return createAuthorization(
    () => getSessionAccess(db, auth, new Headers(headers)),
    id => getEffectivePermissions(db, id),
  );
}
