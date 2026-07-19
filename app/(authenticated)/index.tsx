import React from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '@/components/primitives/Screen';
import { ListRow } from '@/components/primitives/ListRow';
import { Pill } from '@/components/primitives/Pill';
import { Avatar } from '@/components/primitives/Avatar';
import { EmptyState } from '@/components/primitives/EmptyState';
import { useGroups } from '@/lib/hooks/useGroups';
import { useProfile } from '@/lib/hooks/useProfile';

/**
 * Groups list — GRP-06, top-level home per D-21.
 *
 * D-18: vertical list of ListRows (WhatsApp/iMessage shape). Each row shows
 *   group name (primary), "{N} members" (secondary), currency chip Pill (trailing).
 * D-21: header "Groups" title + circular profile Avatar (rightSlot) → /profile.
 * D-01: empty state has a "Create a group" primary CTA → /groups/new.
 * D-08: tapping a group row lands on Chat tab (/groups/{id}/chat).
 *
 * Sorting is a hook responsibility — useGroups already does
 * .order('updated_at', { ascending: false }) server-side. This screen NEVER
 * re-sorts the array (Shared Pattern 2 + hook contract).
 *
 * RLS on public.groups is the sole authorization gate — this screen contains
 * NO client-side WHERE-filter on user_id / auth.uid. Adding one would create
 * drift-prone dual-authorization (Shared Pattern 2).
 *
 * FlashList (RESEARCH.md line 722) is used for virtualization — chat/list apps
 * accumulate many rows over time; degradation on FlatList starts well before
 * users notice.
 */
type GroupRow = {
  id: string;
  name: string;
  settlement_currency: string;
  updated_at: string;
  group_members: { count: number }[];
};

export default function Groups() {
  const { data, isLoading, error } = useGroups();
  const { data: profile } = useProfile();

  const rightSlot = (
    <Pressable
      onPress={() => router.push('/profile')}
      accessibilityRole="button"
      accessibilityLabel="Open profile"
      testID="groups-profile-button"
      className="min-h-touch min-w-touch items-center justify-center"
    >
      <Avatar
        name={profile?.display_name ?? ''}
        imageUrl={profile?.avatar_url ?? undefined}
        size="sm"
      />
    </Pressable>
  );

  return (
    <Screen title="Groups" rightSlot={rightSlot} noPadding>
      {isLoading ? (
        <View
          className="flex-1 items-center justify-center"
          testID="groups-loading"
        >
          <ActivityIndicator accessibilityRole="progressbar" color="#007AFF" /> {/* theme.colors.accent */}
          <Text className="text-body text-text-secondary mt-md">Loading…</Text>
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center px-md">
          <Text className="text-body text-destructive text-center">
            {"Can't reach ChatterBucks right now. Check your connection and try again."}
          </Text>
        </View>
      ) : !data || data.length === 0 ? (
        <EmptyState
          heading="No groups yet"
          body="Create your first group to start splitting expenses with friends."
          primaryCTA={{
            label: 'Create a group',
            onPress: () => router.push('/groups/new'),
          }}
        />
      ) : (
        <FlashList
          data={data as GroupRow[]}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ListRow
              primary={item.name}
              secondary={`${item.group_members[0]?.count ?? 0} members`}
              trailingSlot={<Pill label={item.settlement_currency} tone="default" />}
              onPress={() => router.push(`/groups/${item.id}/chat`)}
            />
          )}
        />
      )}
    </Screen>
  );
}
