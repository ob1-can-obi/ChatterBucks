import { useMutation } from '@tanstack/react-query';
import * as ImageManipulator from 'expo-image-manipulator';
import { SaveFormat } from 'expo-image-manipulator';
import { supabase } from '@/lib/supabase';

/** D-11: matches Claude Sonnet 5 high-res vision tier ceiling (2576px long edge = 4784 visual tokens). */
const CHAT_IMAGE_LONG_EDGE_PX = 2576;

/** D-11: 85% quality is visually indistinguishable for receipts; reduces upload size ~40-60%. */
const CHAT_IMAGE_QUALITY = 0.85;

/** Claude vision hard limit per image. Guard client-side before upload to give a clean UX error. */
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * useUploadChatImage — compress → upload → create attachments row (D-08/D-09/D-11).
 *
 * Steps run SEQUENTIALLY (no Promise.all — Pitfall 5: race would allow an orphaned blob if
 * attachments insert fails after a parallel upload):
 *
 *   1. ImageManipulator.manipulateAsync — resize to ≤2576px long edge, SaveFormat.JPEG.
 *      Runs UNCONDITIONALLY: iOS URI extensions from expo-image-picker are unreliable
 *      indicators of the actual codec (Pitfall 6). A .jpg URI may contain HEIC bytes.
 *      Claude Sonnet 5 vision only accepts JPEG/PNG/GIF/WebP — HEIC will error silently.
 *
 *   2. supabase.storage.from('chat-images').upload(storagePath, blob, opts)
 *      Path shape: `{groupId}/{messageId}/photo.jpg`
 *      The Storage RLS INSERT policy checks `storage.foldername(name)[1] = group_id` — so
 *      the first path segment MUST be the groupId and NOTHING else (Pitfall 10: adding a
 *      'chat-images/' prefix here would shift the foldername index and break the RLS check).
 *
 *   3. supabase.from('attachments').insert({ storage_path, kind: 'image', message_id: null })
 *      The message_id starts NULL and is linked later by the send_message RPC when the caller
 *      passes the returned attachmentId in useSendMessage({ attachmentIds: [attachmentId] }).
 *
 * Consumer contract (Plan 06 ImagePreviewScreen → Plan 07 chat.tsx):
 *   const { storagePath, attachmentId } = await uploadImage.mutateAsync({ uri, groupId, messageId });
 *   await sendMessage.mutateAsync({ id: messageId, body: caption, attachmentIds: [attachmentId] });
 *   The `messageId` passed here MUST be the same UUID passed to useSendMessage so the storage
 *   path stays stable and the attachments FK is set correctly.
 *
 * Error handling:
 *   - Upload fails  → throws, attachments row NOT created (no orphan blob in attachments table)
 *   - Insert fails  → throws; the Storage blob is now orphaned but this is accepted per D-14:
 *     "Original image stays in Supabase Storage until a future purge cron sweeps orphaned blobs
 *     (Phase 8+ concern)." No trust invariant is violated — the blob is inaccessible without a
 *     matching attachments row / signed URL.
 */
export function useUploadChatImage() {
  return useMutation({
    mutationFn: async (vars: {
      uri: string;
      groupId: string;
      messageId: string;
    }): Promise<{ storagePath: string; attachmentId: string }> => {
      // Step 1: Compress + convert to JPEG (UNCONDITIONAL — see Pitfall 6)
      const compressed = await ImageManipulator.manipulateAsync(
        vars.uri,
        [{ resize: { width: CHAT_IMAGE_LONG_EDGE_PX } }],
        { compress: CHAT_IMAGE_QUALITY, format: SaveFormat.JPEG },
      );

      // Step 2: Fetch compressed blob + size-guard (10 MB hard limit — Claude vision + UI-SPEC toast)
      const response = await fetch(compressed.uri);
      const blob = await response.blob();
      if (blob.size > MAX_UPLOAD_BYTES) {
        throw new Error(
          `Compressed image is ${(blob.size / 1024 / 1024).toFixed(1)} MB — max 10 MB allowed.`,
        );
      }

      // Step 3: Upload to private chat-images bucket
      // Path: {groupId}/{messageId}/photo.jpg — NO leading prefix; RLS uses foldername(name)[1]
      const storagePath = `${vars.groupId}/${vars.messageId}/photo.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('chat-images')
        .upload(storagePath, blob, {
          contentType: 'image/jpeg',
          upsert: false,
        });
      if (uploadError) throw uploadError;

      // Step 4: Create attachments row (message_id=null; linked by send_message RPC later)
      const { data, error: insertError } = await supabase
        .from('attachments')
        .insert({
          storage_path: storagePath,
          kind: 'image',
          message_id: null,
        })
        .select('id')
        .single();
      if (insertError) throw insertError;
      if (!data) throw new Error('Attachment row insert returned no id');

      return { storagePath, attachmentId: data.id };
    },
  });
}
