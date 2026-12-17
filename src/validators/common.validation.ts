import { z } from "zod";

export const VALIDATION_MESSAGES = {
  TEXT: "Ingrese un texto válido.",
  UUID: "Ingrese un identificador UUID válido.",
  EMAIL_LENGTH: "El correo electrónico admite hasta 254 caracteres.",
  EMAIL: "Ingrese un correo electrónico válido.",
  PASSWORD_MIN: "La contraseña debe tener al menos 15 caracteres.",
  PASSWORD_MAX: "La contraseña admite hasta 128 caracteres.",
  FIRST_NAME: "Ingrese los nombres.",
  FIRST_NAME_MAX: "Los nombres admiten hasta 100 caracteres.",
  LAST_NAME: "Ingrese los apellidos.",
  LAST_NAME_MAX: "Los apellidos admiten hasta 100 caracteres.",
  PHONE_MAX: "El teléfono admite hasta 30 caracteres.",
  JOB_TITLE_MAX: "El cargo admite hasta 100 caracteres.",
} as const;

const text = z.string({ error: VALIDATION_MESSAGES.TEXT });

export const uuidSchema = z.uuid({ error: VALIDATION_MESSAGES.UUID });
export const emailSchema = text.trim().toLowerCase()
  .max(254, VALIDATION_MESSAGES.EMAIL_LENGTH)
  .pipe(z.email({ error: VALIDATION_MESSAGES.EMAIL }));

// Solo para crear o cambiar credenciales. No transformar la contraseña.
export const passwordSchema = text
  .min(15, VALIDATION_MESSAGES.PASSWORD_MIN)
  .max(128, VALIDATION_MESSAGES.PASSWORD_MAX);

export const firstNameSchema = text.trim()
  .min(1, VALIDATION_MESSAGES.FIRST_NAME)
  .max(100, VALIDATION_MESSAGES.FIRST_NAME_MAX);
export const lastNameSchema = text.trim()
  .min(1, VALIDATION_MESSAGES.LAST_NAME)
  .max(100, VALIDATION_MESSAGES.LAST_NAME_MAX);
export const phoneSchema = text.trim().max(30, VALIDATION_MESSAGES.PHONE_MAX);
export const jobTitleSchema = text.trim().max(100, VALIDATION_MESSAGES.JOB_TITLE_MAX);
