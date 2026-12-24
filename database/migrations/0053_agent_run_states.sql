-- Agent task run states (EP-0503). The 14-state machine in apps/api/src/agents/state-machine.ts is stored per run in run_state.
-- The existing status column (running / completed / failed / cancelled) stays, because the run functions and tests depend on it.
-- A trigger keeps the two in step: a terminal state sets status, and a status change sets the state. Every change to run_state
-- must follow an allowed edge, and nothing leaves a terminal state. Agent-level states (REGISTERED, AVAILABLE, DISABLED) belong
-- to the agent, not to a run, so they are not stored here.

CREATE FUNCTION agent_run_edge_allowed(p_from text, p_to text) RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_from
    WHEN 'ASSIGNED' THEN p_to IN ('RUNNING', 'WAITING_DEPENDENCY', 'CANCEL_REQUESTED')
    WHEN 'RUNNING' THEN p_to IN ('WAITING_TOOL', 'WAITING_DEPENDENCY', 'WAITING_APPROVAL', 'COMPLETED', 'RETRY_PENDING', 'BLOCKED', 'FAILED', 'CANCEL_REQUESTED')
    WHEN 'WAITING_TOOL' THEN p_to IN ('RUNNING', 'FAILED', 'CANCEL_REQUESTED')
    WHEN 'WAITING_DEPENDENCY' THEN p_to IN ('ASSIGNED', 'RUNNING', 'BLOCKED', 'CANCEL_REQUESTED')
    WHEN 'WAITING_APPROVAL' THEN p_to IN ('RUNNING', 'BLOCKED', 'FAILED', 'CANCEL_REQUESTED')
    WHEN 'RETRY_PENDING' THEN p_to IN ('ASSIGNED', 'FAILED', 'CANCEL_REQUESTED')
    WHEN 'BLOCKED' THEN p_to IN ('ASSIGNED', 'CANCEL_REQUESTED')
    WHEN 'CANCEL_REQUESTED' THEN p_to IN ('CANCELLED')
    ELSE false
  END
$$;

ALTER TABLE agent_task_runs ADD COLUMN run_state text NOT NULL DEFAULT 'RUNNING';

UPDATE agent_task_runs SET run_state = CASE status
  WHEN 'completed' THEN 'COMPLETED'
  WHEN 'failed' THEN 'FAILED'
  WHEN 'cancelled' THEN 'CANCELLED'
  ELSE 'RUNNING' END;

ALTER TABLE agent_task_runs ADD CONSTRAINT agent_task_runs_run_state_check CHECK (run_state IN (
  'ASSIGNED', 'RUNNING', 'WAITING_TOOL', 'WAITING_DEPENDENCY', 'WAITING_APPROVAL', 'COMPLETED',
  'RETRY_PENDING', 'BLOCKED', 'FAILED', 'CANCEL_REQUESTED', 'CANCELLED'));
ALTER TABLE agent_task_runs ADD CONSTRAINT agent_task_runs_state_matches_status CHECK (
  (run_state IN ('COMPLETED', 'FAILED', 'CANCELLED')) = (status <> 'running'));

CREATE FUNCTION agent_task_runs_state_machine() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.run_state IS DISTINCT FROM OLD.run_state THEN
    IF NOT agent_run_edge_allowed(OLD.run_state, NEW.run_state) THEN
      RAISE EXCEPTION 'agent run cannot move from % to %', OLD.run_state, NEW.run_state USING ERRCODE = '55000';
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    -- A status change alone sets the matching state, and the same edge rules apply.
    NEW.run_state := CASE NEW.status WHEN 'completed' THEN 'COMPLETED' WHEN 'failed' THEN 'FAILED' WHEN 'cancelled' THEN 'CANCELLED' ELSE NULL END;
    IF NEW.run_state IS NULL OR NOT agent_run_edge_allowed(OLD.run_state, NEW.run_state) THEN
      RAISE EXCEPTION 'agent run cannot move from % to status %', OLD.run_state, NEW.status USING ERRCODE = '55000';
    END IF;
  END IF;

  IF NEW.run_state IN ('COMPLETED', 'FAILED', 'CANCELLED') THEN
    NEW.status := lower(NEW.run_state);
    NEW.ended_at := COALESCE(NEW.ended_at, now());
  ELSE
    NEW.status := 'running';
    NEW.ended_at := NULL;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER agent_task_runs_state_machine
  BEFORE UPDATE ON agent_task_runs
  FOR EACH ROW EXECUTE FUNCTION agent_task_runs_state_machine();
