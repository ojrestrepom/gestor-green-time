import "server-only";

import { db } from "../db";
import { createAuthInstances } from "./auth.config";

import { getSessionAccess } from "./session";
import { signOut as closeSession } from "./session.service";

const { auth, signIn } = createAuthInstances(db, process.env);

export { signIn };
export const getAccess = (headers: Headers) => getSessionAccess(db, auth, headers);
export const signOut = (headers: Headers) => closeSession(auth, headers);
