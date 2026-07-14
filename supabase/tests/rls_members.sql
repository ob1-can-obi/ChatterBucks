-- GRP-05 regression guard: RLS scoping on public.group_members prevents non-member reads.
BEGIN;
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password) VALUES
    ('rls11111-0000-0000-0000-000000000001', 'a@rls.local', '{"display_name":"A"}'::jsonb, 'x'),
    ('rls22222-0000-0000-0000-000000000002', 'b@rls.local', '{"display_name":"B"}'::jsonb, 'x');
  SET LOCAL role = 'authenticated';
  SET LOCAL request.jwt.claim.sub = 'rls11111-0000-0000-0000-000000000001';

  DO $$
  DECLARE v_group_a UUID; v_visible_count INT;
  BEGIN
    v_group_a := public.create_group_with_creator('A group', 'USD');

    -- B is not a member — should see 0 rows via RLS
    SET LOCAL request.jwt.claim.sub = 'rls22222-0000-0000-0000-000000000002';
    SELECT count(*) INTO v_visible_count FROM public.group_members WHERE group_id = v_group_a;
    IF v_visible_count != 0 THEN
      RAISE EXCEPTION 'RLS leak: B saw % member rows in a group they are not in', v_visible_count;
    END IF;
  END $$;
ROLLBACK;
