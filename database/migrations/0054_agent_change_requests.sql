-- Team Leader change requests (EP-0505). A leader rejects an output with a typed request naming the unmet criteria. Each request is
-- stored against the run and the attempt it sent back, so the next attempt can be re-run with the full history. Records are
-- append-only. Tenant data: RLS applies, and the function checks membership and role first.

CREATE TABLE agent_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  run_id uuid NOT NULL REFERENCES agent_task_runs(id) ON DELETE CASCADE,
  attempt int NOT NULL CHECK (attempt >= 1),
  unmet_criteria text[] NOT NULL CHECK (cardinality(unmet_criteria) >= 1),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 1000),
  requested_by uuid NOT NULL REFERENCES users(id),
  requested_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, attempt)
);

ALTER TABLE agent_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_change_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_change_requests_tenant ON agent_change_requests
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION agent_change_requests_immutable() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'change requests are append-only' USING ERRCODE = '55000';
END
$$;

CREATE TRIGGER agent_change_requests_no_update
  BEFORE UPDATE OR DELETE ON agent_change_requests
  FOR EACH ROW EXECUTE FUNCTION agent_change_requests_immutable();

CREATE FUNCTION record_change_request(p_token_hash text, p_org uuid, p_run uuid, p_attempt int, p_criteria text[], p_reason text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_run_status text;
  v_id uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to request a change' USING ERRCODE = '42501';
  END IF;
  SELECT r.status INTO v_run_status FROM agent_task_runs r WHERE r.id = p_run AND r.org_id = p_org;
  IF v_run_status IS NULL THEN
    RAISE EXCEPTION 'run not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO agent_change_requests (org_id, run_id, attempt, unmet_criteria, reason, requested_by)
  VALUES (p_org, p_run, p_attempt, p_criteria, p_reason, v_actor)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

CREATE FUNCTION change_request_history(p_token_hash text, p_org uuid, p_run uuid)
RETURNS TABLE (attempt int, unmet_criteria text[], reason text, requested_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT a.user_id INTO v_actor FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to read change requests' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT c.attempt, c.unmet_criteria, c.reason, c.requested_at
    FROM agent_change_requests c
    WHERE c.run_id = p_run AND c.org_id = p_org
    ORDER BY c.attempt;
END
$$;

REVOKE EXECUTE ON FUNCTION agent_change_requests_immutable() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_change_request(text, uuid, uuid, int, text[], text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION change_request_history(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION record_change_request(text, uuid, uuid, int, text[], text) TO episode_app;
GRANT EXECUTE ON FUNCTION change_request_history(text, uuid, uuid) TO episode_app;
