import React, { useState, useEffect } from 'react';
import { View, Text, TextInput as RNTextInput, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Button } from '@/components/primitives/Button';

/** Maximum message body length (matches server-side CHECK constraint in Plan 01) */
const BODY_MAX_CHARS = 4000;

/** Character count hint threshold — appears 200 chars before the limit per UI-SPEC */
const CHAR_COUNT_THRESHOLD = 3800;

/**
 * Exact edit-mode placeholder per UI-SPEC line 168.
 * NOTE: The ellipsis is U+2026 HORIZONTAL ELLIPSIS, not three periods (U+002E × 3).
 */
const EDIT_PLACEHOLDER = 'Edit message…'; // 'Edit message…'

export interface ComposeBarProps {
  /**
   * Send handler — Plan 07 calls useSendMessage.mutate with a client UUID + this body.
   * When editingMode=true this handler is invoked when the user taps "Save Edit"
   * (Plan 07 routes it to useEditMessage.mutate).
   */
  onSend: (body: string) => void;
  /**
   * Attach button tap — Plan 07 shows AttachSheet.
   * Attach button is hidden while editingMode=true (D-14).
   */
  onAttach: () => void;
  /** True while useUploadChatImage is pending — disables send. */
  isUploading?: boolean;
  /**
   * Initial body text — populates the input when editingMode=true.
   * Undefined/null both mean empty (fresh compose).
   */
  initialBody?: string;
  /**
   * True when the ComposeBar should render its edit variant:
   * - Pre-fills input with initialBody
   * - Renders "Editing" label above the bar (Label size, accent color)
   * - Send button label becomes "Save Edit" (per UI-SPEC lines 247-251)
   * - Additional "Discard Edit" text button appears alongside
   * - Placeholder becomes "Edit message…" (per UI-SPEC line 168)
   * - Attach button is hidden (edit does not change attachments — D-14)
   * Default false.
   */
  editingMode?: boolean;
  /**
   * Called when the user taps "Discard Edit" (or presses ESC on web).
   * Plan 07 clears its editingMessage state in response.
   * Only invoked in editingMode.
   */
  onDiscardEdit?: () => void;
  testID?: string;
}

/**
 * ComposeBar — text input + send button + attach button for the chat screen.
 *
 * Delivers both compose mode (default) and edit mode (D-12 UI surface) in a single
 * component. The edit-mode variant is activated by `editingMode=true` and pre-fills
 * the input from `initialBody`. Plan 07 wires this to useEditMessage.mutate.
 *
 * Threat mitigations (T-02-06-01, T-02-06-05):
 *   - 4000-char client-side limit: send disabled + inline warning (defense-in-depth over
 *     server CHECK constraint).
 *   - Edit-mode canSend gate: `trimmed.length > 0` prevents blanking a message via Save Edit.
 *
 * Pitfall 8 (expo-image-picker web discipline) does NOT apply here — picker is called
 * from AttachSheet, not from ComposeBar.
 */
export function ComposeBar({
  onSend,
  onAttach,
  isUploading = false,
  initialBody,
  editingMode = false,
  onDiscardEdit,
  testID,
}: ComposeBarProps) {
  const [body, setBody] = useState(editingMode ? (initialBody ?? '') : '');

  /**
   * Re-sync when Plan 07 transitions from compose → edit (or swaps which message
   * is being edited). Only fires when editingMode or initialBody changes; user
   * typing in the middle of a session does not re-trigger.
   *
   * Test 24 covers the transition path.
   */
  useEffect(() => {
    if (editingMode) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional re-sync; see docblock above and Test 24
      setBody(initialBody ?? '');
    } else {
      // Leaving edit mode: clear the input so the next compose starts fresh.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional re-sync; see docblock above and Test 24
      setBody('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingMode, initialBody]);

  const trimmed = body.trim();
  const charCount = body.length;
  const overLimit = charCount > BODY_MAX_CHARS;
  const canSend = trimmed.length > 0 && !isUploading && !overLimit;

  const handleSend = () => {
    if (!canSend) return;
    onSend(body);
    /**
     * Test 14 vs Test 23:
     * - Compose mode: clear after send (next message starts fresh).
     * - Edit mode: do NOT clear — Plan 07 will clear editingMessage state
     *   (which resets us via the useEffect above) after the mutation resolves.
     */
    if (!editingMode) {
      setBody('');
    }
  };

  const handleDiscardEdit = () => {
    if (onDiscardEdit) onDiscardEdit();
  };

  const placeholder = editingMode ? EDIT_PLACEHOLDER : 'Message';

  return (
    <View
      className="border-t border-divider bg-dominant px-md py-sm min-h-row"
      testID={testID}
    >
      {/* D-12 Editing label — visible only in edit mode (Test 17) */}
      {editingMode ? (
        <Text
          className="text-label text-accent mb-xs"
          testID={`${testID}-editing-label`}
        >
          Editing
        </Text>
      ) : null}

      {/* Character limit warning (Test 7) */}
      {overLimit ? (
        <Text
          className="text-label text-destructive mb-xs"
          testID={`${testID}-body-too-long`}
        >
          Message is too long (4000 characters max).
        </Text>
      ) : null}

      <View className="flex-row items-end gap-sm">
        {/* Attach button — hidden in edit mode (D-14, Test 20) */}
        {editingMode ? null : (
          <Pressable
            onPress={onAttach}
            accessibilityRole="button"
            accessibilityLabel="Attach image"
            className="min-h-touch justify-center"
            testID={`${testID}-attach`}
          >
            <Feather name="paperclip" size={20} color="#3C3C4399" />
          </Pressable>
        )}

        {/* Auto-expanding text input — pill wrapper gives visible background on web */}
        {/* before the user focuses (P2-02: bg-secondary rounded-xl). The wrapper   */}
        {/* carries flex-1 + padding so the bare RNTextInput can stay layout-clean.  */}
        <View className="flex-1 bg-secondary rounded-xl px-md py-sm">
          <RNTextInput
            value={body}
            onChangeText={setBody}
            placeholder={placeholder}
            multiline={true}
            numberOfLines={1}
            style={{ maxHeight: 120, minHeight: 20 }}
            className="text-body text-text-primary"
            returnKeyType="send"
            onSubmitEditing={handleSend}
            blurOnSubmit={false}
            testID={`${testID}-input`}
          />
        </View>

        {/* Character count hint (Tests 8, 9, 10) */}
        {charCount > CHAR_COUNT_THRESHOLD ? (
          <Text
            className={`text-label ${overLimit ? 'text-destructive' : 'text-text-secondary'} self-end pb-sm`}
            testID={`${testID}-char-count`}
          >
            {`${charCount} / 4000`}
          </Text>
        ) : null}

        {/* Compose-mode send button (Tests 2, 4, 5, 6) */}
        {editingMode ? null : (
          <Pressable
            onPress={handleSend}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            className="min-h-touch justify-center"
            testID={`${testID}-send`}
          >
            <Feather name="send" size={20} color={canSend ? '#007AFF' : '#3C3C4399'} />
          </Pressable>
        )}
      </View>

      {/* Edit-mode action buttons: Save Edit / Discard Edit (Tests 18, 19, 21, 22, 23) */}
      {editingMode ? (
        <View className="flex-row items-center justify-end gap-sm mt-xs">
          <Button
            variant="text"
            onPress={handleDiscardEdit}
            accessibilityLabel="Discard Edit"
            testID={`${testID}-discard-edit`}
          >
            <Text className="text-body text-text-secondary">Discard Edit</Text>
          </Button>
          <Button
            variant="primary"
            onPress={handleSend}
            disabled={!canSend}
            accessibilityLabel="Save Edit"
            testID={`${testID}-save-edit`}
          >
            <Text className="text-body text-dominant font-semibold">Save Edit</Text>
          </Button>
        </View>
      ) : null}
    </View>
  );
}
