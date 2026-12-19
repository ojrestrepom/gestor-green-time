import { z } from "zod";
import { isPermissionCode, permissionCatalog, type PermissionCode } from "../constants/permissions";
import { uuidSchema } from "./common.validation";

const roleId = uuidSchema.toLowerCase();
const profile = {
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).nullable().transform(value => value || null),
};
const permissionCodes = z.array(z.custom<PermissionCode>(isPermissionCode))
  .max(permissionCatalog.length).refine(values => new Set(values).size === values.length);

export const roleCommandSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("list"), search: z.string().trim().max(254),
    status: z.enum(["all", "active", "inactive"]), page: z.number().int().positive(),
  }),
  z.strictObject({
    action: z.literal("create"), code: z.string().trim().max(64).toUpperCase().regex(/^[A-Z][A-Z0-9_]*$/),
    ...profile, permissionCodes,
  }),
  z.strictObject({ action: z.literal("update"), roleId, ...profile }),
  z.strictObject({ action: z.literal("status"), roleId, active: z.boolean() }),
  z.strictObject({ action: z.literal("permissions"), roleId, permissionCodes }),
]);

export type RoleCommand = z.infer<typeof roleCommandSchema>;
