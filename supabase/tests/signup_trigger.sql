-- Pitfall 3 regression guard: All 3 signup paths produce a public.users profile row.
-- We simulate by inserting directly into auth.users (test-only privilege — Supabase test DB).
BEGIN;
  -- Path 1: email/password with display_name in metadata
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password)
  VALUES ('11111111-1111-1111-1111-111111111111', 'ep-with-name@test.local',
          '{"display_name":"Alice EP"}'::jsonb, 'x');
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = '11111111-1111-1111-1111-111111111111' AND display_name = 'Alice EP') THEN
    RAISE EXCEPTION 'Path 1 failed: email/pw with display_name should create profile with display_name=Alice EP';
  END IF;

  -- Path 2: email/password with NO display_name → falls back to email prefix
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password)
  VALUES ('22222222-2222-2222-2222-222222222222', 'noname@test.local', '{}'::jsonb, 'x');
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = '22222222-2222-2222-2222-222222222222' AND display_name = 'noname') THEN
    RAISE EXCEPTION 'Path 2 failed: no display_name should fall back to email prefix';
  END IF;

  -- Path 3: Google OAuth (full_name + avatar_url in metadata)
  INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password)
  VALUES ('33333333-3333-3333-3333-333333333333', 'oauth@test.local',
          '{"full_name":"Charlie Google","avatar_url":"http://x/c.jpg"}'::jsonb, 'x');
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = '33333333-3333-3333-3333-333333333333' AND display_name = 'Charlie Google' AND avatar_url = 'http://x/c.jpg') THEN
    RAISE EXCEPTION 'Path 3 failed: OAuth full_name should be captured as display_name AND avatar_url';
  END IF;
ROLLBACK;
