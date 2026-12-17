import { z } from "zod";
import {
  emailSchema, firstNameSchema, jobTitleSchema, lastNameSchema, phoneSchema,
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
