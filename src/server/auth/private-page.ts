import "server-only";

import { io } from "next/cache";
import { notFound } from "next/navigation";
import type { PermissionCode } from "@/constants/permissions";
import { headers } from "next/headers";
import { db } from "@/server/db";
import { sessionProfile } from "./auth";
import { authorizePage, privateRoutes, type PrivatePath } from "./page-access";
import { createAuthLimiter } from "./rate-limit";

export async function requirePrivatePage(path: PrivatePath, additional?: PermissionCode) {
  await io();
  const incoming = await headers();
  await createAuthLimiter(db, process.env, "session").beforeRequest();
  const profile = await sessionProfile(new Headers(incoming));
  const result = authorizePage(path, profile, privateRoutes);
  if (additional && (profile.status !== "AUTHENTICATED" || !profile.permissions.includes(additional))) notFound();
  return result;
}
