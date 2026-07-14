-- GRP-06 regression guard: RLS scoping on public.groups prevents non-member reads.
BEGIN;
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password) VALUES
    ('rlsg1111-0000-0000-0000-000000000001', 'ga@rls.local', '{"display_name":"GA"}'::jsonb, 'x'),
    ('rlsg2222-0000-0000-0000-000000000002', 'gb@rls.local', '{"display_name":"GB"}'::jsonb, 'x');
  SET LOCAL role = 'authenticated';
  SET LOCAL request.jwt.claim.sub = 'rlsg1111-0000-0000-0000-000000000001';

  DO $$
  DECLARE v_group UUID; v_count INT;
  BEGIN
    v_group := public.create_group_with_creator('Only A', 'USD');

    SET LOCAL request.jwt.claim.sub = 'rlsg2222-0000-0000-0000-000000000002';
    SELECT count(*) INTO v_count FROM public.groups WHERE id = v_group;
    IF v_count != 0 THEN RAISE EXCEPTION 'RLS leak on groups: B saw a group they are not in'; END IF;
  END $$;
ROLLBACK;
