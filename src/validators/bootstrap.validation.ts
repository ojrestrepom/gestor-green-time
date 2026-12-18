import type { z } from "zod";
import { passwordSchema } from "./common.validation";
import { provisionIdentitySchema } from "./user.validation";

export const bootstrapAdminSchema = provisionIdentitySchema.extend({ password: passwordSchema });
export type BootstrapAdminInput = z.input<typeof bootstrapAdminSchema>;
