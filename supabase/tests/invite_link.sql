-- GRP-02 regression guard: rotate_group_invite creates a fresh token AND revokes the old.
BEGIN;
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password)
  VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'inviter@test.local', '{"display_name":"Inviter"}'::jsonb, 'x');
  SET LOCAL role = 'authenticated';
  SET LOCAL request.jwt.claim.sub = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  DO $$
  DECLARE v_group UUID; v_token1 TEXT; v_token2 TEXT;
  BEGIN
    v_group := public.create_group_with_creator('T', 'USD');
    SELECT token INTO v_token1 FROM public.group_invites WHERE group_id = v_group AND revoked_at IS NULL;
    v_token2 := public.rotate_group_invite(v_group);
    IF v_token1 = v_token2 THEN RAISE EXCEPTION 'Rotate did not produce a new token'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.group_invites WHERE token = v_token1 AND revoked_at IS NOT NULL) THEN
      RAISE EXCEPTION 'Old token not revoked';
    END IF;
  END $$;
ROLLBACK;
