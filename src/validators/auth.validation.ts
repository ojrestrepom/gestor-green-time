import { z } from "zod";
import { emailSchema } from "./common.validation";
import { currentPasswordSchema } from "./password.validation";

export const signInSchema = z.strictObject({ email: emailSchema, password: currentPasswordSchema });
export type SignInInput = z.input<typeof signInSchema>;
