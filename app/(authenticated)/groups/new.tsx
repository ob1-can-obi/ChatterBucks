import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { TextInput } from '@/components/primitives/TextInput';
import { HelperText } from '@/components/primitives/HelperText';
import { Sheet } from '@/components/primitives/Sheet';
import { ListRow } from '@/components/primitives/ListRow';
import { useCreateGroup } from '@/lib/hooks/useCreateGroup';
import { SUPPORTED_CURRENCIES } from '@/lib/constants/currencies';
import { createGroupFormSchema } from '@/lib/validation/group';

/**
 * Create-group screen — GRP-01, UI-SPEC lines 144-152.
 *
 * D-01 CTA target: this is the destination of the "Create a group" empty-state
 *   CTA from the Groups list. D-08: on successful creation, router.replace()
 *   deep-links to `/groups/{id}/chat` (Chat is the default in-group landing).
 *
 * Cancel affordance (UI-SPEC line 152) is a plain-text "Cancel" Pressable at
 *   the top-left of the content region. NOTE: the Screen primitive from Plan
 *   01-05 exposes only `showBack`/`rightSlot` (no `leftSlot`), so we cannot
 *   route the Cancel through Screen; rendering an inline Pressable is the
 *   documented executor's-choice fallback per plan Task 2 Step 3. Plain-text
 *   color per UI-SPEC — NOT accent color.
 *
 * Currency picker: Sheet + ListRow pattern over the SUPPORTED_CURRENCIES
 *   export from Plan 01-03 (30 Frankfurter-supported ISO codes). Plan
 *   interfaces block called this `CURRENCIES`; shipped name is
 *   SUPPORTED_CURRENCIES — Rule 3 blocking fix.
 *
 * Validation flows through `createGroupFormSchema` (Plan 01-03). The shipped
 *   schema uses snake_case `settlement_currency` (not the plan's
 *   `settlementCurrency`); the shipped `useCreateGroup().mutate` also takes
 *   snake_case. Zod is the single source of truth for the inline error copy
 *   (verbatim UI-SPEC lines 251-253).
 */
export default function NewGroup() {
  const createGroup = useCreateGroup();
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('');
  const [errors, setErrors] = useState<{ name?: string; currency?: string }>({});
  const [showCurrencySheet, setShowCurrencySheet] = useState(false);

  function handleSubmit() {
    const parsed = createGroupFormSchema.safeParse({
      name,
      settlement_currency: currency,
    });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        name: fieldErrors.name?.[0],
        currency: fieldErrors.settlement_currency?.[0],
      });
      return;
    }
    setErrors({});
    createGroup.mutate(
      { name: parsed.data.name, settlement_currency: parsed.data.settlement_currency },
      {
        onSuccess: (id) => {
          // D-08 landing: chat is the default in-group tab. Use `replace` so
          // the /groups/new screen doesn't stay in the back stack.
          router.replace(`/groups/${id}/chat`);
        },
      },
    );
  }

  return (
    <Screen title="New group">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        {/* UI-SPEC line 152: top-left "Cancel", plain text, NOT accent color. */}
        <View className="pt-sm pb-md">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            testID="new-group-cancel"
            className="min-h-touch self-start justify-center"
          >
            <Text className="text-body text-text-primary">Cancel</Text>
          </Pressable>
        </View>

        {/* xl (32px) rhythm above the form per UI-SPEC line 43. */}
        <View className="pt-xl" style={{ gap: 16 }}>
          <TextInput
            label="Group name"
            value={name}
            onChangeText={setName}
            error={errors.name}
            autoCapitalize="sentences"
            testID="new-group-name"
          />

          {/* Currency picker — a Pressable that opens a Sheet listing all
              SUPPORTED_CURRENCIES. Tapping a row selects and closes. */}
          <View>
            <Text className="text-label text-text-secondary mb-xs">Settle-up currency</Text>
            <Pressable
              onPress={() => setShowCurrencySheet(true)}
              accessibilityRole="button"
              accessibilityLabel="Choose settle-up currency"
              testID="new-group-currency-picker"
              className={`border-b py-sm min-h-touch justify-center ${
                errors.currency ? 'border-destructive' : 'border-divider'
              }`}
            >
              <Text
                className={`text-body ${currency ? 'text-text-primary' : 'text-text-secondary'}`}
              >
                {currency || 'Choose currency…'}
              </Text>
            </Pressable>
            {errors.currency ? (
              <Text
                className="text-label text-destructive mt-xs"
                testID="new-group-currency-error"
              >
                {errors.currency}
              </Text>
            ) : (
              <HelperText testID="new-group-currency-helper">
                The currency your group will settle up in. You can log expenses in other currencies later.
              </HelperText>
            )}
          </View>

          <View className="pt-lg">
            <Button
              variant="primary"
              onPress={handleSubmit}
              loading={createGroup.isPending}
              testID="new-group-submit"
            >
              <Text className="text-body text-dominant font-semibold">Create group</Text>
            </Button>
          </View>
        </View>
      </KeyboardAvoidingView>

      <Sheet
        visible={showCurrencySheet}
        title="Choose currency"
        onDismiss={() => setShowCurrencySheet(false)}
        testID="new-group-currency-sheet"
      >
        <View>
          {SUPPORTED_CURRENCIES.map((c) => (
            <ListRow
              key={c.code}
              primary={c.code}
              secondary={c.name}
              onPress={() => {
                setCurrency(c.code);
                setShowCurrencySheet(false);
              }}
              testID={`currency-option-${c.code}`}
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
