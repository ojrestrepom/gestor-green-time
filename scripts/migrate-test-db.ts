import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { withTestDatabase } from "./lib/test-db";

withTestDatabase(async (client) => {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
})
  .then(() => console.log("Migraciones de TEST al día."))
  .catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
