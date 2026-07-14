-- Wave 0 regression guard (Shared Pattern 6): Assert no money column is float/double/real.
-- Rate columns (fx_rate_used, fx_rates.rate) are allowed numeric(20,10) — a rate is not a monetary amount.
DO $$
DECLARE
  offenders TEXT;
BEGIN
  -- Check 1: no floating-point on amount/cents/share columns
  SELECT string_agg(table_name || '.' || column_name || ' (' || data_type || ')', ', ') INTO offenders
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND column_name ~ '(amount|cents|share)'
    AND data_type IN ('real', 'double precision');
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Money columns using floating-point types: %', offenders;
  END IF;

  -- Check 2: verify amount_original / amount_group_currency / amount_cents / share_cents ARE bigint
  SELECT string_agg(table_name || '.' || column_name || ' (' || data_type || ')', ', ') INTO offenders
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND column_name IN ('amount_original', 'amount_group_currency', 'amount_cents', 'share_cents')
    AND data_type != 'bigint';
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Money columns not bigint: %', offenders;
  END IF;
END $$;
