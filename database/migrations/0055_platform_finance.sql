-- Platform finance reads (EP-0907, EP-0906). Figures across all organizations, for platform owners and administrators only. Platform
-- support cannot read finance. The period is YYYY-MM. Failure costs are counted by the month the settlement was recorded.

CREATE FUNCTION platform_finance_totals(p_token_hash text, p_period text)
RETURNS TABLE (finalized_cents bigint, unmatched_records bigint, unmatched_export_lines bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
BEGIN
  IF p_period !~ '^[0-9]{4}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'period must be YYYY-MM' USING ERRCODE = '22023';
  END IF;
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS NULL OR v_role NOT IN ('platform_owner', 'platform_administrator') THEN
    RAISE EXCEPTION 'not authorized to read platform finance' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH finalized AS (
    SELECT c.org_id, c.job_id, c.provider, c.amount_cents FROM cost_records c
    WHERE c.period = p_period AND c.kind = 'finalized'),
  matched AS (
    SELECT f.org_id, f.job_id, f.provider, f.amount_cents AS ours, u.amount_cents AS theirs
    FROM finalized f
    LEFT JOIN provider_usage_lines u ON u.org_id = f.org_id AND u.job_id = f.job_id AND u.provider = f.provider AND u.period = p_period),
  export_only AS (
    SELECT u.org_id, u.job_id FROM provider_usage_lines u
    WHERE u.period = p_period
      AND NOT EXISTS (SELECT 1 FROM cost_records c WHERE c.org_id = u.org_id AND c.job_id = u.job_id AND c.kind = 'finalized' AND c.period = p_period))
  SELECT
    COALESCE((SELECT sum(amount_cents) FROM finalized), 0)::bigint,
    (SELECT count(*) FROM matched m WHERE m.theirs IS NULL OR m.theirs <> m.ours)::bigint,
    (SELECT count(*) FROM export_only)::bigint;
END
$$;

CREATE FUNCTION platform_failure_costs(p_token_hash text, p_period text)
RETURNS TABLE (provider text, model text, content_type text, unrecovered_credits bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
BEGIN
  IF p_period !~ '^[0-9]{4}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'period must be YYYY-MM' USING ERRCODE = '22023';
  END IF;
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS NULL OR v_role NOT IN ('platform_owner', 'platform_administrator') THEN
    RAISE EXCEPTION 'not authorized to read platform finance' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT s.provider, s.model, s.content_type, sum(s.unrecovered_credits)::bigint
    FROM failure_settlements s
    WHERE to_char(s.at, 'YYYY-MM') = p_period
    GROUP BY s.provider, s.model, s.content_type
    HAVING sum(s.unrecovered_credits) > 0
    ORDER BY s.provider, s.model, s.content_type;
END
$$;

REVOKE EXECUTE ON FUNCTION platform_finance_totals(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION platform_failure_costs(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform_finance_totals(text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION platform_failure_costs(text, text) TO episode_app;
