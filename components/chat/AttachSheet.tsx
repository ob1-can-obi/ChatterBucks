import React from 'react';
import { View, Text } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Sheet } from '@/components/primitives/Sheet';
import { Button } from '@/components/primitives/Button';

export interface AttachSheetProps {
  visible: boolean;
  onDismiss: () => void;
  /**
   * Called with the picked image URI (from expo-image-picker assets[0].uri).
   * Plan 07 hands off to ImagePreviewScreen.
   */
  onImagePicked: (uri: string) => void;
  testID?: string;
}

/**
 * AttachSheet — bottom sheet with Take Photo / Choose from Library options.
 *
 * CRITICAL (Pitfall 8 — expo-image-picker web discipline):
 * The picker call (launchCameraAsync / launchImageLibraryAsync) MUST be the
 * first `await` in the user-gesture handler — no intermediate await for any
 * non-picker logic before the picker call. Browsers restrict file-input triggering
 * to the synchronous user-gesture context; any preceding async work (like calling
 * onDismiss then awaiting the picker) will silently block the picker dialog on web.
 *
 * Pattern verified via Context7 expo-image-picker docs:
 * "On mobile web, this must be called immediately in a user interaction".
 *
 * Implementation: await picker FIRST, then call onDismiss after the picker resolves.
 * This is also safer from a React re-render perspective — calling onDismiss before
 * the picker returns could trigger a synchronous unmount of the sheet mid-picker-open
 * on some browsers.
 */
export function AttachSheet({ visible, onDismiss, onImagePicked, testID }: AttachSheetProps) {
  // Pitfall 8: launchCameraAsync must be the FIRST await — do NOT call onDismiss or
  // any other async work before invoking the picker.
  const handleTakePhoto = async () => {
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });
    // Dismiss after picker resolves (not before — Pitfall 8 ordering)
    onDismiss();
    if (!result.canceled && result.assets[0]?.uri) {
      onImagePicked(result.assets[0].uri);
    }
  };

  // Pitfall 8: launchImageLibraryAsync must be the FIRST await — same discipline.
  const handleChooseLibrary = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });
    // Dismiss after picker resolves (not before — Pitfall 8 ordering)
    onDismiss();
    if (!result.canceled && result.assets[0]?.uri) {
      onImagePicked(result.assets[0].uri);
    }
  };

  return (
    <Sheet visible={visible} title="Add photo" onDismiss={onDismiss} testID={testID}>
      <View className="gap-sm">
        <Button
          variant="secondary"
          onPress={handleTakePhoto}
          accessibilityLabel="Take Photo"
          testID={`${testID}-take-photo`}
        >
          <Text className="text-body text-text-primary">Take Photo</Text>
        </Button>
        <Button
          variant="secondary"
          onPress={handleChooseLibrary}
          accessibilityLabel="Choose from Library"
          testID={`${testID}-choose-library`}
        >
          <Text className="text-body text-text-primary">Choose from Library</Text>
        </Button>
      </View>
    </Sheet>
  );
}
