import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/primitives/Screen';
import { EmptyState } from '@/components/primitives/EmptyState';

/**
 * Chat tab (Phase 1 stub) — D-08 empty state per UI-SPEC lines 163-170.
 *
 * Both CTAs (primary "Invite people" + secondary "Add someone by name")
 * deep-link to the Members tab where Plan 01-09 owns the actual invite sheet
 * and the add-placeholder flow. Phase 1 users following this path land on
 * Members and see the `+ Add member` sheet (UI-SPEC lines 183-184). This is
 * an intentional funnel, not a workaround.
 *
 * Phase 2 replaces this stub with the real chat feed.
 */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <Screen>
      <EmptyState
        heading="No messages yet"
        body="Once your group has members, you'll chat here about who paid for what — and the ledger keeps itself up to date."
        primaryCTA={{
          label: 'Invite people',
          onPress: () => router.push(`/groups/${id}/members`),
        }}
        secondaryLink={{
          label: 'Add someone by name',
          onPress: () => router.push(`/groups/${id}/members`),
        }}
      />
    </Screen>
  );
}
