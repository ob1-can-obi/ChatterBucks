-- GRP-03 + Pitfall 4 regression guard: Two placeholders with the same display_name
-- in the same group both succeed; each auto-gets a distinct claim link.
BEGIN;
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password)
  VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'adder@test.local', '{"display_name":"Adder"}'::jsonb, 'x');
  SET LOCAL role = 'authenticated';
  SET LOCAL request.jwt.claim.sub = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

  DO $$
  DECLARE v_group UUID; v_bob1 UUID; v_bob2 UUID;
  BEGIN
    v_group := public.create_group_with_creator('Trip', 'USD');
    INSERT INTO public.group_members (group_id, display_name, status, user_id)
      VALUES (v_group, 'Bob', 'placeholder', NULL) RETURNING id INTO v_bob1;
    INSERT INTO public.group_members (group_id, display_name, status, user_id)
      VALUES (v_group, 'Bob', 'placeholder', NULL) RETURNING id INTO v_bob2;
    IF v_bob1 = v_bob2 THEN RAISE EXCEPTION 'Two placeholders got same id'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.member_claim_links WHERE group_member_id = v_bob1 AND revoked_at IS NULL AND claimed_at IS NULL) THEN
      RAISE EXCEPTION 'Claim link not auto-generated for Bob1';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.member_claim_links WHERE group_member_id = v_bob2 AND revoked_at IS NULL AND claimed_at IS NULL) THEN
      RAISE EXCEPTION 'Claim link not auto-generated for Bob2';
    END IF;
  END $$;
ROLLBACK;
