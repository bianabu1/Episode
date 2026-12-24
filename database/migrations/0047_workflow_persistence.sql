-- Workflow definitions and runs in the database (EP-0701, EP-0702). A published version is immutable, and an edit is a new version.
-- A run records the exact version it started on and never follows later edits. Tenant data: RLS applies, and every function checks
-- membership and role first. Graph validity (acyclic, known dependencies) is checked by the application before publish, and the
-- database stores only the validated definition.

CREATE TABLE workflow_versions (
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  workflow_id text NOT NULL CHECK (length(workflow_id) BETWEEN 1 AND 120),
  version int NOT NULL CHECK (version >= 1),
  definition jsonb NOT NULL CHECK (jsonb_typeof(definition) = 'object'),
  published_by uuid NOT NULL REFERENCES users(id),
  published_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, workflow_id, version)
);

ALTER TABLE workflow_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY workflow_versions_tenant ON workflow_versions
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION workflow_versions_immutable() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'a published workflow version is immutable' USING ERRCODE = '42501';
END
$$;

CREATE TRIGGER workflow_versions_no_change
  BEFORE UPDATE OR DELETE ON workflow_versions
  FOR EACH ROW EXECUTE FUNCTION workflow_versions_immutable();

CREATE TABLE workflow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  workflow_id text NOT NULL,
  version int NOT NULL,
  started_by uuid NOT NULL REFERENCES users(id),
  started_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, workflow_id, version) REFERENCES workflow_versions (org_id, workflow_id, version)
);

ALTER TABLE workflow_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY workflow_runs_tenant ON workflow_runs
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION publish_workflow_version(p_token_hash text, p_org uuid, p_workflow text, p_definition jsonb)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_next int;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to publish a workflow' USING ERRCODE = '42501';
  END IF;
  SELECT coalesce(max(w.version), 0) + 1 INTO v_next FROM workflow_versions w WHERE w.org_id = p_org AND w.workflow_id = p_workflow;
  INSERT INTO workflow_versions (org_id, workflow_id, version, definition, published_by)
  VALUES (p_org, p_workflow, v_next, p_definition, v_actor);
  RETURN v_next;
END
$$;

-- Starts a run on the version given, which must already be published for the organization.
CREATE FUNCTION start_workflow_run(p_token_hash text, p_org uuid, p_workflow text, p_version int) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_id uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to start a workflow run' USING ERRCODE = '42501';
  END IF;
  INSERT INTO workflow_runs (org_id, workflow_id, version, started_by)
  VALUES (p_org, p_workflow, p_version, v_actor)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

-- Returns the definition a run is pinned to, for any member of the organization.
CREATE FUNCTION run_definition(p_token_hash text, p_org uuid, p_run uuid) RETURNS TABLE (version int, definition jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT a.user_id INTO v_actor FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not a member of this organization' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT w.version, w.definition
    FROM workflow_runs r
    JOIN workflow_versions w ON w.org_id = r.org_id AND w.workflow_id = r.workflow_id AND w.version = r.version
    WHERE r.id = p_run AND r.org_id = p_org;
END
$$;

REVOKE EXECUTE ON FUNCTION workflow_versions_immutable() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION publish_workflow_version(text, uuid, text, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION start_workflow_run(text, uuid, text, int) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION run_definition(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION publish_workflow_version(text, uuid, text, jsonb) TO episode_app;
GRANT EXECUTE ON FUNCTION start_workflow_run(text, uuid, text, int) TO episode_app;
GRANT EXECUTE ON FUNCTION run_definition(text, uuid, uuid) TO episode_app;
GRANT SELECT, INSERT ON workflow_versions TO episode_app;
GRANT SELECT, INSERT ON workflow_runs TO episode_app;
