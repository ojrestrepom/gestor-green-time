import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";
import { connection, targetOf } from "./src/server/deployment";
import { getDatabaseUrl } from "./src/server/env";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

if (targetOf(process.env) !== "DEV") throw new Error("Drizzle Kit solo admite DEV.");
const url = getDatabaseUrl();
connection(url, "DEV");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url },
});
