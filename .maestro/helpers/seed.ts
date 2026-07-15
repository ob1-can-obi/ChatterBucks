// USES SERVICE_ROLE_KEY — test project only. Never point this at prod or dev.
import { createClient } from '@supabase/supabase-js';

const SUPABASE_TEST_URL = process.env.SUPABASE_TEST_URL;
const SUPABASE_TEST_SERVICE_ROLE_KEY = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;

function assertTestProject(): void {
  if (!SUPABASE_TEST_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_TEST_SERVICE_ROLE_KEY is required — refusing to run.');
  }
  if (!SUPABASE_TEST_URL) {
    throw new Error('SUPABASE_TEST_URL is required — refusing to run.');
  }
  // Defense against pointing at prod: refuse anything without "test" or "staging"
  // in the URL while matching supabase.co. Consumer projects should encode their
  // known-prod project ref here if they have one and want a hard block.
  const url = SUPABASE_TEST_URL.toLowerCase();
  if (url.includes('supabase.co') && !url.includes('test') && !url.includes('staging')) {
    throw new Error(`Refusing to operate on non-test project: ${SUPABASE_TEST_URL}`);
  }
}

function admin() {
  assertTestProject();
  return createClient(SUPABASE_TEST_URL!, SUPABASE_TEST_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function readStdinJSON(): Promise<Record<string, string>> {
  // Maestro passes runScript env as JSON on stdin.
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    // Maestro also supports env-var passthrough; fall back to process.env.
    return {};
  }
}

function envOr(payload: Record<string, string>, key: string): string | undefined {
  return payload[key] ?? process.env[key];
}

async function dispatch(payload: Record<string, string>): Promise<unknown> {
  const action = envOr(payload, 'ACTION');
  const supabase = admin();

  switch (action) {
    case 'resetDB': {
      // Preferred: a SECURITY DEFINER RPC on the test project that truncates all
      // Phase 1 + Phase 2 tables in FK-safe order.
      //
      // Phase 2 pre-work note: The test project must have a `truncate_phase2_test_tables`
      // RPC added (or the Phase 1 RPC extended) to also truncate:
      //   messages_history → before messages → before attachments
      // in FK-safe order before the Phase 1 parent tables are cleared.
      //
      // If the RPC is missing, the fallback throws with a self-documenting message
      // so the operator adds it to the test project migration (mirrors Phase 1
      // Plan 01-10 pattern: "truncate_phase1_test_tables RPC MUST be added to
      // test project before flows can run resetDB").
      //
      // FK-safe truncation order (Phase 2 children first):
      //   messages_history, expense_citations, expense_shares, expense_payments,
      //   expenses, settlements, fx_rates, attachments, messages,
      //   member_claim_links, group_invites, group_members, groups, public.users

      // Try Phase 2 RPC first (truncates both Phase 1 + Phase 2 tables)
      const { error: phase2Err } = await supabase.rpc('truncate_phase2_test_tables');
      if (!phase2Err) {
        return {};
      }

      // Fall back to Phase 1 RPC if Phase 2 RPC not yet added
      const { error: phase1Err } = await supabase.rpc('truncate_phase1_test_tables');
      if (phase1Err) {
        throw new Error(
          'truncate_phase2_test_tables (and truncate_phase1_test_tables) RPC missing on the test project — ' +
          'add truncate_phase2_test_tables to the test project migration to also truncate ' +
          'messages_history, messages, attachments in FK-safe order. ' +
          'Original Phase 1 error: ' + phase1Err.message
        );
      }

      return {};
    }
    case 'seedUser': {
      const email = envOr(payload, 'EMAIL')!;
      const password = envOr(payload, 'PASSWORD')!;
      const displayName = envOr(payload, 'DISPLAY_NAME') ?? email.split('@')[0];
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      });
      if (error) throw error;
      return { userId: data.user?.id, email };
    }
    case 'seedUnverifiedUser': {
      const email = envOr(payload, 'EMAIL')!;
      const password = envOr(payload, 'PASSWORD')!;
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: false,
      });
      if (error) throw error;
      return { userId: data.user?.id, email };
    }
    case 'seedGroup': {
      const ownerEmail = envOr(payload, 'OWNER_EMAIL')!;
      const groupName = envOr(payload, 'GROUP_NAME')!;
      const currency = envOr(payload, 'CURRENCY') ?? 'USD';
      const { data: user } = await supabase
        .from('users')
        .select('id')
        .eq('email', ownerEmail)
        .single();
      const { data, error } = await supabase.rpc('create_group_with_creator', {
        p_group_name: groupName,
        p_currency: currency,
        p_creator_id: user?.id,
      });
      if (error) throw error;
      return { groupId: data, groupName };
    }
    case 'seedPlaceholder': {
      const groupName = envOr(payload, 'GROUP_NAME')!;
      const placeholderName = envOr(payload, 'PLACEHOLDER_NAME')!;
      const { data: group } = await supabase
        .from('groups')
        .select('id')
        .eq('name', groupName)
        .single();
      const { data: member, error } = await supabase
        .from('group_members')
        .insert({
          group_id: group?.id,
          display_name: placeholderName,
          user_id: null,
          status: 'placeholder',
        })
        .select('id')
        .single();
      if (error) throw error;
      // The AFTER INSERT trigger auto-created the member_claim_links row; fetch it.
      const { data: link } = await supabase
        .from('member_claim_links')
        .select('token')
        .eq('group_member_id', member.id)
        .is('revoked_at', null)
        .single();
      return { placeholderId: member.id, claimToken: link?.token };
    }
    case 'seedInviteLink': {
      const groupName = envOr(payload, 'GROUP_NAME')!;
      const { data: group } = await supabase
        .from('groups')
        .select('id')
        .eq('name', groupName)
        .single();
      const { data, error } = await supabase
        .from('group_invites')
        .insert({ group_id: group?.id })
        .select('token')
        .single();
      if (error) throw error;
      return { inviteToken: data.token };
    }
    case 'seedGroupMember': {
      const groupName = envOr(payload, 'GROUP_NAME')!;
      const userEmail = envOr(payload, 'USER_EMAIL')!;
      const { data: group } = await supabase
        .from('groups')
        .select('id')
        .eq('name', groupName)
        .single();
      const { data: user } = await supabase
        .from('users')
        .select('id, display_name')
        .eq('email', userEmail)
        .single();
      const { data, error } = await supabase
        .from('group_members')
        .insert({
          group_id: group?.id,
          user_id: user?.id,
          display_name: user?.display_name,
          status: 'claimed',
        })
        .select('id')
        .single();
      if (error) throw error;
      return { memberId: data.id };
    }
    case 'generateRecoveryToken': {
      const email = envOr(payload, 'EMAIL')!;
      const { data, error } = await supabase.auth.admin.generateLink({
        type: 'recovery',
        email,
      });
      if (error) throw error;
      const url = data.properties?.action_link ?? '';
      const hashIdx = url.indexOf('#');
      const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
      return { accessToken: data.properties?.hashed_token, hash };
    }
    case 'generateOAuthSession': {
      const email = envOr(payload, 'EMAIL')!;
      const displayName = envOr(payload, 'DISPLAY_NAME') ?? email.split('@')[0];
      // createUser is idempotent-on-existing via try/catch — safe to call twice.
      await supabase.auth.admin
        .createUser({
          email,
          email_confirm: true,
          user_metadata: { display_name: displayName },
        })
        .catch(() => {
          /* already exists — fine */
        });
      const { data, error } = await supabase.auth.admin.generateLink({
        type: 'magiclink',
        email,
      });
      if (error) throw error;
      return { magicLink: data.properties?.action_link };
    }
    case 'getClaimLinkForPlaceholder': {
      const groupName = envOr(payload, 'GROUP_NAME')!;
      const placeholderName = envOr(payload, 'PLACEHOLDER_NAME')!;
      const { data } = await supabase
        .from('member_claim_links')
        .select('token, group_members!inner(display_name, groups!inner(name))')
        .eq('group_members.display_name', placeholderName)
        .eq('group_members.groups.name', groupName)
        .is('revoked_at', null)
        .single();
      return { claimToken: (data as { token?: string } | null)?.token };
    }
    case 'getGroupId': {
      const groupName = envOr(payload, 'GROUP_NAME')!;
      const { data } = await supabase.from('groups').select('id').eq('name', groupName).single();
      return { groupId: data?.id };
    }
    case 'assertSingleUserExists': {
      const email = envOr(payload, 'EMAIL')!;
      const { data, error } = await supabase.from('users').select('id').eq('email', email);
      if (error) throw error;
      if ((data ?? []).length !== 1) {
        throw new Error(`Expected 1 user with email ${email}, got ${data?.length ?? 0}`);
      }
      return { ok: true };
    }
    case 'assertUserProfile': {
      const email = envOr(payload, 'EMAIL')!;
      const expected = envOr(payload, 'EXPECTED_DISPLAY_NAME')!;
      const { data } = await supabase
        .from('users')
        .select('display_name')
        .eq('email', email)
        .single();
      if (data?.display_name !== expected) {
        throw new Error(
          `display_name mismatch for ${email}: got ${data?.display_name}, expected ${expected}`
        );
      }
      return { ok: true };
    }
    case 'assertPlaceholderClaimed': {
      const groupName = envOr(payload, 'GROUP_NAME')!;
      const placeholderName = envOr(payload, 'PLACEHOLDER_NAME')!;
      const expectedEmail = envOr(payload, 'EXPECTED_USER_EMAIL')!;
      const { data } = await supabase
        .from('group_members')
        .select('user_id, users!inner(email), groups!inner(name)')
        .eq('display_name', placeholderName)
        .eq('groups.name', groupName)
        .single();
      if (!data?.user_id) {
        throw new Error(`Placeholder ${placeholderName} in ${groupName} is NOT claimed`);
      }
      const claimedByEmail = (data as { users?: { email?: string } }).users?.email;
      if (claimedByEmail !== expectedEmail) {
        throw new Error(
          `Placeholder ${placeholderName} claimed by ${claimedByEmail}, expected ${expectedEmail}`
        );
      }
      return { ok: true };
    }
    case 'assertPlaceholderUnclaimed': {
      const groupName = envOr(payload, 'GROUP_NAME')!;
      const placeholderName = envOr(payload, 'PLACEHOLDER_NAME')!;
      const { data } = await supabase
        .from('group_members')
        .select('user_id, groups!inner(name)')
        .eq('display_name', placeholderName)
        .eq('groups.name', groupName)
        .single();
      if (data?.user_id) {
        throw new Error(
          `Placeholder ${placeholderName} in ${groupName} IS claimed (expected unclaimed)`
        );
      }
      return { ok: true };
    }
    case 'countTextOccurrences': {
      throw new Error(
        'countTextOccurrences requires Maestro DOM context — consumer flow must switch to two named-testID assertVisible calls'
      );
    }

    // ─── Phase 2: Message seeding actions ────────────────────────────────────
    case 'seedMessage': {
      const groupName = envOr(payload, 'GROUP_NAME');
      const senderEmail = envOr(payload, 'SENDER_EMAIL');
      const body = envOr(payload, 'BODY') ?? 'Test message';
      if (!groupName || !senderEmail) {
        throw new Error('seedMessage requires GROUP_NAME and SENDER_EMAIL');
      }

      const { data: group, error: gErr } = await supabase
        .from('groups')
        .select('id')
        .eq('name', groupName)
        .single();
      if (gErr || !group) throw gErr ?? new Error(`Group not found: ${groupName}`);

      // Look up the sender user's auth uid via the public.users view
      const { data: senderUser, error: uErr } = await supabase
        .from('users')
        .select('id')
        .eq('email', senderEmail)
        .single();
      if (uErr || !senderUser) throw uErr ?? new Error(`Sender user not found: ${senderEmail}`);

      // Find the group_members row for this user in the group
      const { data: member, error: mErr } = await supabase
        .from('group_members')
        .select('id')
        .eq('group_id', group.id)
        .eq('user_id', senderUser.id)
        .single();
      if (mErr || !member) throw mErr ?? new Error(`Sender is not a member of group: ${groupName}`);

      const messageId = crypto.randomUUID();
      const { error: insertErr } = await supabase.from('messages').insert({
        id: messageId,
        group_id: group.id,
        member_id: member.id,
        body,
      });
      if (insertErr) throw insertErr;

      return { messageId };
    }

    case 'seedImageMessage': {
      // Inserts a message + an attachments row with a placeholder storage_path.
      // Actual image bytes are NOT uploaded (not required for flow structure E2E).
      // The RLS SELECT policy will render a broken image if the object doesn't exist;
      // that's acceptable for verifying flow structure in CI.
      const groupName = envOr(payload, 'GROUP_NAME');
      const senderEmail = envOr(payload, 'SENDER_EMAIL');
      const body = envOr(payload, 'BODY') ?? '';
      if (!groupName || !senderEmail) {
        throw new Error('seedImageMessage requires GROUP_NAME and SENDER_EMAIL');
      }

      const { data: group, error: gErr } = await supabase
        .from('groups')
        .select('id')
        .eq('name', groupName)
        .single();
      if (gErr || !group) throw gErr ?? new Error(`Group not found: ${groupName}`);

      const { data: senderUser, error: uErr } = await supabase
        .from('users')
        .select('id')
        .eq('email', senderEmail)
        .single();
      if (uErr || !senderUser) throw uErr ?? new Error(`Sender user not found: ${senderEmail}`);

      const { data: member, error: mErr } = await supabase
        .from('group_members')
        .select('id')
        .eq('group_id', group.id)
        .eq('user_id', senderUser.id)
        .single();
      if (mErr || !member) throw mErr ?? new Error(`Sender is not a member of group: ${groupName}`);

      const messageId = crypto.randomUUID();
      const { error: msgErr } = await supabase.from('messages').insert({
        id: messageId,
        group_id: group.id,
        member_id: member.id,
        body,
      });
      if (msgErr) throw msgErr;

      // Insert attachment row — message_id set immediately (no send_message RPC used here)
      const storagePath = `${group.id}/${messageId}/photo.jpg`;
      const { data: attachment, error: attErr } = await supabase
        .from('attachments')
        .insert({ storage_path: storagePath, kind: 'image', message_id: messageId })
        .select('id')
        .single();
      if (attErr) throw attErr;

      return { messageId, attachmentId: attachment?.id, storagePath };
    }

    case 'seedManyMessages': {
      // For pagination E2E — inserts N messages spanning several pages.
      // Seeding requires GROUP_NAME + SENDER_EMAIL. COUNT defaults to 60 (>50 = 2 pages).
      const groupName = envOr(payload, 'GROUP_NAME');
      const senderEmail = envOr(payload, 'SENDER_EMAIL');
      const count = parseInt(envOr(payload, 'COUNT') ?? '60', 10);
      if (!groupName || !senderEmail) {
        throw new Error('seedManyMessages requires GROUP_NAME and SENDER_EMAIL');
      }

      const { data: group, error: gErr } = await supabase
        .from('groups')
        .select('id')
        .eq('name', groupName)
        .single();
      if (gErr || !group) throw gErr ?? new Error(`Group not found: ${groupName}`);

      const { data: senderUser, error: uErr } = await supabase
        .from('users')
        .select('id')
        .eq('email', senderEmail)
        .single();
      if (uErr || !senderUser) throw uErr ?? new Error(`Sender user not found: ${senderEmail}`);

      const { data: member, error: mErr } = await supabase
        .from('group_members')
        .select('id')
        .eq('group_id', group.id)
        .eq('user_id', senderUser.id)
        .single();
      if (mErr || !member) throw mErr ?? new Error(`Sender is not a member of group: ${groupName}`);

      const insertedIds: string[] = [];
      // Stagger timestamps so ORDER BY created_at DESC is stable
      const nowMs = Date.now();
      for (let i = 0; i < count; i++) {
        const messageId = crypto.randomUUID();
        const createdAt = new Date(nowMs - i * 2000).toISOString(); // 2s apart
        const { error: iErr } = await supabase.from('messages').insert({
          id: messageId,
          group_id: group.id,
          member_id: member.id,
          body: `Seed message ${count - i}`,
          created_at: createdAt,
        });
        if (iErr) throw iErr;
        insertedIds.push(messageId);
      }

      return { count, firstMessageId: insertedIds[0] };
    }

    default:
      throw new Error(`Unknown ACTION: ${action}`);
  }
}

(async () => {
  const payload = await readStdinJSON();
  try {
    const result = await dispatch(payload);
    process.stdout.write(JSON.stringify(result));
    process.exit(0);
  } catch (err) {
    process.stderr.write(String((err as Error).message ?? err));
    process.exit(1);
  }
})();
