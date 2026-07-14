import { z } from 'zod';
import { SUPPORTED_CURRENCIES } from '@/lib/constants/currencies';

/**
 * UI-SPEC.md error line 251: "Group name is required."
 * Length cap prevents pathological input; 80 chars is generous for trip names.
 */
export const groupNameSchema = z
  .string()
  .trim()
  .min(1, 'Group name is required.')
  .max(80, 'Group name is too long.');

/**
 * UI-SPEC.md error line 252: "Choose a settle-up currency."
 * Two-step check: must match ISO 4217 three-letter uppercase pattern, AND must
 * be in the SUPPORTED_CURRENCIES list (Frankfurter's supported set).
 *
 * The regex message is used only when the shape is wrong ("choose one" — copy
 * from UI-SPEC); the refine message is used when the shape is right but the
 * code is not one we support ("Currency is not supported." — plan-native copy).
 */
export const settlementCurrencySchema = z
  .string()
  .regex(/^[A-Z]{3}$/, 'Choose a settle-up currency.')
  .refine(
    (code) => SUPPORTED_CURRENCIES.some((c) => c.code === code),
    'Currency is not supported.',
  );

/**
 * D-18 group creation — name + settle-up currency (currency locked at create-time).
 * Consumed by Plan 07 create-group screen and Plan 05 useCreateGroup mutation
 * (client-side validation before RPC call).
 */
export const createGroupFormSchema = z.object({
  name: groupNameSchema,
  settlement_currency: settlementCurrencySchema,
});

/**
 * UI-SPEC.md error line 254: "Name is required."
 * Used for the "Add someone by name" placeholder-add flow (D-13) — distinct copy
 * from displayNameSchema even though the constraint (min 1) is identical, because
 * the field label is just "Name" not "Display name" in that context.
 */
export const placeholderNameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required.')
  .max(80, 'Name is too long.');

export type CreateGroupFormValues = z.infer<typeof createGroupFormSchema>;
