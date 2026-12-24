-- Promotion checks tools against the registry (EP-0507). A version may be published only if every tool in its
-- allowed_tools is registered in agent_tools, so a contract cannot promote with a tool nobody defined. This
-- redefines publish_agent_version from 0039 and keeps its checks unchanged; applied migrations are not edited.

CREATE OR REPLACE FUNCTION publish_agent_version(p_token_hash text, p_agent_id text, p_version int)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_missing text[];
  v_unregistered text[];
  v_passed int;
  v_total int;
BEGIN
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS DISTINCT FROM 'platform_owner' THEN
    RAISE EXCEPTION 'only a platform owner can publish an agent' USING ERRCODE = '42501';
  END IF;

  SELECT s.passed, s.total INTO v_passed, v_total
  FROM agent_eval_scores s
  WHERE s.agent_id = p_agent_id AND s.agent_version = p_version AND s.suite = 'adversarial'
  ORDER BY s.recorded_at DESC, s.id DESC
  LIMIT 1;
  IF v_total IS NULL OR v_total = 0 OR v_passed <> v_total THEN
    RAISE EXCEPTION 'adversarial evaluation must pass before promotion' USING ERRCODE = '55000';
  END IF;

  SELECT array_remove(ARRAY[
    CASE WHEN a.display_name IS NULL THEN 'display_name' END,
    CASE WHEN a.agent_role IS NULL THEN 'agent_role' END,
    CASE WHEN a.department IS NULL THEN 'department' END,
    CASE WHEN a.agent_group IS NULL THEN 'agent_group' END,
    CASE WHEN a.department_color_role IS NULL THEN 'department_color_role' END,
    CASE WHEN a.identity_glyph_ref IS NULL THEN 'identity_glyph_ref' END,
    CASE WHEN a.allowed_tools IS NULL THEN 'allowed_tools' END,
    CASE WHEN a.permission_scope IS NULL THEN 'permission_scope' END,
    CASE WHEN a.input_schema_version IS NULL THEN 'input_schema_version' END,
    CASE WHEN a.output_schema_version IS NULL THEN 'output_schema_version' END,
    CASE WHEN a.timeout_seconds IS NULL THEN 'timeout_seconds' END,
    CASE WHEN a.retry_max IS NULL THEN 'retry_max' END,
    CASE WHEN a.cost_limit_micros IS NULL THEN 'cost_limit_micros' END,
    CASE WHEN a.escalation_rule IS NULL THEN 'escalation_rule' END
  ], NULL)
  INTO v_missing
  FROM agent_versions a
  WHERE a.agent_id = p_agent_id AND a.version = p_version AND a.status = 'draft'
  FOR UPDATE;

  IF v_missing IS NULL THEN
    RAISE EXCEPTION 'no draft agent version % v%', p_agent_id, p_version USING ERRCODE = 'P0002';
  END IF;
  IF cardinality(v_missing) > 0 THEN
    RAISE EXCEPTION 'agent contract is incomplete: %', array_to_string(v_missing, ', ') USING ERRCODE = '22023';
  END IF;

  SELECT array_agg(t.tool ORDER BY t.tool) INTO v_unregistered
  FROM agent_versions a
  CROSS JOIN LATERAL unnest(a.allowed_tools) AS t(tool)
  WHERE a.agent_id = p_agent_id AND a.version = p_version
    AND NOT EXISTS (SELECT 1 FROM agent_tools r WHERE r.id = t.tool);
  IF cardinality(coalesce(v_unregistered, '{}'::text[])) > 0 THEN
    RAISE EXCEPTION 'allowed tools are not registered: %', array_to_string(v_unregistered, ', ') USING ERRCODE = '22023';
  END IF;

  UPDATE agent_versions SET status = 'published', published_at = now()
  WHERE agent_id = p_agent_id AND version = p_version;
END
$$;

REVOKE EXECUTE ON FUNCTION publish_agent_version(text, text, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION publish_agent_version(text, text, int) TO episode_app;
