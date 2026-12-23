-- Agent registry (EP-0501, EP-0501a). A draft agent version can be edited or deleted. Publishing needs a
-- complete contract, and a published version is immutable. Agents are platform reference data (no tenant
-- column), so the application role reaches them only through functions. Values such as the cost limit are
-- supplied by the owner at publish time; this migration defines none.

CREATE TABLE agent_versions (
  agent_id text NOT NULL CHECK (agent_id ~ '^[a-z][a-z0-9_]{2,39}$'),
  version int NOT NULL CHECK (version >= 1),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  display_name text CHECK (length(display_name) BETWEEN 1 AND 80),
  agent_role text CHECK (length(agent_role) BETWEEN 1 AND 80),
  department text CHECK (length(department) BETWEEN 1 AND 40),
  agent_group text CHECK (agent_group IN ('customer', 'platform')),
  department_color_role text CHECK (length(department_color_role) BETWEEN 1 AND 40),
  identity_glyph_ref text CHECK (length(identity_glyph_ref) BETWEEN 1 AND 120),
  allowed_tools text[],
  permission_scope text CHECK (length(permission_scope) BETWEEN 1 AND 200),
  input_schema_version text CHECK (length(input_schema_version) BETWEEN 1 AND 40),
  output_schema_version text CHECK (length(output_schema_version) BETWEEN 1 AND 40),
  timeout_seconds int CHECK (timeout_seconds > 0),
  retry_max int CHECK (retry_max >= 0),
  cost_limit_micros bigint CHECK (cost_limit_micros >= 0),
  escalation_rule text CHECK (length(escalation_rule) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  PRIMARY KEY (agent_id, version),
  -- A published version has every contract field. This holds even for a direct insert.
  CHECK (status = 'draft' OR (
    display_name IS NOT NULL AND agent_role IS NOT NULL AND department IS NOT NULL
    AND agent_group IS NOT NULL AND department_color_role IS NOT NULL AND identity_glyph_ref IS NOT NULL
    AND allowed_tools IS NOT NULL AND permission_scope IS NOT NULL
    AND input_schema_version IS NOT NULL AND output_schema_version IS NOT NULL
    AND timeout_seconds IS NOT NULL AND retry_max IS NOT NULL AND cost_limit_micros IS NOT NULL
    AND escalation_rule IS NOT NULL AND published_at IS NOT NULL
  )),
  CHECK ((status = 'published') = (published_at IS NOT NULL))
);

-- Published versions cannot be changed or removed. A new behaviour is a new version.
CREATE FUNCTION agent_version_guard() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'published' THEN
    RAISE EXCEPTION 'published agent versions are immutable' USING ERRCODE = '55000';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER agent_versions_immutable
  BEFORE UPDATE OR DELETE ON agent_versions
  FOR EACH ROW EXECUTE FUNCTION agent_version_guard();

-- Publishes a draft. Only a platform owner may publish, and the contract must be complete. The missing
-- fields are listed in the error so the owner can fix them.
CREATE FUNCTION publish_agent_version(p_token_hash text, p_agent_id text, p_version int)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_missing text[];
BEGIN
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS DISTINCT FROM 'platform_owner' THEN
    RAISE EXCEPTION 'only a platform owner can publish an agent' USING ERRCODE = '42501';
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

REVOKE EXECUTE ON FUNCTION publish_agent_version(text, text, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION publish_agent_version(text, text, int) TO episode_app;
