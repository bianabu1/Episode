-- 0011_asset_reviews.sql
-- Version-bound approvals, review comments and notifications (EP-0308).
-- A decision applies to one asset version only: approving v2 never approves v3.
-- Decisions, comments and notification history are append-only. Every check reads
-- the token-bound session and the database clock through campaign_actor().

CREATE TABLE asset_version_reviews (
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  asset_version_id uuid NOT NULL REFERENCES asset_versions(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('approved', 'revision_requested')),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 2000),
  decided_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decided_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX asset_version_reviews_version_idx ON asset_version_reviews (asset_version_id, seq);

CREATE TABLE review_comments (
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  asset_version_id uuid NOT NULL REFERENCES asset_versions(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX review_comments_version_idx ON review_comments (asset_version_id, seq);

CREATE TABLE notifications (
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('review_decision', 'review_comment')),
  asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  asset_version_id uuid NOT NULL REFERENCES asset_versions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);

CREATE INDEX notifications_recipient_idx ON notifications (org_id, recipient_user_id, seq DESC);

ALTER TABLE asset_version_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_version_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY asset_version_reviews_tenant ON asset_version_reviews
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE review_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE review_comments FORCE ROW LEVEL SECURITY;
CREATE POLICY review_comments_tenant ON review_comments
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY notifications_tenant ON notifications
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION reject_review_history_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'review history is append-only' USING ERRCODE = '42501';
END
$$;

CREATE TRIGGER asset_version_reviews_append_only
  BEFORE UPDATE OR DELETE ON asset_version_reviews
  FOR EACH ROW EXECUTE FUNCTION reject_review_history_change();

CREATE TRIGGER review_comments_append_only
  BEFORE UPDATE OR DELETE ON review_comments
  FOR EACH ROW EXECUTE FUNCTION reject_review_history_change();

-- Notifications may only be marked read, and the read time is set once.
CREATE FUNCTION guard_notification_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'notifications cannot be deleted' USING ERRCODE = '42501';
  END IF;
  IF ROW(NEW.seq, NEW.id, NEW.org_id, NEW.recipient_user_id, NEW.kind, NEW.asset_id,
         NEW.asset_version_id, NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.seq, OLD.id, OLD.org_id, OLD.recipient_user_id, OLD.kind, OLD.asset_id,
         OLD.asset_version_id, OLD.created_at) THEN
    RAISE EXCEPTION 'only the read time of a notification can change' USING ERRCODE = '42501';
  END IF;
  IF OLD.read_at IS NOT NULL AND NEW.read_at IS DISTINCT FROM OLD.read_at THEN
    RAISE EXCEPTION 'read time is already set' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER notifications_guard
  BEFORE UPDATE OR DELETE ON notifications
  FOR EACH ROW EXECUTE FUNCTION guard_notification_change();

-- Latest decision for one version, plus its comment count. A version with no decision is unreviewed.
CREATE FUNCTION get_asset_version_review(p_token_hash text, p_org uuid, p_asset uuid, p_version uuid)
RETURNS TABLE (version_number int, scan_state text, uploader_id uuid, latest_decision text,
               latest_decided_by uuid, latest_decided_at timestamptz, comment_total bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to review assets' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM asset_versions av
    WHERE av.id = p_version AND av.asset_id = p_asset AND av.org_id = p_org
  ) THEN
    RAISE EXCEPTION 'asset version not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY
    SELECT av.version, av.scan_status, av.uploaded_by,
           latest.decision, latest.decided_by, latest.decided_at,
           (SELECT count(*) FROM review_comments c WHERE c.asset_version_id = av.id)
    FROM asset_versions av
    LEFT JOIN LATERAL (
      SELECT r.decision, r.decided_by, r.decided_at
      FROM asset_version_reviews r
      WHERE r.asset_version_id = av.id
      ORDER BY r.seq DESC
      LIMIT 1
    ) latest ON true
    WHERE av.id = p_version AND av.asset_id = p_asset AND av.org_id = p_org;
END
$$;

-- Decisions and comments for one version, oldest first.
CREATE FUNCTION list_asset_review_history(p_token_hash text, p_org uuid, p_asset uuid, p_version uuid)
RETURNS TABLE (entry_kind text, entry_id uuid, actor_id uuid, decision text, body text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to review assets' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM asset_versions av
    WHERE av.id = p_version AND av.asset_id = p_asset AND av.org_id = p_org
  ) THEN
    RAISE EXCEPTION 'asset version not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY
    SELECT 'decision'::text, r.id, r.decided_by, r.decision, r.note, r.decided_at
    FROM asset_version_reviews r
    WHERE r.asset_version_id = p_version AND r.org_id = p_org
    UNION ALL
    SELECT 'comment'::text, c.id, c.author_id, NULL::text, c.body, c.created_at
    FROM review_comments c
    WHERE c.asset_version_id = p_version AND c.org_id = p_org
    ORDER BY 6, 2;
END
$$;

-- Records an approval or revision request. Approval needs an approver role, a clean scan,
-- and a reviewer who did not upload the version (four-eyes). Revision requests need only the approver role.
CREATE FUNCTION record_asset_review(p_token_hash text, p_org uuid, p_asset uuid, p_version uuid,
                                    p_decision text, p_note text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_scan text;
  v_uploader uuid;
  v_review uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_approve(v_role) THEN
    RAISE EXCEPTION 'not authorized to decide on assets' USING ERRCODE = '42501';
  END IF;

  SELECT av.scan_status, av.uploaded_by INTO v_scan, v_uploader
  FROM asset_versions av
  WHERE av.id = p_version AND av.asset_id = p_asset AND av.org_id = p_org;
  IF v_uploader IS NULL THEN
    RAISE EXCEPTION 'asset version not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_decision NOT IN ('approved', 'revision_requested') THEN
    RAISE EXCEPTION 'unknown review decision' USING ERRCODE = '22023';
  END IF;

  IF p_decision = 'approved' THEN
    IF v_scan <> 'clean' THEN
      RAISE EXCEPTION 'asset version is not ready' USING ERRCODE = '55000';
    END IF;
    IF v_uploader = v_actor THEN
      RAISE EXCEPTION 'the uploader cannot approve their own version' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO asset_version_reviews (org_id, asset_version_id, decision, note, decided_by)
  VALUES (p_org, p_version, p_decision, COALESCE(p_note, ''), v_actor)
  RETURNING id INTO v_review;

  IF v_uploader <> v_actor THEN
    INSERT INTO notifications (org_id, recipient_user_id, kind, asset_id, asset_version_id)
    VALUES (p_org, v_uploader, 'review_decision', p_asset, p_version);
  END IF;

  RETURN v_review;
END
$$;

-- Adds a comment to a version. Any agency member may comment; the uploader is notified.
CREATE FUNCTION add_asset_comment(p_token_hash text, p_org uuid, p_asset uuid, p_version uuid, p_body text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_uploader uuid;
  v_comment uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to comment on assets' USING ERRCODE = '42501';
  END IF;

  SELECT av.uploaded_by INTO v_uploader
  FROM asset_versions av
  WHERE av.id = p_version AND av.asset_id = p_asset AND av.org_id = p_org;
  IF v_uploader IS NULL THEN
    RAISE EXCEPTION 'asset version not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_body IS NULL OR length(btrim(p_body)) = 0 OR length(p_body) > 2000 THEN
    RAISE EXCEPTION 'comment must be 1 to 2000 characters' USING ERRCODE = '22023';
  END IF;

  INSERT INTO review_comments (org_id, asset_version_id, body, author_id)
  VALUES (p_org, p_version, p_body, v_actor)
  RETURNING id INTO v_comment;

  IF v_uploader <> v_actor THEN
    INSERT INTO notifications (org_id, recipient_user_id, kind, asset_id, asset_version_id)
    VALUES (p_org, v_uploader, 'review_comment', p_asset, p_version);
  END IF;

  RETURN v_comment;
END
$$;

-- Lists the caller's own notifications, newest first. Other members' notifications are never returned.
CREATE FUNCTION list_notifications(p_token_hash text, p_org uuid, p_limit int)
RETURNS TABLE (notification_id uuid, kind text, asset_id uuid, asset_version_id uuid,
               created_at timestamptz, read_at timestamptz)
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
    RAISE EXCEPTION 'not authorized to read notifications' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT n.id, n.kind, n.asset_id, n.asset_version_id, n.created_at, n.read_at
    FROM notifications n
    WHERE n.org_id = p_org AND n.recipient_user_id = v_actor
    ORDER BY n.seq DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50);
END
$$;

-- Marks one of the caller's own notifications read. Other recipients get 'not found'.
CREATE FUNCTION mark_notification_read(p_token_hash text, p_org uuid, p_notification uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_read timestamptz;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to read notifications' USING ERRCODE = '42501';
  END IF;

  UPDATE notifications n
  SET read_at = COALESCE(n.read_at, now())
  WHERE n.id = p_notification AND n.org_id = p_org AND n.recipient_user_id = v_actor
  RETURNING n.read_at INTO v_read;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notification not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_read;
END
$$;

REVOKE EXECUTE ON FUNCTION get_asset_version_review(text, uuid, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_asset_review_history(text, uuid, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_asset_review(text, uuid, uuid, uuid, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION add_asset_comment(text, uuid, uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_notifications(text, uuid, int) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION mark_notification_read(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_asset_version_review(text, uuid, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION list_asset_review_history(text, uuid, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION record_asset_review(text, uuid, uuid, uuid, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION add_asset_comment(text, uuid, uuid, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION list_notifications(text, uuid, int) TO episode_app;
GRANT EXECUTE ON FUNCTION mark_notification_read(text, uuid, uuid) TO episode_app;
