import "server-only";

import { headers } from "next/headers";
import { db } from "../db";
import { getAccess } from "./auth";
import { createAuthorization, getEffectivePermissions } from "./authorization.service";

export {
  assertDelegablePermissions, hasEssentialAdminPermissions, type AuthorizedActor,
} from "./authorization.service";

export const {
  requireAuthenticatedUser, requirePermission, requireAllPermissions, requireAnyPermission,
} = createAuthorization(
  async () => getAccess(await headers()),
  userId => getEffectivePermissions(db, userId),
);
