import "server-only";

import { io } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/server/db";
import { sessionProfile } from "./auth";
import { authorizePage, privateRoutes, type PrivatePath } from "./page-access";
import { createAuthLimiter } from "./rate-limit";

export async function requirePrivatePage(path: PrivatePath) {
  await io();
  const incoming = await headers();
  await createAuthLimiter(db, process.env, "session").beforeRequest();
  const profile = await sessionProfile(new Headers(incoming));
  return authorizePage(path, profile, privateRoutes);
}
