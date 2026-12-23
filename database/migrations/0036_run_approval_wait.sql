-- Approval wiring for agent runs (EP-0508 with EP-0509). A run that needs a human decision records the
-- approval it is waiting for and stops accepting events (WAITING_APPROVAL). It resumes only when that
-- approval is in effect for the run's agent version and payload, as checked by agent_may_resume (0033).
-- The waiting approval is a column, not a new status, so the run status constraint is unchanged.

ALTER TABLE agent_task_runs ADD COLUMN waiting_approval_id uuid REFERENCES agent_approvals(id);

CREATE FUNCTION wait_for_approval(p_token_hash text, p_org uuid, p_run uuid, p_approval uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_actor uuid;
  v_status text;
  v_waiting uuid;
  v_seq int;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to wait for an approval' USING ERRCODE = '42501';
  END IF;
  SELECT r.status, r.waiting_approval_id INTO v_status, v_waiting
  FROM agent_task_runs r WHERE r.id = p_run AND r.org_id = p_org FOR UPDATE;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'run not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_status <> 'running' OR v_waiting IS NOT NULL THEN
    RAISE EXCEPTION 'run is not running' USING ERRCODE = '55000';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM agent_approvals ap WHERE ap.id = p_approval AND ap.org_id = p_org) THEN
    RAISE EXCEPTION 'approval not found' USING ERRCODE = 'P0002';
  END IF;
  UPDATE agent_task_runs SET waiting_approval_id = p_approval WHERE id = p_run;
  SELECT coalesce(max(e.seq), 0) + 1 INTO v_seq FROM agent_run_events e WHERE e.run_id = p_run;
  INSERT INTO agent_run_events (run_id, org_id, seq, event_type, payload)
  VALUES (p_run, p_org, v_seq, 'decision', jsonb_build_object('waiting_for_approval', p_approval));
END
$$;

-- Resumes only if the approval the run waits for is in effect for this version and payload.
CREATE FUNCTION resume_run(p_token_hash text, p_org uuid, p_run uuid, p_agent_version int, p_payload_sha256 text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_actor uuid;
  v_waiting uuid;
  v_seq int;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to resume a run' USING ERRCODE = '42501';
  END IF;
  SELECT r.waiting_approval_id INTO v_waiting FROM agent_task_runs r
  WHERE r.id = p_run AND r.org_id = p_org AND r.status = 'running' FOR UPDATE;
  IF v_waiting IS NULL THEN
    RAISE EXCEPTION 'run is not waiting for an approval' USING ERRCODE = '55000';
  END IF;
  IF NOT agent_may_resume(p_token_hash, p_org, v_waiting, p_agent_version, p_payload_sha256) THEN
    RAISE EXCEPTION 'the approval is not in effect for this run' USING ERRCODE = '42501';
  END IF;
  UPDATE agent_task_runs SET waiting_approval_id = NULL WHERE id = p_run;
  SELECT coalesce(max(e.seq), 0) + 1 INTO v_seq FROM agent_run_events e WHERE e.run_id = p_run;
  INSERT INTO agent_run_events (run_id, org_id, seq, event_type, payload)
  VALUES (p_run, p_org, v_seq, 'decision', jsonb_build_object('resumed_after_approval', true));
END
$$;

-- Event recording, now refused while the run waits for an approval. Otherwise unchanged from 0035.
CREATE OR REPLACE FUNCTION record_agent_event(p_token_hash text, p_org uuid, p_run uuid, p_type text, p_payload jsonb, p_cost_micros bigint)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_actor uuid;
  v_status text;
  v_waiting uuid;
  v_limit bigint;
  v_spent bigint;
  v_seq int;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to record run events' USING ERRCODE = '42501';
  END IF;
  IF p_cost_micros IS NULL OR p_cost_micros < 0 THEN
    RAISE EXCEPTION 'cost must be zero or more' USING ERRCODE = '22023';
  END IF;

  SELECT r.status, r.waiting_approval_id, r.cost_limit_micros, r.cost_spent_micros
  INTO v_status, v_waiting, v_limit, v_spent
  FROM agent_task_runs r WHERE r.id = p_run AND r.org_id = p_org FOR UPDATE;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'run not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_status <> 'running' THEN
    RAISE EXCEPTION 'run has ended' USING ERRCODE = '55000';
  END IF;
  IF v_waiting IS NOT NULL THEN
    RAISE EXCEPTION 'run is waiting for an approval' USING ERRCODE = '55000';
  END IF;

  SELECT coalesce(max(e.seq), 0) + 1 INTO v_seq FROM agent_run_events e WHERE e.run_id = p_run;
  INSERT INTO agent_run_events (run_id, org_id, seq, event_type, payload, cost_micros)
  VALUES (p_run, p_org, v_seq, p_type, redact_payload(p_payload), p_cost_micros);
  v_spent := v_spent + p_cost_micros;
  UPDATE agent_task_runs SET cost_spent_micros = v_spent WHERE id = p_run;

  IF v_spent > v_limit THEN
    UPDATE agent_task_runs
    SET status = 'failed', stop_reason = 'cost_limit_exceeded', escalated = true, ended_at = now()
    WHERE id = p_run;
    INSERT INTO agent_run_events (run_id, org_id, seq, event_type, payload)
    VALUES (p_run, p_org, v_seq + 1, 'error', '{"reason":"cost_limit_exceeded"}'::jsonb);
    RETURN v_seq;
  END IF;
  RETURN v_seq;
END
$$;

REVOKE EXECUTE ON FUNCTION wait_for_approval(text, uuid, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION resume_run(text, uuid, uuid, int, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wait_for_approval(text, uuid, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION resume_run(text, uuid, uuid, int, text) TO episode_app;
