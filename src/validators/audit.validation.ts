import { z } from "zod";
import {
  AUDIT_ACTIONS as A, auditEntityFor, isAuditAction, isAuditEntityType,
  type AuditAction, type AuditEntityType,
} from "../constants/audit.constants";
import { isPermissionCode, type PermissionCode } from "../constants/permissions";
import {
  emailSchema, firstNameSchema, jobTitleSchema, lastNameSchema, phoneSchema, uuidSchema,
} from "./common.validation";

const profile = z.strictObject({
  firstName: firstNameSchema, lastName: lastNameSchema, email: emailSchema.optional(),
  phone: phoneSchema.nullable().optional(), jobTitle: jobTitleSchema.nullable().optional(),
});
const user = profile.extend({ isActive: z.boolean() });
const role = z.strictObject({
  code: z.string().trim().min(1), name: z.string().trim().min(1),
  description: z.string().nullable().optional(),
});
const credentials = z.strictObject({
  mustChangePassword: z.boolean(),
  temporaryPasswordExpiresAt: z.union([z.date(), z.iso.datetime({ offset: true })])
    .transform(value => new Date(value).toISOString()).nullable(),
});
const active = z.strictObject({ isActive: z.literal(true) });
const inactive = z.strictObject({ isActive: z.literal(false) });
const assignments = z.strictObject({
  roleIds: z.array(uuidSchema.toLowerCase()).transform(ids => [...new Set(ids)].sort()),
});
const grants = z.strictObject({
  permissionCodes: z.array(z.custom<PermissionCode>(isPermissionCode))
    .transform(codes => [...new Set(codes)].sort()),
});
const revocation = z.strictObject({ revokedCount: z.int().nonnegative() });

const shapes = {
  [A.SYSTEM_ADMIN_CREATED]: user,
  [A.USERS_CREATED]: user,
  [A.USERS_UPDATED]: profile.partial(),
  [A.USERS_ACTIVATED]: active,
  [A.USERS_DEACTIVATED]: inactive,
  [A.USERS_ROLES_CHANGED]: assignments,
  [A.USERS_PASSWORD_RESET]: credentials,
  [A.USERS_PASSWORD_CHANGED]: credentials,
  [A.USERS_SESSIONS_REVOKED]: revocation,
  [A.ROLES_CREATED]: role.extend({ isActive: z.boolean() }),
  [A.ROLES_UPDATED]: role.partial(),
  [A.ROLES_ACTIVATED]: active,
  [A.ROLES_DEACTIVATED]: inactive,
  [A.ROLES_PERMISSIONS_CHANGED]: grants,
} satisfies Record<AuditAction, z.ZodObject>;

const envelope = z.strictObject({
  actorId: uuidSchema.nullable(),
  action: z.custom<AuditAction>(isAuditAction),
  entityType: z.custom<AuditEntityType>(isAuditEntityType),
  entityId: uuidSchema,
  previousValues: z.unknown(),
  newValues: z.unknown(),
});

type Values = Record<string, unknown>;
export type AuditInput = {
  actorId: string | null;
  entityId: string;
  entityType: AuditEntityType;
  action: AuditAction;
  previousValues: Values | null;
  newValues: Values;
};

function invalid(): never {
  // No propagar rutas, claves desconocidas ni datos de entrada al diagnóstico.
  throw new TypeError("Registro de auditoría inválido.");
}

function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) invalid();
  return result.data;
}

function validateValues(schema: z.ZodObject, source: unknown, select: boolean): Values {
  if (!source || typeof source !== "object" || Array.isArray(source)) invalid();
  const selected: Values = {};
  for (const key of Object.keys(schema.shape)) {
    if (!Object.hasOwn(source, key)) continue;
    const value = (source as Values)[key];
    if (value === undefined) invalid();
    if (Array.isArray(value) && Object.keys(value).length !== value.length) invalid();
    selected[key] = value;
  }
  if (!select && Object.keys(source).length !== Object.keys(selected).length) invalid();
  return parse(schema, selected);
}

function changes(before: Values, after: Values) {
  const previousValues: Values = {};
  const newValues: Values = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    // La ausencia de una columna no equivale a borrarla.
    if (!Object.hasOwn(before, key) || !Object.hasOwn(after, key)) invalid();
    if (JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
    previousValues[key] = before[key];
    newValues[key] = after[key];
  }
  return Object.keys(newValues).length ? { previousValues, newValues } : null;
}

function prepare(action: AuditAction, before: unknown, after: unknown, select: boolean) {
  if (!isAuditAction(action)) invalid();
  const schema = shapes[action];
  const newValues = validateValues(schema, after, select);
  switch (action) {
    case A.SYSTEM_ADMIN_CREATED:
    case A.USERS_CREATED:
    case A.ROLES_CREATED:
    case A.USERS_SESSIONS_REVOKED:
      if (before !== null) invalid();
      return { previousValues: null, newValues };
    case A.USERS_ACTIVATED:
    case A.ROLES_ACTIVATED:
      return { previousValues: validateValues(inactive, before, select), newValues };
    case A.USERS_DEACTIVATED:
    case A.ROLES_DEACTIVATED:
      return { previousValues: validateValues(active, before, select), newValues };
    case A.USERS_PASSWORD_CHANGED:
    case A.USERS_PASSWORD_RESET:
      return { previousValues: before === null ? null : validateValues(schema, before, select), newValues };
    default:
      return changes(validateValues(schema, before, select), newValues);
  }
}

// Solo para instantáneas confiables del servidor. La persistencia siempre revalida.
export function selectAuditValues(action: AuditAction, before: unknown, after: unknown) {
  return prepare(action, before, after, true);
}

export function validateAudit(input: AuditInput) {
  const { actorId, entityId, entityType, action, previousValues, newValues } = parse(envelope, input);
  if (entityType !== auditEntityFor(action) ||
      (actorId === null) !== (action === A.SYSTEM_ADMIN_CREATED)) invalid();
  const values = prepare(action, previousValues, newValues, false);
  return values && { actorId, entityId, entityType, action, ...values };
}
