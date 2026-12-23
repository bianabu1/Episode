-- Human approval gates (EP-0508). An approval is a persisted record bound to one agent version and one payload
-- hash. The requester cannot decide their own request (separation of duties, ADR 0017). An approval is
-- valid only while pending-to-approved, unexpired, and for the same version and payload. Tenant data: RLS
-- applies, and every access goes through functions that check membership first.

CREATE TABLE agent_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  task_ref text NOT NULL CHECK (length(task_ref) BETWEEN 1 AND 120),
  agent_id text NOT NULL CHECK (agent_id ~ '^[a-z][a-z0-9_]{2,39}$'),
  agent_version int NOT NULL CHECK (agent_version >= 1),
  tool_id text NOT NULL CHECK (length(tool_id) BETWEEN 1 AND 80),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  requested_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  expires_at timestamptz NOT NULL,
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_note text CHECK (decision_note IS NULL OR length(decision_note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Separation of duties: the requester can never be the decider, even for a direct write.
  CHECK (decided_by IS NULL OR decided_by <> requested_by),
  -- A decision is recorded exactly when the status is not pending.
  CHECK ((status = 'pending') = (decided_by IS NULL AND decided_at IS NULL))
);

CREATE INDEX agent_approvals_org_idx ON agent_approvals (org_id, created_at);

ALTER TABLE agent_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_approvals FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_approvals_tenant ON agent_approvals
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Any member can request an approval for their own organization's task.
CREATE FUNCTION request_agent_approval(
  p_token_hash text,
  p_org uuid,
  p_task_ref text,
  p_agent_id text,
  p_agent_version int,
  p_tool_id text,
  p_payload_sha256 text,
  p_expires_at timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_id uuid;
BEGIN
  SELECT a.user_id INTO v_actor FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not a member of that organization' USING ERRCODE = '42501';
  END IF;
  IF p_expires_at <= now() THEN
    RAISE EXCEPTION 'an approval must expire in the future' USING ERRCODE = '22023';
  END IF;
  INSERT INTO agent_approvals (org_id, task_ref, agent_id, agent_version, tool_id, payload_sha256, requested_by, expires_at)
  VALUES (p_org, p_task_ref, p_agent_id, p_agent_version, p_tool_id, p_payload_sha256, v_actor, p_expires_at)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

-- Only an owner or admin, other than the requester, may decide, and only while pending and unexpired.
CREATE FUNCTION decide_agent_approval(p_token_hash text, p_org uuid, p_approval uuid, p_decision text, p_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_requester uuid;
  v_status text;
  v_expires timestamptz;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR v_role NOT IN ('organization_owner', 'organization_admin') THEN
    RAISE EXCEPTION 'only an owner or admin can decide an approval' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'decision must be approved or rejected' USING ERRCODE = '22023';
  END IF;

  SELECT ap.requested_by, ap.status, ap.expires_at INTO v_requester, v_status, v_expires
  FROM agent_approvals ap WHERE ap.id = p_approval AND ap.org_id = p_org FOR UPDATE;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'approval not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_requester = v_actor THEN
    RAISE EXCEPTION 'the requester cannot decide their own approval' USING ERRCODE = '42501';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'approval is already decided' USING ERRCODE = '55000';
  END IF;
  IF v_expires <= now() THEN
    RAISE EXCEPTION 'approval has expired' USING ERRCODE = '55000';
  END IF;

  UPDATE agent_approvals
  SET status = p_decision, decided_by = v_actor, decided_at = now(), decision_note = p_note
  WHERE id = p_approval;
END
$$;

-- The agent may resume only if this exact approval is approved, unexpired, and bound to the same agent
-- version and payload. Any mismatch returns false, and the agent stays in WAITING_APPROVAL.
CREATE FUNCTION agent_may_resume(p_token_hash text, p_org uuid, p_approval uuid, p_agent_version int, p_payload_sha256 text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_ok boolean;
BEGIN
  SELECT a.user_id INTO v_actor FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RETURN false;
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM agent_approvals ap
    WHERE ap.id = p_approval AND ap.org_id = p_org
      AND ap.status = 'approved' AND ap.expires_at > now()
      AND ap.agent_version = p_agent_version AND ap.payload_sha256 = p_payload_sha256
  ) INTO v_ok;
  RETURN v_ok;
END
$$;

REVOKE EXECUTE ON FUNCTION request_agent_approval(text, uuid, text, text, int, text, text, timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION decide_agent_approval(text, uuid, uuid, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION agent_may_resume(text, uuid, uuid, int, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION request_agent_approval(text, uuid, text, text, int, text, text, timestamptz) TO episode_app;
GRANT EXECUTE ON FUNCTION decide_agent_approval(text, uuid, uuid, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION agent_may_resume(text, uuid, uuid, int, text) TO episode_app;
