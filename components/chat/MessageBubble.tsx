import React from 'react';
import { View, Text, Pressable, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinkText } from '@/components/primitives/LinkText';
import { TombstoneBubble } from '@/components/chat/TombstoneBubble';
import { AiMessageDecoration } from '@/components/chat/AiMessageDecoration';
import { useSignedImageUrl } from '@/lib/hooks/useSignedImageUrl';
import { detectLinks } from '@/lib/utils/detectLinks';
import type { Message } from '@/lib/hooks/useMessages';

export type SendState = 'sending' | 'sent' | 'failed' | 'queued';

export interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  /** Undefined for server-authoritative messages; set for optimistic bubbles. */
  sendState?: SendState;
  onLongPress?: () => void;
  /** Called when user taps the image inside an image bubble. */
  onImagePress?: () => void;
  /** Called when user taps the red '!' on a failed bubble. */
  onFailedPress?: () => void;
  testID?: string;
}

// Style maps keyed by ownership / AI flag (Avatar style-map pattern)
const bubbleBgClass: Record<'own' | 'other' | 'ai', string> = {
  own: 'bg-accent',
  other: 'bg-secondary',
  ai: 'bg-ai-bubble',
};
const bubbleTextColor: Record<'own' | 'other' | 'ai', string> = {
  own: 'text-dominant',
  other: 'text-text-primary',
  ai: 'text-text-primary',
};

/**
 * MessageBubble — single text or image bubble with all state variants (D-01, D-04, D-05,
 * D-06, D-12, D-13, D-19, D-20).
 *
 * Branch order (first match wins):
 *   1. message.deleted_at → TombstoneBubble delegation (D-13, T-02-05-03)
 *   2. message.is_ai → AiMessageDecoration + bg-ai-bubble (D-04, T-02-05-02)
 *   3. isOwn → bg-accent + text-dominant + items-end
 *   4. other → bg-secondary + text-text-primary + items-start
 *
 * The outer container carries `w-full` and `items-start`/`items-end` alignment.
 * The inner bubble uses a fixed `max-w-[500px]` rather than a percentage-based
 * `max-w-[72%]`. On web/NativeWind, `max-w-[72%]` resolves as a percentage of the
 * parent View width — but when the parent is a flex column with `items-end`, the
 * Pressable wrapper collapses to content width, making 72% of that near-zero.
 * A fixed pixel cap (500px) is viewport-independent: it never clamps on mobile
 * (~375px screen) and correctly caps bubble width on desktop-wide viewports.
 *
 * D-20 (locked): on Platform.OS === 'web', MessageBodyWithLinks renders link spans as
 * native <a> elements with rel="noreferrer noopener" target="_blank" — preventing
 * opener leakage and Referer header leakage to external targets.
 * On native platforms, the Phase 1 LinkText primitive (Linking.openURL) is used instead.
 * LinkText itself is NOT modified in this plan.
 */
export function MessageBubble({
  message,
  isOwn,
  sendState,
  onLongPress,
  onImagePress,
  onFailedPress,
  testID,
}: MessageBubbleProps) {
  // All hooks run unconditionally at the top — Rules of Hooks compliance.
  const imageAttachment = message.attachments?.find((a) => a.kind === 'image');
  const { data: signedUrl } = useSignedImageUrl(imageAttachment?.storage_path);
  const linkMatches = detectLinks(message.body);

  // Guard 1: Tombstone delegation — render branch only, hooks already called above (T-02-05-03)
  if (message.deleted_at) {
    return <TombstoneBubble isOwn={isOwn} testID={testID} />;
  }

  const isAI = message.is_ai;
  const alignment = isOwn ? 'items-end' : 'items-start';
  const variantKey: 'own' | 'other' | 'ai' = isAI ? 'ai' : isOwn ? 'own' : 'other';
  const opacityClass =
    sendState === 'sending' || sendState === 'queued' ? 'opacity-60' : 'opacity-100';

  return (
    <View className={`w-full ${alignment} px-md`} testID={testID}>
      {isAI ? <AiMessageDecoration /> : null}
      <Pressable
        testID={`${testID}-pressable`}
        onLongPress={onLongPress}
        accessibilityRole="text"
        accessibilityLabel={message.body ?? ''}
      >
        <View
          testID={`${testID}-inner`}
          className={`${bubbleBgClass[variantKey]} ${opacityClass} rounded-xl px-sm py-sm max-w-[500px]`}
        >
          {imageAttachment && signedUrl ? (
            <Pressable
              testID={`${testID}-image-pressable`}
              onPress={onImagePress}
              accessibilityLabel="View full-screen image"
            >
              <Image
                source={{ uri: signedUrl }}
                style={{ width: '100%', maxHeight: 280, borderRadius: 8 }}
                contentFit="contain"
                testID={`${testID}-image`}
              />
            </Pressable>
          ) : null}
          {message.body ? (
            <MessageBodyWithLinks
              body={message.body}
              matches={linkMatches}
              textColorClass={bubbleTextColor[variantKey]}
            />
          ) : null}
          {message.edited_at ? (
            // D-12: lowercase italic 'edited' marker per UI-SPEC typography rules
            <Text className="text-label text-text-secondary italic mt-xs">{'edited'}</Text>
          ) : null}
        </View>
      </Pressable>
      {sendState === 'sending' ? (
        <View testID={`${testID}-send-icon-sending`} accessibilityLabel="Sending">
          <Feather name="clock" size={14} color="#3C3C4399" />
        </View>
      ) : null}
      {sendState === 'failed' ? (
        <Pressable
          testID={`${testID}-failed-pressable`}
          onPress={onFailedPress}
          accessibilityLabel="Message failed — tap for options"
        >
          <View testID={`${testID}-send-icon-failed`}>
            <Feather name="alert-circle" size={16} color="#FF3B30" />
          </View>
        </Pressable>
      ) : null}
      {sendState === 'queued' ? (
        <Text
          className="text-label text-text-secondary"
          testID={`${testID}-queued-label`}
        >
          Queued
        </Text>
      ) : null}
    </View>
  );
}

// ── MessageBodyWithLinks ─────────────────────────────────────────────────────
//
// Inner helper — splits the message body around LinkMatch ranges and renders
// each segment accordingly.
//
// D-20 (LOCKED): on Platform.OS === 'web', link spans are rendered as native
// <a> elements via React.createElement('a', ...) — react-native-web passes
// raw HTML elements through to the DOM. The <a> carries:
//   rel="noreferrer noopener"  → noopener prevents reverse tabnabbing + noreferrer strips Referer
//   target="_blank"            → opens in new tab per UI-SPEC
//
// On native platforms (iOS/Android), the Phase 1 LinkText primitive is used.
// LinkText is NOT modified by this plan — it stays the native fallback.
//
// The visible link text is ALWAYS the raw URL itself (m.url), NOT user-supplied
// anchor text — this prevents phishing via spoofed anchor text (T-02-05-01).
function MessageBodyWithLinks({
  body,
  matches,
  textColorClass,
}: {
  body: string;
  matches: ReturnType<typeof detectLinks>;
  textColorClass: string;
}) {
  if (matches.length === 0) {
    return <Text className={`text-body ${textColorClass}`}>{body}</Text>;
  }

  const isWeb = Platform.OS === 'web';
  const spans: React.ReactNode[] = [];
  let cursor = 0;

  matches.forEach((m, i) => {
    // Plain-text segment before the link
    if (m.start > cursor) {
      spans.push(
        <Text key={`t-${i}`} className={`text-body ${textColorClass}`}>
          {body.slice(cursor, m.start)}
        </Text>,
      );
    }

    if (isWeb) {
      // D-20: react-native-web passes native <a> through to the DOM.
      // rel="noreferrer noopener": noopener prevents reverse tabnabbing; noreferrer
      // strips the Referer header sent to the external link target.
      // target="_blank" opens in a new tab per UI-SPEC interaction contract.
      // eslint-disable-next-line react/forbid-elements
      spans.push(
        React.createElement(
          'a',
          {
            key: `l-${i}`,
            href: m.url,
            rel: 'noreferrer noopener',
            target: '_blank',
            style: { color: '#007AFF', textDecorationLine: 'underline' },
            'aria-label': `Open link ${m.url}`,
          },
          m.url,
        ),
      );
    } else {
      // Native: use the Phase 1 LinkText primitive (unchanged by this plan).
      // LinkText internally opens via Linking.openURL on press.
      spans.push(
        <LinkText
          key={`l-${i}`}
          onPress={() => {
            // LinkText handles the native URL open via Linking.openURL
          }}
          accessibilityLabel={`Open link ${m.url}`}
        >
          {m.url}
        </LinkText>,
      );
    }

    cursor = m.end;
  });

  // Trailing plain-text segment
  if (cursor < body.length) {
    spans.push(
      <Text key="tail" className={`text-body ${textColorClass}`}>
        {body.slice(cursor)}
      </Text>,
    );
  }

  return <Text>{spans}</Text>;
}
