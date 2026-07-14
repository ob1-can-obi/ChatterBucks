import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Create a group + insert the creator as a claimed member — GRP-01.
 *
 * Wraps the create_group_with_creator RPC (Plan 02 migration, RESEARCH.md lines 1013-1041).
 * The RPC guarantees atomicity: the group row and the creator's group_members row are one
 * transaction (plus the reusable invite link), so a failure between them can never leave a
 * group with no members.
 *
 * Do NOT perform two separate INSERTs from the client (Anti-pattern per PATTERNS.md line 310).
 */
export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { name: string; settlement_currency: string }): Promise<string> => {
      const { data, error } = await supabase.rpc('create_group_with_creator', {
        p_name: vars.name,
        p_settlement_currency: vars.settlement_currency,
      });
      if (error) throw error;
      if (!data) throw new Error('create_group_with_creator returned no id');
      return data as string;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.groups() });
    },
  });
}
