-- Publish queue persistence (EP-0802) and terminal agent runs (EP-0503, EP-0509). A post moves only along the allowed transitions, and
-- it cannot be marked published without the platform's post id. Publishing also moves its linked calendar item to published, so the
-- calendar and the queue cannot disagree. A finished agent run cannot change status again. Tenant data: RLS applies, and every
-- function checks membership and role first.

CREATE TABLE publish_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  calendar_item_id uuid NULL REFERENCES calendar_items(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (length(channel) BETWEEN 1 AND 60),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  state text NOT NULL CHECK (state IN ('draft', 'awaiting_approval', 'scheduled', 'published', 'not_published', 'failed')),
  blocked_reason text NULL CHECK (blocked_reason IS NULL OR length(blocked_reason) BETWEEN 1 AND 500),
  platform_post_id text NULL CHECK (platform_post_id IS NULL OR length(platform_post_id) BETWEEN 1 AND 200),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (state <> 'published' OR platform_post_id IS NOT NULL),
  CHECK (state NOT IN ('not_published', 'failed') OR blocked_reason IS NOT NULL)
);

ALTER TABLE publish_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE publish_queue FORCE ROW LEVEL SECURITY;
CREATE POLICY publish_queue_tenant ON publish_queue
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION publish_queue_add(p_token_hash text, p_org uuid, p_channel text, p_title text, p_calendar uuid) RETURNS uuid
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
    RAISE EXCEPTION 'not authorized to queue a post' USING ERRCODE = '42501';
  END IF;
  INSERT INTO publish_queue (org_id, calendar_item_id, channel, title, state)
  VALUES (p_org, p_calendar, p_channel, p_title, 'draft')
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

CREATE FUNCTION publish_queue_move(p_token_hash text, p_org uuid, p_post uuid, p_to text, p_reason text, p_platform_post_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_from text;
  v_calendar uuid;
  v_allowed boolean;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to change a post' USING ERRCODE = '42501';
  END IF;
  SELECT q.state, q.calendar_item_id INTO v_from, v_calendar FROM publish_queue q WHERE q.id = p_post AND q.org_id = p_org FOR UPDATE;
  IF v_from IS NULL THEN
    RAISE EXCEPTION 'post not found' USING ERRCODE = 'P0002';
  END IF;
  v_allowed := (v_from, p_to) IN (
    ('draft', 'awaiting_approval'),
    ('awaiting_approval', 'scheduled'), ('awaiting_approval', 'draft'),
    ('scheduled', 'published'), ('scheduled', 'failed'), ('scheduled', 'not_published'),
    ('not_published', 'draft'), ('failed', 'scheduled'));
  IF NOT v_allowed THEN
    RAISE EXCEPTION 'cannot move a post from % to %', v_from, p_to USING ERRCODE = '55000';
  END IF;
  IF p_to IN ('not_published', 'failed') AND (p_reason IS NULL OR length(trim(p_reason)) = 0) THEN
    RAISE EXCEPTION 'a blocked or failed post needs a reason' USING ERRCODE = '22023';
  END IF;
  UPDATE publish_queue
  SET state = p_to,
      blocked_reason = CASE WHEN p_to IN ('not_published', 'failed') THEN p_reason ELSE NULL END,
      platform_post_id = CASE WHEN p_to = 'published' THEN p_platform_post_id ELSE platform_post_id END,
      updated_at = now()
  WHERE id = p_post;
  IF p_to = 'published' AND v_calendar IS NOT NULL THEN
    UPDATE calendar_items SET state = 'published' WHERE id = v_calendar AND org_id = p_org AND state = 'scheduled';
  END IF;
END
$$;

-- A run that has ended keeps its status. Only a running run can change.
CREATE FUNCTION agent_task_runs_terminal_guard() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status <> 'running' AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'a finished agent run cannot change status' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER agent_task_runs_terminal_status
  BEFORE UPDATE ON agent_task_runs
  FOR EACH ROW EXECUTE FUNCTION agent_task_runs_terminal_guard();

REVOKE EXECUTE ON FUNCTION publish_queue_add(text, uuid, text, text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION publish_queue_move(text, uuid, uuid, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION agent_task_runs_terminal_guard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION publish_queue_add(text, uuid, text, text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION publish_queue_move(text, uuid, uuid, text, text, text) TO episode_app;
GRANT SELECT, INSERT ON publish_queue TO episode_app;
