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
