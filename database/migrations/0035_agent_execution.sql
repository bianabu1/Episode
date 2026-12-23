-- Execution records, replay and cost limits (EP-0509). A run is started only from a published agent version,
-- and it copies that version's cost limit and timeout, so limits come from the owner-approved contract. Every
-- event is appended in sequence with secret-looking fields redacted before storage. A run that exceeds its
-- cost limit stops, is marked escalated, and refuses further events. Replay reads the stored events only.
-- Tenant data: RLS applies, and every access goes through functions that check membership first.

CREATE TABLE agent_task_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  task_ref text NOT NULL CHECK (length(task_ref) BETWEEN 1 AND 120),
  agent_id text NOT NULL,
  agent_version int NOT NULL,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed', 'cancelled')),
  stop_reason text CHECK (stop_reason IS NULL OR length(stop_reason) BETWEEN 1 AND 80),
  escalated boolean NOT NULL DEFAULT false,
  cost_limit_micros bigint NOT NULL CHECK (cost_limit_micros >= 0),
  cost_spent_micros bigint NOT NULL DEFAULT 0 CHECK (cost_spent_micros >= 0),
  timeout_seconds int NOT NULL CHECK (timeout_seconds > 0),
  started_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  FOREIGN KEY (agent_id, agent_version) REFERENCES agent_versions(agent_id, version),
  CHECK ((status = 'running') = (ended_at IS NULL))
);

CREATE INDEX agent_task_runs_org_idx ON agent_task_runs (org_id, started_at);

CREATE TABLE agent_run_events (
  run_id uuid NOT NULL REFERENCES agent_task_runs(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  seq int NOT NULL CHECK (seq >= 1),
  event_type text NOT NULL CHECK (event_type IN ('start', 'context_load', 'tool_call', 'decision', 'output', 'error', 'retry', 'completion')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  cost_micros bigint NOT NULL DEFAULT 0 CHECK (cost_micros >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, seq)
);

ALTER TABLE agent_task_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_task_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_task_runs_tenant ON agent_task_runs
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE agent_run_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_run_events FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_run_events_tenant ON agent_run_events
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Removes values whose key looks like a secret. Only top-level keys are inspected; nested secrets are
-- not caught, so writers must not nest secrets (documented limit).
CREATE FUNCTION redact_payload(p jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE
AS $$
  SELECT coalesce(
    jsonb_object_agg(
      e.key,
      CASE WHEN e.key ~* '(secret|token|password|api[_-]?key|authorization)' THEN to_jsonb('[redacted]'::text) ELSE e.value END
    ),
    '{}'::jsonb
  )
  FROM jsonb_each(p) AS e;
$$;

-- Starts a run from a published version. The version's cost limit and timeout are copied into the run.
CREATE FUNCTION start_agent_run(p_token_hash text, p_org uuid, p_task_ref text, p_agent_id text, p_agent_version int)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_status text;
  v_cost bigint;
  v_timeout int;
  v_id uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to start an agent run' USING ERRCODE = '42501';
  END IF;
  SELECT av.status, av.cost_limit_micros, av.timeout_seconds INTO v_status, v_cost, v_timeout
  FROM agent_versions av WHERE av.agent_id = p_agent_id AND av.version = p_agent_version;
  IF v_status IS DISTINCT FROM 'published' THEN
    RAISE EXCEPTION 'only a published agent version can run' USING ERRCODE = '55000';
  END IF;
  INSERT INTO agent_task_runs (org_id, task_ref, agent_id, agent_version, cost_limit_micros, timeout_seconds, started_by)
  VALUES (p_org, p_task_ref, p_agent_id, p_agent_version, v_cost, v_timeout, v_actor)
  RETURNING id INTO v_id;
  INSERT INTO agent_run_events (run_id, org_id, seq, event_type, payload) VALUES (v_id, p_org, 1, 'start', '{}'::jsonb);
  RETURN v_id;
END
$$;

-- Appends one event. The cost counts toward the run; exceeding the limit ends the run and escalates it.
CREATE FUNCTION record_agent_event(p_token_hash text, p_org uuid, p_run uuid, p_type text, p_payload jsonb, p_cost_micros bigint)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_actor uuid;
  v_status text;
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

  SELECT r.status, r.cost_limit_micros, r.cost_spent_micros INTO v_status, v_limit, v_spent
  FROM agent_task_runs r WHERE r.id = p_run AND r.org_id = p_org FOR UPDATE;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'run not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_status <> 'running' THEN
    RAISE EXCEPTION 'run has ended' USING ERRCODE = '55000';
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

-- Ends a running run with a final outcome, and records the completion event.
CREATE FUNCTION finish_agent_run(p_token_hash text, p_org uuid, p_run uuid, p_outcome text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_actor uuid;
  v_status text;
  v_seq int;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to finish an agent run' USING ERRCODE = '42501';
  END IF;
  IF p_outcome NOT IN ('completed', 'failed', 'cancelled') THEN
    RAISE EXCEPTION 'outcome must be completed, failed or cancelled' USING ERRCODE = '22023';
  END IF;
  SELECT r.status INTO v_status FROM agent_task_runs r WHERE r.id = p_run AND r.org_id = p_org FOR UPDATE;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'run not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_status <> 'running' THEN
    RAISE EXCEPTION 'run has ended' USING ERRCODE = '55000';
  END IF;
  UPDATE agent_task_runs SET status = p_outcome, ended_at = now() WHERE id = p_run;
  SELECT coalesce(max(e.seq), 0) + 1 INTO v_seq FROM agent_run_events e WHERE e.run_id = p_run;
  INSERT INTO agent_run_events (run_id, org_id, seq, event_type, payload)
  VALUES (p_run, p_org, v_seq, 'completion', jsonb_build_object('outcome', p_outcome));
END
$$;

-- Replays a run from its stored events, in order. Nothing is recomputed.
CREATE FUNCTION replay_agent_run(p_token_hash text, p_org uuid, p_run uuid)
RETURNS TABLE (seq int, event_type text, payload jsonb, cost_micros bigint, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_actor uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to replay agent runs' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT e.seq, e.event_type, e.payload, e.cost_micros, e.created_at
    FROM agent_run_events e
    WHERE e.run_id = p_run AND e.org_id = p_org
    ORDER BY e.seq;
END
$$;

REVOKE EXECUTE ON FUNCTION redact_payload(jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION start_agent_run(text, uuid, text, text, int) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_agent_event(text, uuid, uuid, text, jsonb, bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION finish_agent_run(text, uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION replay_agent_run(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION start_agent_run(text, uuid, text, text, int) TO episode_app;
GRANT EXECUTE ON FUNCTION record_agent_event(text, uuid, uuid, text, jsonb, bigint) TO episode_app;
GRANT EXECUTE ON FUNCTION finish_agent_run(text, uuid, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION replay_agent_run(text, uuid, uuid) TO episode_app;
