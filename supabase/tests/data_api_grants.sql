-- Wave 0 regression guard (Pitfall 2): Assert every Phase 1 client-touched table
-- has SELECT grant to `authenticated` (2026-05-30 Supabase default).
DO $$
DECLARE
  missing TEXT;
BEGIN
  WITH required(tablename) AS (
    VALUES ('users'), ('groups'), ('group_members'), ('group_invites'), ('member_claim_links')
  )
  SELECT string_agg(r.tablename, ', ') INTO missing
  FROM required r
  WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
    WHERE grantee = 'authenticated'
      AND table_schema = 'public'
      AND table_name = r.tablename
      AND privilege_type = 'SELECT'
  );
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'Tables missing SELECT grant to authenticated: %', missing;
  END IF;
END $$;
