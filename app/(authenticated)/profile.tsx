import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { TextInput } from '@/components/primitives/TextInput';
import { Avatar } from '@/components/primitives/Avatar';
import { Modal } from '@/components/primitives/Modal';
import { useProfile } from '@/lib/hooks/useProfile';
import { useUpdateProfile } from '@/lib/hooks/useUpdateProfile';
import { signOut } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/lib/stores/authStore';
import { displayNameSchema } from '@/lib/validation/auth';

/**
 * Profile screen — AUTH-05.
 *
 * Sections:
 *   Avatar        — initials fallback until image uploaded (D-02). "Change avatar"
 *                   opens the image picker, uploads to supabase.storage `avatars`
 *                   bucket at `avatars/{user.id}/avatar.jpg`, then patches
 *                   profile.avatar_url.
 *   Display name  — pre-filled from useProfile; "Save changes" fires useUpdateProfile.
 *   Sign out      — Destructive-tinted text button that opens a confirmation Modal
 *                   with verbatim UI-SPEC line 241 title. Confirm → signOut() →
 *                   auth-state listener clears session → (authenticated) guard
 *                   redirects to /sign-in.
 */
export default function Profile() {
  const user = useAuthStore((s) => s.user);
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();

  // Local field state — undefined until the user has touched the input.
  // When undefined, the effective displayed value falls back to the server's
  // profile.display_name. This avoids a useEffect-driven sync (which would
  // trigger a cascading render warning per react-hooks/set-state-in-effect).
  const [localDisplayName, setLocalDisplayName] = useState<string | undefined>(undefined);
  const displayName = localDisplayName ?? profile?.display_name ?? '';
  const setDisplayName = (v: string) => setLocalDisplayName(v);

  const [displayNameError, setDisplayNameError] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);

  async function onChangeAvatar() {
    // Use the new (non-deprecated) mediaTypes array API from expo-image-picker 57.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;

    setUploading(true);
    try {
      const asset = result.assets[0];
      const path = `${user?.id}/avatar.jpg`;

      // Fetch the local URI as a blob — works on both web and native.
      const response = await fetch(asset.uri);
      const blob = await response.blob();

      const { error: uploadErr } = await supabase.storage
        .from('avatars')
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
      if (uploadErr) throw uploadErr;

      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      await updateProfile.mutateAsync({ avatar_url: data.publicUrl });
    } catch (err) {
      // Silent failure surface here — full toast integration lives with Plan 01-10.
      // eslint-disable-next-line no-console
      console.warn('[profile] avatar upload failed', err);
    } finally {
      setUploading(false);
    }
  }

  async function onSaveDisplayName() {
    const parsed = displayNameSchema.safeParse(displayName);
    if (!parsed.success) {
      setDisplayNameError(parsed.error.issues[0]?.message ?? 'Display name is required.');
      return;
    }
    setDisplayNameError(undefined);
    await updateProfile.mutateAsync({ display_name: parsed.data });
  }

  async function onConfirmSignOut() {
    setSignOutConfirmOpen(false);
    await signOut();
    // Auth-state listener will fire; (authenticated) guard will redirect to /sign-in.
  }

  return (
    <Screen title="Profile" showBack>
      <View className="px-4 pt-6" style={{ gap: 24 }}>
        {/* Avatar section — UI-SPEC line 238 */}
        <View className="items-center" style={{ gap: 12 }}>
          <Avatar
            name={profile?.display_name ?? displayName ?? '?'}
            imageUrl={profile?.avatar_url ?? undefined}
            size="lg"
          />
          <Pressable
            onPress={onChangeAvatar}
            disabled={uploading}
            testID="profile-change-avatar"
          >
            <Text className="text-body text-accent">
              {uploading ? 'Uploading…' : 'Change avatar'}
            </Text>
          </Pressable>
        </View>

        {/* Display name field — UI-SPEC line 237 */}
        <TextInput
          label="Display name"
          value={displayName}
          onChangeText={setDisplayName}
          error={displayNameError}
          autoCapitalize="sentences"
          testID="profile-display-name"
        />

        {/* Save button — enabled only when displayName differs from server value */}
        <Button
          variant="primary"
          onPress={onSaveDisplayName}
          loading={updateProfile.isPending}
          disabled={!displayName || displayName === profile?.display_name}
          testID="profile-save"
        >
          <Text className="text-body text-dominant font-semibold">Save changes</Text>
        </Button>

        {/* Sign-out at bottom — text variant with Destructive tint per UI-SPEC line 240 */}
        <View className="items-center pt-8">
          <Pressable
            onPress={() => setSignOutConfirmOpen(true)}
            testID="profile-sign-out"
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            className="min-h-touch justify-center"
          >
            <Text className="text-body text-destructive">Sign out</Text>
          </Pressable>
        </View>
      </View>

      {/* UI-SPEC line 241 verbatim modal title */}
      <Modal
        visible={signOutConfirmOpen}
        title="Sign out of ChatterBucks?"
        body="You'll need to sign back in to keep using ChatterBucks."
        primaryLabel="Sign out"
        primaryTone="destructive"
        destructive
        onConfirm={onConfirmSignOut}
        onCancel={() => setSignOutConfirmOpen(false)}
        testID="profile-sign-out-modal"
      />
    </Screen>
  );
}
