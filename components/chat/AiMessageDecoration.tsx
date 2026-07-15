import React from 'react';
import { View, Text } from 'react-native';
import { Feather } from '@expo/vector-icons';

export interface AiMessageDecorationProps {
  senderLabel?: string;
  testID?: string;
}

/**
 * AiMessageDecoration — AI sender label + icon (D-04 schema-ready).
 *
 * Renders when message.is_ai === true. Phase 2 ships the component; Phase 4 populates
 * it with real data (AI message rows). In Phase 2 this is wired up but activated only
 * when a message has is_ai=true — the database constraint (messages_author_check) prevents
 * human-authored rows from having is_ai=true (T-02-05-02 spoofing mitigation).
 *
 * Visual treatment per UI-SPEC Phase 2 AI treatment:
 *   - Left border: border-l-2 border-accent — draws the eye to AI messages
 *   - Icon: Feather "cpu" at 24px, accent color (#007AFF)
 *   - Label: "ChatterBucks AI" (default) at text-label text-text-secondary
 */
export function AiMessageDecoration({ senderLabel = 'ChatterBucks AI', testID }: AiMessageDecorationProps) {
  return (
    <View testID={testID} className="flex-row items-center gap-xs mb-xs border-l-2 border-accent pl-xs">
      <Feather name="cpu" size={24} color="#007AFF" testID="ai-decoration-icon" />
      <Text className="text-label text-text-secondary">{senderLabel}</Text>
    </View>
  );
}
