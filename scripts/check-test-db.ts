import { withTestDatabase } from "./lib/test-db";

withTestDatabase(async (_, identity) => identity)
  .then(({ version, database, username, schema }) => {
    console.log(
      `PostgreSQL ${version} | Base: ${database} | Usuario: ${username} | Esquema: ${schema} | Seguridad verificada`,
    );
  })
  .catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
