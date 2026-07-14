import { z } from 'zod';

/**
 * D-02 (required display name at sign-up). Error copy verbatim from UI-SPEC.md line 254.
 */
export const displayNameSchema = z.string().trim().min(1, 'Display name is required.');

/**
 * Standard email validation with trim+lowercase normalization so downstream
 * storage/lookup is case-insensitive (auth.users emails are stored lowercased).
 */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.');

/**
 * UI-SPEC.md error line 248: "Password needs at least 8 characters."
 * Enforced only at sign-up. Sign-in does not enforce min-8 (would block existing
 * users with legacy shorter passwords from ever signing in).
 */
export const passwordSchema = z.string().min(8, 'Password needs at least 8 characters.');

/**
 * D-02: sign-up form has three inline fields (display name, email, password).
 * Consumed by Plan 06 sign-up screen.
 */
export const signUpFormSchema = z.object({
  display_name: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
});

/**
 * Sign-in form — no min-8 password enforcement (see passwordSchema comment).
 */
export const signInFormSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.'),
});

export type SignUpFormValues = z.infer<typeof signUpFormSchema>;
export type SignInFormValues = z.infer<typeof signInFormSchema>;
