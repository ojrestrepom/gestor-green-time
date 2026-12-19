import { z } from "zod";
import {
  emailSchema, firstNameSchema, jobTitleSchema, lastNameSchema, phoneSchema, uuidSchema,
} from "./common.validation";

export const provisionIdentitySchema = z.strictObject({
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  email: emailSchema,
  phone: phoneSchema.optional(),
  jobTitle: jobTitleSchema.optional(),
});

export type ProvisionUserInput = z.input<typeof provisionIdentitySchema>;

export const provisionUserSchema = provisionIdentitySchema.transform(profile => ({
  ...profile, name: profile.firstName + " " + profile.lastName,
}));

export const createUserSchema = provisionIdentitySchema.extend({
  roleIds: z.array(uuidSchema.toLowerCase()).min(1)
    .refine(ids => new Set(ids).size === ids.length),
});

export type CreateUserInput = z.input<typeof createUserSchema>;

const userId = uuidSchema.toLowerCase();

export const userCommandSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("list"), search: z.string().trim().max(254),
    status: z.enum(["all", "active", "inactive"]), roleId: userId.nullable(),
    page: z.int().min(1).max(100000000),
  }),
  z.strictObject({ action: z.literal("create"), input: createUserSchema }),
  z.strictObject({ action: z.literal("update"), userId, input: provisionIdentitySchema }),
  z.strictObject({ action: z.literal("status"), userId, active: z.boolean() }),
  z.strictObject({ action: z.literal("reset"), userId }),
  z.strictObject({ action: z.literal("revoke"), userId }),
  z.strictObject({
    action: z.literal("roles"), userId,
    roleIds: z.array(userId).refine(ids => new Set(ids).size === ids.length),
  }),
]);

export type UserCommand = z.infer<typeof userCommandSchema>;
