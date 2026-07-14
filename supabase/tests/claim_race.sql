-- Pitfall 5 regression guard: Concurrent double-claim — only first succeeds,
-- second returns NULL via the WHERE status='placeholder' AND user_id IS NULL guard.
BEGIN;
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password) VALUES
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'adder@r.local', '{"display_name":"Adder"}'::jsonb, 'x'),
    ('11111111-2222-3333-4444-555555555555', 'claimer1@r.local', '{"display_name":"C1"}'::jsonb, 'x'),
    ('66666666-7777-8888-9999-000000000000', 'claimer2@r.local', '{"display_name":"C2"}'::jsonb, 'x');

  SET LOCAL role = 'authenticated';
  SET LOCAL request.jwt.claim.sub = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

  DO $$
  DECLARE v_group UUID; v_bob UUID; v_token TEXT; v_first UUID; v_second UUID;
  BEGIN
    v_group := public.create_group_with_creator('R', 'USD');
    INSERT INTO public.group_members (group_id, display_name, status, user_id)
      VALUES (v_group, 'Bob', 'placeholder', NULL) RETURNING id INTO v_bob;
    SELECT token INTO v_token FROM public.member_claim_links WHERE group_member_id = v_bob;

    -- Claimer 1 succeeds
    SET LOCAL request.jwt.claim.sub = '11111111-2222-3333-4444-555555555555';
    v_first := public.claim_placeholder(v_token);
    IF v_first IS NULL THEN RAISE EXCEPTION 'First claim should have succeeded'; END IF;

    -- Claimer 2 must fail (returns NULL)
    SET LOCAL request.jwt.claim.sub = '66666666-7777-8888-9999-000000000000';
    v_second := public.claim_placeholder(v_token);
    IF v_second IS NOT NULL THEN RAISE EXCEPTION 'Second claim on same token should return NULL, got %', v_second; END IF;
  END $$;
ROLLBACK;
