-- Timeout sweep for agent runs (EP-0509). Timeouts are otherwise enforced only when an event arrives. This
-- ends every running run past its timeout, with the same outcome as the on-event check: failed, stop reason
-- timeout, escalated, and an error event. Platform owners only, because it spans organizations.

CREATE FUNCTION sweep_timed_out_runs(p_platform_token text)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_run record;
  v_seq int;
  v_count int := 0;
BEGIN
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_platform_token) AS r;
  IF v_role IS DISTINCT FROM 'platform_owner' THEN
    RAISE EXCEPTION 'only a platform owner can sweep agent runs' USING ERRCODE = '42501';
  END IF;

  FOR v_run IN
    SELECT r.id, r.org_id FROM agent_task_runs r
    WHERE r.status = 'running' AND r.started_at + make_interval(secs => r.timeout_seconds) < now()
    FOR UPDATE
  LOOP
    UPDATE agent_task_runs
    SET status = 'failed', stop_reason = 'timeout', escalated = true, ended_at = now()
    WHERE id = v_run.id;
    SELECT coalesce(max(e.seq), 0) + 1 INTO v_seq FROM agent_run_events e WHERE e.run_id = v_run.id;
    INSERT INTO agent_run_events (run_id, org_id, seq, event_type, payload)
    VALUES (v_run.id, v_run.org_id, v_seq, 'error', '{"reason":"timeout"}'::jsonb);
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END
$$;

REVOKE EXECUTE ON FUNCTION sweep_timed_out_runs(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sweep_timed_out_runs(text) TO episode_app;
