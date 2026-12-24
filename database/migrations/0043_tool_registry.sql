-- Persisted tool registry (EP-0507). Tool definitions are platform configuration, not tenant data, so the table
-- has no organization column. Rows are append-only: the application role can read them, and only a platform
-- owner can register a new tool through the function below. A registered tool cannot be changed or removed,
-- so an agent contract cannot silently gain a tool whose risk or autonomy was altered later.

CREATE TABLE agent_tools (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_.]{1,79}$'),
  agent_group text NOT NULL CHECK (agent_group IN ('customer', 'platform')),
  risk_level text NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  required_permissions text[] NOT NULL DEFAULT '{}',
  autonomy text NOT NULL CHECK (autonomy IN ('autonomous', 'approval_required', 'restricted')),
  registered_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION register_agent_tool(p_platform_token text, p_id text, p_group text, p_risk text, p_permissions text[], p_autonomy text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_platform_token) AS r;
  IF v_role IS DISTINCT FROM 'platform_owner' THEN
    RAISE EXCEPTION 'only a platform owner can register an agent tool' USING ERRCODE = '42501';
  END IF;
  INSERT INTO agent_tools (id, agent_group, risk_level, required_permissions, autonomy)
  VALUES (p_id, p_group, p_risk, coalesce(p_permissions, '{}'), p_autonomy);
END
$$;

REVOKE ALL ON agent_tools FROM PUBLIC;
GRANT SELECT ON agent_tools TO episode_app;
REVOKE EXECUTE ON FUNCTION register_agent_tool(text, text, text, text, text[], text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register_agent_tool(text, text, text, text, text[], text) TO episode_app;
