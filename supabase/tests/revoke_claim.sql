-- D-15 regression guard: Wrong-hands recovery — after a wrong person claims,
-- another member can revoke the claim, resetting the placeholder and rotating the token.
BEGIN;
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password) VALUES
    ('aaaaeeee-0000-0000-0000-000000000001', 'adder@rv.local', '{"display_name":"Adder"}'::jsonb, 'x'),
    ('aaaaeeee-0000-0000-0000-000000000002', 'wrong@rv.local', '{"display_name":"Wrong"}'::jsonb, 'x');
  SET LOCAL role = 'authenticated';
  SET LOCAL request.jwt.claim.sub = 'aaaaeeee-0000-0000-0000-000000000001';

  DO $$
  DECLARE v_group UUID; v_bob UUID; v_token TEXT; v_new_token TEXT;
  BEGIN
    v_group := public.create_group_with_creator('Rv', 'USD');
    INSERT INTO public.group_members (group_id, display_name, status, user_id)
      VALUES (v_group, 'Bob', 'placeholder', NULL) RETURNING id INTO v_bob;
    SELECT token INTO v_token FROM public.member_claim_links WHERE group_member_id = v_bob;

    -- Wrong person claims
    SET LOCAL request.jwt.claim.sub = 'aaaaeeee-0000-0000-0000-000000000002';
    PERFORM public.claim_placeholder(v_token);

    -- Adder revokes
    SET LOCAL request.jwt.claim.sub = 'aaaaeeee-0000-0000-0000-000000000001';
    v_new_token := public.revoke_placeholder_claim(v_bob);

    IF v_new_token IS NULL OR v_new_token = v_token THEN RAISE EXCEPTION 'Revoke did not generate a new token'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE id = v_bob AND status = 'placeholder' AND user_id IS NULL) THEN
      RAISE EXCEPTION 'Placeholder not reset to unclaimed';
    END IF;
  END $$;
ROLLBACK;
