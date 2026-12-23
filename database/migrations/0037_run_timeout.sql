-- Run timeouts (EP-0509). A run that is past its timeout (started_at plus the contract's timeout_seconds) is
-- ended with stop reason 'timeout' and escalated, and the event is refused. The function returns NULL rather
-- than raising, because a raised error would roll back the stop that must be saved. Otherwise unchanged
-- from 0036 (approval wait and cost limit).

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
  v_started timestamptz;
  v_timeout int;
  v_seq int;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to record run events' USING ERRCODE = '42501';
  END IF;
  IF p_cost_micros IS NULL OR p_cost_micros < 0 THEN
    RAISE EXCEPTION 'cost must be zero or more' USING ERRCODE = '22023';
  END IF;

  SELECT r.status, r.waiting_approval_id, r.cost_limit_micros, r.cost_spent_micros, r.started_at, r.timeout_seconds
  INTO v_status, v_waiting, v_limit, v_spent, v_started, v_timeout
  FROM agent_task_runs r WHERE r.id = p_run AND r.org_id = p_org FOR UPDATE;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'run not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_status <> 'running' THEN
    RAISE EXCEPTION 'run has ended' USING ERRCODE = '55000';
  END IF;

  IF now() > v_started + make_interval(secs => v_timeout) THEN
    UPDATE agent_task_runs
    SET status = 'failed', stop_reason = 'timeout', escalated = true, ended_at = now()
    WHERE id = p_run;
    SELECT coalesce(max(e.seq), 0) + 1 INTO v_seq FROM agent_run_events e WHERE e.run_id = p_run;
    INSERT INTO agent_run_events (run_id, org_id, seq, event_type, payload)
    VALUES (p_run, p_org, v_seq, 'error', '{"reason":"timeout"}'::jsonb);
    RETURN NULL;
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
