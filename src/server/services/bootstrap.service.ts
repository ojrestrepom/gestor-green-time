import "server-only";

import { and, eq, getTableColumns, getTableName, sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { NodePgTransaction } from "drizzle-orm/node-postgres";
import { verifyLocalIdentity, type Identity } from "../../../scripts/lib/local-db";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../../constants/audit.constants";
import { ERROR_STATUS } from "../../constants/error.constants";
import { permissionCatalog, SYSTEM_ADMIN } from "../../constants/permissions";
import { bootstrapAdminSchema, type BootstrapAdminInput } from "../../validators/bootstrap.validation";
import { provisionUser } from "../auth/auth.config";
import { getEffectivePermissions } from "../auth/authorization.service";
import { consistentCredentialIds } from "../auth/credentials";
import type { SessionDb } from "../auth/session";
import { acquireAdministrationLock } from "../db/administration-lock";
import * as schema from "../db/schema";
import { getBetterAuthSecret, getBetterAuthUrl } from "../env";
import { checkProduction, identityQuery, verifyIdentity, type Target } from "../deployment";
import { AppError } from "../errors/app-error";
import { handleValidationError } from "../errors/validation-error";
import { recordAudit } from "./audit.service";

const { users, accounts, sessions, userRoles, verifications, auditLogs, permissions, roles, rolePermissions } = schema;
const codes = permissionCatalog.map(p => p.code);

export type BootstrapAdminResult = {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  roleId: string;
};

function deny(): never {
  throw new AppError("No se cumplen las condiciones de inicialización.", ERROR_STATUS.CONFLICT, "CONFLICT");
}

async function verifyEnvironment(db: SessionDb, env: NodeJS.Dict<string>, target: Target) {
  if (target === "PROD") {
    if (process.env.NODE_TEST_CONTEXT || process.env.GREEN_TIME_HTTP_TEST || process.env.NODE_ENV !== "production") deny();
    checkProduction(env);
    verifyIdentity("PROD", (await db.execute(sql.raw(identityQuery))).rows[0], true);
    return;
  }
  if (process.env.NODE_ENV === "production" || process.env.BETTER_AUTH_SECRETS ||
      (target === "TEST") !== Boolean(process.env.NODE_TEST_CONTEXT)) deny();
  getBetterAuthUrl(env);
  getBetterAuthSecret(env);
  const result = await db.execute<Identity & { local: boolean }>(sql`
    select current_database() as database, current_user as username, session_user,
           current_schema() as schema, current_setting('search_path') as search_path,
           current_setting('server_version') as version,
           inet_server_port() = 5432 and inet_server_addr() in ('127.0.0.1', '::1')
             and inet_client_addr() in ('127.0.0.1', '::1') as local
  `);
  verifyLocalIdentity(target, result.rows[0]);
  if (!result.rows[0].local) deny();
}

export async function verifySchema(db: SessionDb) {
  const expected = readMigrationFiles({ migrationsFolder: "./drizzle" });
  const history = await db.execute(sql`select hash, created_at from drizzle.__drizzle_migrations order by id`);
  if (!expected.length || expected.length !== history.rows.length || expected.some((m, i) =>
    m.hash !== history.rows[i].hash || m.folderMillis !== Number(history.rows[i].created_at))) deny();

  const fields = await db.execute(sql`
    select table_name, column_name, is_nullable from information_schema.columns where table_schema = 'public'
  `);
  const available = new Set(fields.rows.map(r => [r.table_name, r.column_name, r.is_nullable].join(".")));
  for (const table of Object.values(schema)) {
    for (const column of Object.values(getTableColumns(table))) {
      if (!available.has([getTableName(table), column.name, column.notNull ? "NO" : "YES"].join("."))) deny();
    }
  }
  const constraints = await db.execute(sql`
    select count(*) filter (where contype = 'p') as pk, count(*) filter (where contype = 'f') as fk,
           count(*) filter (where contype = 'u') as uq, count(*) filter (where contype = 'c') as checks,
           (select count(*) from pg_indexes where schemaname = 'public') as indexes
    from pg_constraint where connamespace = 'public'::regnamespace and convalidated
  `);
  const row = constraints.rows[0];
  if ([row.pk, row.fk, row.uq, row.checks, row.indexes].join() !== "36,88,23,45,97") deny();
  const guards = await db.execute(sql`
    select (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'S'
      and relname in ('product_code_seq','inventory_ini_seq','inventory_aju_seq','inventory_tra_seq')) as sequences,
      (select count(*) from pg_trigger t join pg_class c on t.tgrelid = c.oid
       where c.relnamespace = 'public'::regnamespace and t.tgenabled = 'O' and not t.tgisinternal
       and t.tgname in ('inv_document','inv_lines','inv_line_units','inv_entry_costs','inv_initializations',
         'inv_movements','inv_master_products','inv_master_units_of_measure','inv_master_currencies',
         'inv_master_warehouses','inv_master_warehouse_locations','inv_serial','inv_unit')) as guards
  `);
  if (Number(guards.rows[0].sequences) !== 4 || Number(guards.rows[0].guards) !== 13) deny();
}

type PreflightStage = "ADMIN-IDENTITY" | "ADMIN-SCHEMA" | "ADMIN-ACCOUNTS" | "ADMIN-AUDIT" |
  "ADMIN-ROLE" | "ADMIN-CATALOG" | "ADMIN-GRANTS";
type Progress = (stage: PreflightStage) => void;

async function checkAvailability(db: SessionDb, mark?: Progress) {
  mark?.("ADMIN-SCHEMA");
  await verifySchema(db);
  mark?.("ADMIN-ACCOUNTS");
  for (const table of [users, accounts, sessions, userRoles, verifications]) {
    if (await db.$count(table)) deny();
  }
  mark?.("ADMIN-AUDIT");
  if (await db.$count(auditLogs, eq(auditLogs.action, AUDIT_ACTIONS.SYSTEM_ADMIN_CREATED))) deny();
  mark?.("ADMIN-ROLE");
  const [role] = await db.select().from(roles).where(eq(roles.code, SYSTEM_ADMIN.code));
  if (!role?.isActive || !role.isSystem) deny();
  mark?.("ADMIN-CATALOG");
  const catalog = await db.select().from(permissions);
  for (const entry of permissionCatalog) {
    const stored = catalog.find(p => p.code === entry.code);
    if (!stored || stored.name !== entry.name || stored.module !== entry.module ||
        stored.description !== entry.description) deny();
  }
  mark?.("ADMIN-GRANTS");
  const grants = await db.select().from(rolePermissions).where(eq(rolePermissions.roleId, role.id));
  if (!codes.every(code => grants.some(g => g.permissionCode === code))) deny();
  return role.id;
}

export async function checkBootstrapAvailability(
  db: SessionDb, env: NodeJS.Dict<string>, target: "DEV" | "PROD" = "DEV", mark?: Progress,
) {
  mark?.("ADMIN-IDENTITY");
  await verifyEnvironment(db, env, target);
  await checkAvailability(db, mark);
}

export async function bootstrapAdmin(
  db: SessionDb, env: NodeJS.Dict<string>, target: Target, input: BootstrapAdminInput,
): Promise<BootstrapAdminResult> {
  if (db instanceof NodePgTransaction) throw new TypeError("Se requiere una conexión raíz.");
  const parsed = bootstrapAdminSchema.safeParse(input);
  if (!parsed.success) throw handleValidationError(parsed.error);
  const { password, ...profile } = parsed.data;

  const result = await db.transaction(async tx => {
    await verifyEnvironment(tx, env, target);
    await acquireAdministrationLock(tx);
    const roleId = await checkAvailability(tx);
    const { id } = await provisionUser(tx, profile, password, env);
    await tx.insert(userRoles).values({ userId: id, roleId, assignedBy: null });
    const updated = await tx.update(users).set({
      isActive: true, mustChangePassword: false, temporaryPasswordExpiresAt: null,
      emailVerified: false, lastLoginAt: null, createdBy: null, updatedBy: null,
    }).where(and(eq(users.id, id), eq(users.isActive, false))).returning({ id: users.id });
    if (updated.length !== 1 || updated[0].id !== id) deny();

    const [user] = await tx.select().from(users).where(eq(users.id, id));
    const assignments = await tx.select().from(userRoles).where(eq(userRoles.userId, id));
    if (!user?.isActive || user.mustChangePassword || user.temporaryPasswordExpiresAt || user.emailVerified ||
        user.lastLoginAt || user.createdBy || user.updatedBy || user.email !== profile.email ||
        user.firstName !== profile.firstName || user.lastName !== profile.lastName ||
        user.phone !== (profile.phone ?? null) || user.jobTitle !== (profile.jobTitle ?? null) ||
        assignments.length !== 1 || assignments[0].roleId !== roleId || assignments[0].assignedBy ||
        await tx.$count(accounts) !== 1 || await tx.$count(sessions) ||
        !(await consistentCredentialIds(tx, [id], true)).has(id)) deny();
    const effective = await getEffectivePermissions(tx, id);
    if (effective.length !== codes.length || !codes.every(code => effective.includes(code))) deny();

    const { firstName, lastName, email, isActive } = user;
    const evidence = await recordAudit(tx, {
      actorId: null, entityId: id, entityType: AUDIT_ENTITY_TYPES.USER,
      action: AUDIT_ACTIONS.SYSTEM_ADMIN_CREATED, previousValues: null,
      newValues: { firstName, lastName, email, isActive },
    });
    if (!evidence.recorded || !evidence.id ||
        await tx.$count(auditLogs, eq(auditLogs.action, AUDIT_ACTIONS.SYSTEM_ADMIN_CREATED)) !== 1) deny();
    return { userId: id, firstName, lastName, email, roleId };
  }, { isolationLevel: "read committed" });
  return result;
}
