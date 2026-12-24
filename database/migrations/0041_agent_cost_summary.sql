-- Per-tenant cost accounting for agent runs (EP-0509). Each run already records what it spent; this sums
-- those totals per agent for one organization, for agency roles only. Tenant data: the function checks
-- membership first and filters by organization explicitly.

CREATE FUNCTION agent_cost_summary(p_token_hash text, p_org uuid)
RETURNS TABLE (agent_id text, run_count bigint, total_cost_micros bigint, escalated_runs bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_actor uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to read agent costs' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT r.agent_id,
           count(*)::bigint,
           coalesce(sum(r.cost_spent_micros), 0)::bigint,
           count(*) FILTER (WHERE r.escalated)::bigint
    FROM agent_task_runs r
    WHERE r.org_id = p_org
    GROUP BY r.agent_id
    ORDER BY r.agent_id;
END
$$;

REVOKE EXECUTE ON FUNCTION agent_cost_summary(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION agent_cost_summary(text, uuid) TO episode_app;
