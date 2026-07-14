-- Wave 0 regression guard (Pitfall 1): Assert every public table has RLS enabled.
-- From RESEARCH.md line 1343 pattern.
DO $$
DECLARE
  offenders TEXT;
BEGIN
  SELECT string_agg(t.tablename, ', ') INTO offenders
  FROM pg_tables t
  JOIN pg_class c ON c.relname = t.tablename AND c.relnamespace = 'public'::regnamespace
  WHERE t.schemaname = 'public' AND NOT c.relrowsecurity;

  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Tables without RLS enabled: %', offenders;
  END IF;
END $$;
