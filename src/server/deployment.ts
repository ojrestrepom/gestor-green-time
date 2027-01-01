import type { ClientBase } from "pg";
import { win32 } from "node:path";
import { getBetterAuthSecret, getBetterAuthUrl } from "./env";

type Env = NodeJS.Dict<string>;
export const productionRoot = "C:\\GreenTime\\storage\\product-files";
export const owner = "green_time_prod_owner";
export const runtime = "green_time_prod_app";
const identities = {
  DEV: ["green_time_dev", "green_time_app"],
  TEST: ["green_time_test", "green_time_test_app"],
  PROD: ["green_time", runtime],
} as const;
export type Target = keyof typeof identities;

function deny(): never {
  throw new Error("Destino, identidad o privilegios de Gestor Green Time no autorizados.");
}

export function targetOf(env: Env): Target {
  const testing = !!env.NODE_TEST_CONTEXT || env.GREEN_TIME_HTTP_TEST === "1";
  if (env.GREEN_TIME_HTTP_TEST && env.GREEN_TIME_HTTP_TEST !== "1") deny();
  const target = env.GREEN_TIME_ENV ?? (testing ? "TEST" : "DEV");
  if (target !== "DEV" && target !== "TEST" && target !== "PROD") deny();
  if (testing !== (target === "TEST") || (target === "PROD" && env.NODE_ENV !== "production")) deny();
  return target;
}

export function storageLocation(target: Target, base: string) {
  const path = win32.resolve(base).toLowerCase();
  const expected = productionRoot.toLowerCase();
  if (target === "PROD") {
    if (base.toLowerCase() !== expected) deny();
    return productionRoot;
  }
  if (path === expected || path.startsWith(expected + "\\")) deny();
  return target;
}

export function checkProduction(env: Env) {
  if (targetOf(env) !== "PROD" || env.BETTER_AUTH_SECRETS) deny();
  storageLocation("PROD", env.GREEN_TIME_STORAGE_ROOT ?? "");
  const origin = getBetterAuthUrl(env);
  if (!origin.startsWith("https://") || origin !== env.BETTER_AUTH_URL ||
      new URL(origin).username || new URL(origin).password) deny();
  getBetterAuthSecret(env);
}

export function connection(value: string, target: Target, maintenance = false) {
  try {
    const url = new URL(value);
    const [database, user] = identities[target];
    const username = maintenance ? owner : user;
    const host = target === "PROD" ? "127.0.0.1" : "localhost";
    if ((maintenance && target !== "PROD") || !/^postgres(ql)?:\/\//.test(value) ||
      /[?#\s\\]/.test(value) || !url.password || url.username !== username ||
      !value.endsWith("@" + host + ":5432/" + database) || url.hostname !== host ||
      url.port !== "5432" || url.pathname !== "/" + database) deny();
    return { host, port: 5432, database, user: username, password: decodeURIComponent(url.password),
      options: "-c search_path=public", connectionTimeoutMillis: 5000 };
  } catch { return deny(); }
}

export function verifyIdentity(target: Target, row: Record<string, unknown>, maintenance = false) {
  const [database, user] = identities[target];
  const role = maintenance ? owner : user;
  if ((maintenance && target !== "PROD") || row.database !== database || row.username !== role || row.session_user !== role ||
      row.schema !== "public" || row.search_path !== "public" || !row.local ||
      (target === "PROD" && (row.ipv4 !== true || row.safe !== true || row.owns !== maintenance))) deny();
}

export const identityQuery = `select current_database() as database, current_user as username,
  session_user, current_schema() as schema, current_setting('search_path') as search_path,
  inet_server_port() = 5432 and inet_server_addr() in ('127.0.0.1','::1')
    and inet_client_addr() in ('127.0.0.1','::1') as local,
  inet_server_addr() = '127.0.0.1' and inet_client_addr() = '127.0.0.1' as ipv4,
  d.datdba = r.oid as owns,
  not (rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls)
    and not exists(select from pg_auth_members where member = r.oid)
    and pg_get_userbyid(d.datdba) = 'green_time_prod_owner' as safe
  from pg_roles r join pg_database d on d.datname = current_database() where r.rolname = current_user`;

// Las letras describen SELECT, INSERT, UPDATE y DELETE respectivamente.
export const grants: Record<string, string> = {
  inventory_movements: "si", inventory_initializations: "si", inventory_movement_units: "si",
  inventory_movement_costs: "si", inventory_valuation_events: "si",
  inventory_balances: "siu", inventory_units: "siu", inventory_serial_numbers: "siu", inventory_valuations: "siu",
  inventory_documents: "siud", inventory_lines: "siud", inventory_line_units: "siud", inventory_entry_costs: "siud",
  permissions: "s", audit_logs: "si", product_codes: "si",
  users: "siu", accounts: "siu", roles: "siu", products: "siu", product_boms: "siu",
  units_of_measure: "siu", currencies: "siu", warehouses: "siu", warehouse_locations: "siu",
  product_categories: "siu", supplier_categories: "siu", expense_categories: "siu",
  user_roles: "sid", role_permissions: "sid", sessions: "siud", verifications: "siud",
  rate_limits: "siud", product_specifications: "siud", product_files: "siud", product_bom_items: "siud",
};

export async function verifyConnection(client: ClientBase, target: Target, maintenance = false) {
  verifyIdentity(target, (await client.query(identityQuery)).rows[0], maintenance);
  if (target !== "PROD" || maintenance) return;
  await verifyGrants(client);
}

export async function verifyGrants(client: ClientBase) {
  const result = await client.query(`select
    not has_database_privilege(current_database(), 'CREATE,TEMP')
    and not exists (select from pg_namespace where has_schema_privilege(oid, 'CREATE'))
    and not has_schema_privilege('drizzle', 'USAGE')
    and (select count(*) = 4 and bool_and(relname in ('product_code_seq','inventory_ini_seq','inventory_aju_seq','inventory_tra_seq')
      and has_sequence_privilege(oid,'USAGE') and not has_sequence_privilege(oid,'SELECT,UPDATE'))
      from pg_class where relnamespace = 'public'::regnamespace and relkind = 'S')
    and not exists (select from pg_class where relnamespace = 'public'::regnamespace
      and pg_get_userbyid(relowner) <> 'green_time_prod_owner') as safe`);
  if (!result.rows[0]?.safe) deny();
  const tables = await client.query(`select relname,
    concat(case when has_table_privilege(oid,'SELECT') then 's' end,
      case when has_table_privilege(oid,'INSERT') then 'i' end,
      case when has_table_privilege(oid,'UPDATE') then 'u' end,
      case when has_table_privilege(oid,'DELETE') then 'd' end) as rights,
    has_table_privilege(oid,'TRUNCATE,TRIGGER,REFERENCES,MAINTAIN') or
    has_any_column_privilege(oid,'REFERENCES') or exists
      (select from pg_attribute a where a.attrelid = pg_class.oid and a.attacl is not null) as extra
    from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p')`);
  if (tables.rows.length !== Object.keys(grants).length ||
      tables.rows.some(r => r.extra || grants[r.relname] !== r.rights)) deny();
}
