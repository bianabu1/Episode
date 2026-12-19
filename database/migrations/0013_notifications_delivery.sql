-- EP-0310 notification preferences and delivery state (ADR 0036).
-- In-app notifications are always created by EP-0308 functions. Email is opt-in per kind,
-- and the database queues email deliveries so the application cannot skip or invent them.

CREATE TABLE notification_preferences (
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('review_decision', 'review_comment')),
  email_enabled boolean NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id, kind),
  FOREIGN KEY (org_id, user_id) REFERENCES memberships (org_id, user_id) ON DELETE CASCADE
);

CREATE TABLE notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email')),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed')),
  attempts int NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  -- Fixed text only. Provider output is never stored because it can contain addresses.
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 200),
  claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (notification_id, channel)
);

CREATE INDEX notification_deliveries_queue_idx ON notification_deliveries (org_id, status, created_at);
CREATE INDEX notification_deliveries_recipient_idx ON notification_deliveries (org_id, recipient_user_id, created_at DESC);

ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY notification_preferences_tenant ON notification_preferences
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE notification_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_deliveries FORCE ROW LEVEL SECURITY;
CREATE POLICY notification_deliveries_tenant ON notification_deliveries
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Queues an email delivery only when the recipient has turned on email for this kind.
-- The notification insert already required app.org_id to match, so this runs in the same tenant.
CREATE FUNCTION queue_email_delivery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM notification_preferences p
    WHERE p.org_id = NEW.org_id AND p.user_id = NEW.recipient_user_id
      AND p.kind = NEW.kind AND p.email_enabled
  ) THEN
    INSERT INTO notification_deliveries (org_id, notification_id, recipient_user_id, channel)
    VALUES (NEW.org_id, NEW.id, NEW.recipient_user_id, 'email');
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER notifications_queue_email
  AFTER INSERT ON notifications
  FOR EACH ROW EXECUTE FUNCTION queue_email_delivery();

-- Returns the caller's email setting for each kind. A missing row means email is off.
CREATE FUNCTION get_notification_preferences(p_token_hash text, p_org uuid)
RETURNS TABLE (pref_kind text, pref_email_enabled boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to read notification preferences' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT k.kind, COALESCE(p.email_enabled, false)
    FROM (VALUES ('review_decision'), ('review_comment')) AS k(kind)
    LEFT JOIN notification_preferences p
      ON p.kind = k.kind AND p.org_id = p_org AND p.user_id = v_actor;
END
$$;

-- Sets the caller's own email setting for one kind. Other members' settings cannot be changed.
CREATE FUNCTION set_notification_preference(p_token_hash text, p_org uuid, p_kind text, p_email_enabled boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to change notification preferences' USING ERRCODE = '42501';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('review_decision', 'review_comment') THEN
    RAISE EXCEPTION 'unknown notification kind' USING ERRCODE = '22023';
  END IF;

  INSERT INTO notification_preferences (org_id, user_id, kind, email_enabled, updated_at)
  VALUES (p_org, v_actor, p_kind, p_email_enabled, now())
  ON CONFLICT (org_id, user_id, kind)
  DO UPDATE SET email_enabled = EXCLUDED.email_enabled, updated_at = now();
END
$$;

-- Lists the caller's own email deliveries, including failed ones, newest first.
CREATE FUNCTION list_notification_deliveries(p_token_hash text, p_org uuid, p_limit int)
RETURNS TABLE (delivery_id uuid, notification_id uuid, channel text, status text,
               attempts int, last_error text, updated_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to read deliveries' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT d.id, d.notification_id, d.channel, d.status, d.attempts, d.last_error, d.updated_at
    FROM notification_deliveries d
    WHERE d.org_id = p_org AND d.recipient_user_id = v_actor
    ORDER BY d.created_at DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50);
END
$$;

-- Worker-only: claims queued email deliveries for one org. The caller runs this inside
-- withTenantContext for that org, so RLS and the explicit org filter both apply.
-- A row stuck in 'sending' for over 5 minutes is retried, or failed after 5 attempts.
CREATE FUNCTION claim_email_deliveries(p_org uuid, p_limit int)
RETURNS TABLE (delivery_id uuid, recipient_email text, kind text, asset_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE notification_deliveries d
  SET status = 'failed', last_error = 'Email could not be delivered.', claimed_at = NULL, updated_at = now()
  WHERE d.org_id = p_org AND d.status = 'sending' AND d.attempts >= 5
    AND d.claimed_at < now() - interval '5 minutes';

  RETURN QUERY
    WITH claimed AS (
      UPDATE notification_deliveries d
      SET status = 'sending', attempts = d.attempts + 1, claimed_at = now(), updated_at = now()
      WHERE d.id IN (
        SELECT q.id FROM notification_deliveries q
        WHERE q.org_id = p_org AND q.channel = 'email' AND q.attempts < 5
          AND (q.status = 'queued' OR (q.status = 'sending' AND q.claimed_at < now() - interval '5 minutes'))
        ORDER BY q.created_at
        LIMIT LEAST(GREATEST(COALESCE(p_limit, 10), 1), 50)
        FOR UPDATE SKIP LOCKED
      )
      AND d.org_id = p_org
      RETURNING d.id, d.notification_id, d.recipient_user_id
    )
    SELECT c.id, u.email::text, n.kind, n.asset_id
    FROM claimed c
    JOIN users u ON u.id = c.recipient_user_id
    JOIN notifications n ON n.id = c.notification_id;
END
$$;

-- Worker-only: records the result of one send. Success marks it sent. Failure re-queues it
-- until the 5th attempt, then marks it failed with the fixed message.
CREATE FUNCTION record_delivery_result(p_org uuid, p_delivery uuid, p_sent boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
BEGIN
  UPDATE notification_deliveries d
  SET status = CASE
        WHEN p_sent THEN 'sent'
        WHEN d.attempts >= 5 THEN 'failed'
        ELSE 'queued'
      END,
      last_error = CASE WHEN p_sent THEN NULL ELSE 'Email could not be delivered.' END,
      claimed_at = NULL,
      updated_at = now()
  WHERE d.id = p_delivery AND d.org_id = p_org AND d.status = 'sending'
  RETURNING d.status INTO v_status;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'delivery not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_status;
END
$$;

REVOKE EXECUTE ON FUNCTION queue_email_delivery() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_notification_preferences(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION set_notification_preference(text, uuid, text, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_notification_deliveries(text, uuid, int) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION claim_email_deliveries(uuid, int) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_delivery_result(uuid, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_notification_preferences(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION set_notification_preference(text, uuid, text, boolean) TO episode_app;
GRANT EXECUTE ON FUNCTION list_notification_deliveries(text, uuid, int) TO episode_app;
GRANT EXECUTE ON FUNCTION claim_email_deliveries(uuid, int) TO episode_app;
GRANT EXECUTE ON FUNCTION record_delivery_result(uuid, uuid, boolean) TO episode_app;
