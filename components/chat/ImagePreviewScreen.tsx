import React, { useState } from 'react';
import {
  Modal as RNModal,
  View,
  Text,
  TextInput as RNTextInput,
  Pressable,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Button } from '@/components/primitives/Button';

/** Caption character limit (matches Claude's Discretion recommendation in CONTEXT.md) */
const CAPTION_MAX_CHARS = 2000;

export interface ImagePreviewScreenProps {
  /** URI of the image to preview. null = hidden (no render). */
  imageUri: string | null;
  /** Called with the caption (may be empty string) when user taps Send. */
  onSend: (caption: string) => void;
  /** Called when user taps Discard Image (D-12/D-20 revision — not a generic "Cancel"). */
  onCancel: () => void;
  /** True while the image is being sent — disables Send button. */
  isSending?: boolean;
  testID?: string;
}

/**
 * ImagePreviewScreen — full-screen pre-send image preview with optional caption.
 *
 * Implements D-10: after picking an image (from AttachSheet), a preview screen
 * covers the chat. Full-screen image display with a bottom tray containing:
 * - Optional caption TextInput (2000-char limit)
 * - 'Send' CTA (disabled while isSending or caption over limit)
 * - 'Discard Image' cancel (verbatim UI-SPEC — NOT generic "Cancel")
 *
 * Threat mitigation T-02-06-01: caption limited to 2000 chars client-side
 * (defense-in-depth over server CHECK constraint). Send is disabled when over limit.
 * Threat mitigation T-02-06-03: onSend only fires on explicit 'Send' tap;
 * Discard Image fires onCancel — no upload initiated on discard.
 */
export function ImagePreviewScreen({
  imageUri,
  onSend,
  onCancel,
  isSending = false,
  testID,
}: ImagePreviewScreenProps) {
  const insets = useSafeAreaInsets();
  const [caption, setCaption] = useState('');
  const captionOverLimit = caption.length > CAPTION_MAX_CHARS;
  const sendDisabled = isSending || captionOverLimit;

  return (
    <RNModal
      visible={Boolean(imageUri)}
      animationType="slide"
      onRequestClose={onCancel}
      testID={testID}
    >
      <SafeAreaView className="flex-1 bg-dominant">
        {/* Header */}
        <View className="flex-row items-center justify-center px-md py-sm">
          <Text className="text-heading text-text-primary">Preview</Text>
        </View>

        {/* Close X — absolute top-right, respects safe-area top inset (P2-03) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onCancel}
          className="absolute right-md min-h-touch min-w-touch items-center justify-center"
          style={{ top: insets.top + 8 }}
          testID={`${testID}-close`}
        >
          <Feather name="x" size={24} color="#000000" />
        </Pressable>

        {/* Full-screen image area */}
        <View className="flex-1 bg-black">
          {imageUri ? (
            <Image
              source={{ uri: imageUri }}
              contentFit="contain"
              style={{ flex: 1 }}
              testID={`${testID}-image`}
            />
          ) : null}
        </View>

        {/* Bottom tray: caption input + CTAs */}
        <View className="px-md pb-2xl gap-sm">
          <RNTextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="Add a caption (optional)"
            multiline
            className="text-body text-text-primary border-b border-divider py-sm"
            testID={`${testID}-caption`}
          />

          {captionOverLimit ? (
            <Text
              className="text-label text-destructive"
              testID={`${testID}-caption-too-long`}
            >
              Caption is too long (2000 characters max).
            </Text>
          ) : null}

          <Button
            variant="primary"
            onPress={() => onSend(caption)}
            loading={isSending}
            disabled={sendDisabled}
            testID={`${testID}-send`}
            accessibilityLabel="Send"
          >
            <Text className="text-body text-dominant font-semibold">Send</Text>
          </Button>

          <Button
            variant="text"
            onPress={onCancel}
            disabled={isSending}
            testID={`${testID}-discard`}
            accessibilityLabel="Discard Image"
          >
            <Text className="text-body text-accent">Discard Image</Text>
          </Button>
        </View>
      </SafeAreaView>
    </RNModal>
  );
}
