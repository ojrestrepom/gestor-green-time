import "server-only";

import { db } from "../db";
import { createAuthInstances } from "./auth.config";

export const { auth, provision } = createAuthInstances(db, process.env);
