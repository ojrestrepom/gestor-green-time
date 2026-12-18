import { z } from "zod";
import { passwordSchema, uuidSchema } from "./common.validation";

// El verificador oficial limita la entrada actual por unidades UTF-16.
export const currentPasswordSchema = z.string().refine(value => value.length > 0 && value.length <= 256);

export const changePasswordSchema = z.strictObject({
  currentPassword: currentPasswordSchema,
  newPassword: passwordSchema,
});

export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

export const resetPasswordSchema = z.strictObject({ userId: uuidSchema.toLowerCase() });
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;
