import { parseEnv } from "node:util";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../src/constants/audit.constants";
import { SYSTEM_ADMIN } from "../src/constants/permissions";
import { counterKey } from "../src/server/auth/rate-limit";
import { readLocalEnvironment, withLocalDatabase } from "./lib/local-db";
import { localOrigin, verifyAuth } from "./lib/auth-verification";

async function prepare() {
  const contents = readLocalEnvironment("DEV");
  const env = parseEnv(contents);
  const origin = localOrigin(env, process.env);
  const key = counterKey(env, "session", "global");

  // Dos lecturas independientes. No mantener una conexión durante la entrada interactiva.
  const inspect = () => withLocalDatabase("DEV", async client => {
    await client.query("begin read only");
    try {
      const result = await client.query<{
        id: string; email: string; count: number; deadline: string;
      }>(`
        select u.id, u.email, coalesce(l.count, 0) as count, coalesce(l.last_request, 0) as deadline
        from users u
        join audit_logs a on a.entity_id = u.id::text and a.entity_type = $1
          and a.action = $2 and a.actor_id is null
        join user_roles ur on ur.user_id = u.id
        join roles r on r.id = ur.role_id and r.code = $3 and r.is_system and r.is_active
        left join rate_limits l on l.key = $4
        where u.is_active and not u.must_change_password
          and inet_server_port() = 5432 and inet_server_addr() in ('127.0.0.1','::1')
          and inet_client_addr() in ('127.0.0.1','::1')
      `, [AUDIT_ENTITY_TYPES.USER, AUDIT_ACTIONS.SYSTEM_ADMIN_CREATED, SYSTEM_ADMIN.code, key]);
      if (result.rowCount !== 1) throw new Error();
      return result.rows[0];
    } finally {
      await client.query("rollback");
    }
  }, contents);

  const before = await inspect();
  return {
    origin,
    async confirm() {
      const after = await inspect();
      const expected = after.deadline === before.deadline ? before.count + 1 : 1;
      if (after.id !== before.id || after.email !== before.email || after.count !== expected ||
          Number(after.deadline) < Number(before.deadline)) throw new Error();
      return { id: after.id, email: after.email };
    },
  };
}

verifyAuth(process.argv.slice(2), process.stdin, process.stdout, prepare).then(code => {
  process.exitCode = code;
}).catch(() => {
  console.error("Validación interrumpida. Compruebe el estado persistido.");
  process.exitCode = 1;
});
