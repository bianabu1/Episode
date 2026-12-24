-- Content calendar in the database (EP-0705). Scheduled times are stored in UTC. A published item cannot be rescheduled, enforced
-- by the database and not only by the application. A reschedule needs an explicit confirmation flag. Tenant data: RLS applies, and
-- every function checks membership and role first.

CREATE TABLE calendar_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (length(channel) BETWEEN 1 AND 60),
  state text NOT NULL CHECK (state IN ('draft', 'scheduled', 'published', 'failed')),
  scheduled_at timestamptz NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX calendar_items_org_channel_idx ON calendar_items (org_id, channel, scheduled_at);

ALTER TABLE calendar_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_items FORCE ROW LEVEL SECURITY;
CREATE POLICY calendar_items_tenant ON calendar_items
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION schedule_calendar_item(p_token_hash text, p_org uuid, p_channel text, p_title text, p_at timestamptz)
RETURNS uuid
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
    RAISE EXCEPTION 'not authorized to schedule content' USING ERRCODE = '42501';
  END IF;
  INSERT INTO calendar_items (org_id, channel, state, scheduled_at, title)
  VALUES (p_org, p_channel, 'scheduled', p_at, p_title)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

CREATE FUNCTION reschedule_calendar_item(p_token_hash text, p_org uuid, p_item uuid, p_at timestamptz, p_confirmed boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_state text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to reschedule content' USING ERRCODE = '42501';
  END IF;
  SELECT c.state INTO v_state FROM calendar_items c WHERE c.id = p_item AND c.org_id = p_org FOR UPDATE;
  IF v_state IS NULL THEN
    RAISE EXCEPTION 'calendar item not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_state = 'published' THEN
    RAISE EXCEPTION 'a published item cannot be rescheduled' USING ERRCODE = '55000';
  END IF;
  IF NOT coalesce(p_confirmed, false) THEN
    RAISE EXCEPTION 'reschedule must be confirmed' USING ERRCODE = '22023';
  END IF;
  UPDATE calendar_items SET scheduled_at = p_at WHERE id = p_item AND org_id = p_org;
END
$$;

-- Marks a scheduled item as published. Only the publishing pipeline's owner role writes this, through a writer's session.
CREATE FUNCTION mark_calendar_item_published(p_token_hash text, p_org uuid, p_item uuid) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to change publication state' USING ERRCODE = '42501';
  END IF;
  UPDATE calendar_items SET state = 'published' WHERE id = p_item AND org_id = p_org AND state = 'scheduled';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'only a scheduled item can be published' USING ERRCODE = '55000';
  END IF;
END
$$;

-- Lists the items on a channel, in UTC. Any member may read.
CREATE FUNCTION calendar_for_channel(p_token_hash text, p_org uuid, p_channel text)
RETURNS TABLE (id uuid, state text, scheduled_at timestamptz, title text)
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
  RETURN QUERY SELECT c.id, c.state, c.scheduled_at, c.title FROM calendar_items c
    WHERE c.org_id = p_org AND c.channel = p_channel ORDER BY c.scheduled_at;
END
$$;

REVOKE EXECUTE ON FUNCTION schedule_calendar_item(text, uuid, text, text, timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION reschedule_calendar_item(text, uuid, uuid, timestamptz, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION mark_calendar_item_published(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION calendar_for_channel(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION schedule_calendar_item(text, uuid, text, text, timestamptz) TO episode_app;
GRANT EXECUTE ON FUNCTION reschedule_calendar_item(text, uuid, uuid, timestamptz, boolean) TO episode_app;
GRANT EXECUTE ON FUNCTION mark_calendar_item_published(text, uuid, uuid) TO episode_app;
  GRANT EXECUTE ON FUNCTION calendar_for_channel(text, uuid, text) TO episode_app;
GRANT SELECT, INSERT ON calendar_items TO episode_app;
