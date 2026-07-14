-- GRP-01 regression guard: create_group_with_creator atomically inserts
-- group + creator (claimed) + reusable invite link.
BEGIN;
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password)
  VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'creator@test.local', '{"display_name":"Creator"}'::jsonb, 'x');

  -- Simulate authenticated context
  SET LOCAL role = 'authenticated';
  SET LOCAL request.jwt.claim.sub = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

  DO $$
  DECLARE v_group UUID;
  BEGIN
    v_group := public.create_group_with_creator('Test Trip', 'USD');
    IF v_group IS NULL THEN RAISE EXCEPTION 'create_group_with_creator returned NULL'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.groups WHERE id = v_group AND name = 'Test Trip' AND settlement_currency = 'USD') THEN
      RAISE EXCEPTION 'Group row not created correctly';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_id = v_group AND user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' AND status = 'claimed') THEN
      RAISE EXCEPTION 'Creator not added as claimed member';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.group_invites WHERE group_id = v_group AND revoked_at IS NULL) THEN
      RAISE EXCEPTION 'Reusable invite link not created';
    END IF;
  END $$;
ROLLBACK;
