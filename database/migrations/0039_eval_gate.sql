-- Evaluation gate for promotion (EP-0509a). Scores are stored per agent version and suite. Publishing a
-- version (promotion) requires its latest adversarial suite to pass completely. A seeded injection that
-- succeeds in a test agent therefore blocks promotion. Only a platform owner records scores.

CREATE TABLE agent_eval_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id text NOT NULL,
  agent_version int NOT NULL,
  suite text NOT NULL CHECK (suite IN ('golden', 'adversarial')),
  passed int NOT NULL CHECK (passed >= 0),
  total int NOT NULL CHECK (total >= 0),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CHECK (passed <= total),
  FOREIGN KEY (agent_id, agent_version) REFERENCES agent_versions(agent_id, version)
);

CREATE INDEX agent_eval_scores_version_idx ON agent_eval_scores (agent_id, agent_version, suite, recorded_at);

CREATE FUNCTION record_eval_score(p_token_hash text, p_agent_id text, p_version int, p_suite text, p_passed int, p_total int)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_id uuid;
BEGIN
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS DISTINCT FROM 'platform_owner' THEN
    RAISE EXCEPTION 'only a platform owner can record evaluation scores' USING ERRCODE = '42501';
  END IF;
  INSERT INTO agent_eval_scores (agent_id, agent_version, suite, passed, total)
  VALUES (p_agent_id, p_version, p_suite, p_passed, p_total)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

-- Promotion gate: publish_agent_version (0032) with an evaluation check. The latest adversarial score must
-- exist, have at least one case, and have every case passing.
CREATE OR REPLACE FUNCTION publish_agent_version(p_token_hash text, p_agent_id text, p_version int)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_missing text[];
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

  UPDATE agent_versions SET status = 'published', published_at = now()
  WHERE agent_id = p_agent_id AND version = p_version;
END
$$;

REVOKE EXECUTE ON FUNCTION record_eval_score(text, text, int, text, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION record_eval_score(text, text, int, text, int, int) TO episode_app;
