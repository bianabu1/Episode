-- Settings (EP-0312). Organization defaults, member session revocation, and data request
-- records. Every function reads the caller's role through campaign_actor, so non-members
-- and unauthorized roles are refused in the database, not only in the API.
-- Revocation takes effect immediately because auth_resolve_session filters revoked_at.
-- Data requests are recorded only; nothing is exported or erased by this migration.

CREATE TABLE organization_settings (
  org_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  time_zone text NOT NULL,
  date_format text NOT NULL CHECK (date_format IN ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD')),
  content_language text NOT NULL CHECK (content_language ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL
);

ALTER TABLE organization_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY organization_settings_tenant ON organization_settings
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE TABLE data_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('export', 'deletion')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending')),
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX data_requests_org_created_idx ON data_requests (org_id, created_at DESC);

ALTER TABLE data_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY data_requests_tenant ON data_requests
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Reads are agency-only; client viewers and non-members receive 42501 (API maps it to 404).
CREATE FUNCTION get_organization_settings(p_token_hash text, p_org uuid)
RETURNS TABLE (time_zone text, date_format text, content_language text)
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
    RAISE EXCEPTION 'settings not available' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT COALESCE(s.time_zone, 'UTC'),
           COALESCE(s.date_format, 'YYYY-MM-DD'),
           COALESCE(s.content_language, 'en')
      FROM (SELECT 1) AS one
      LEFT JOIN organization_settings s ON s.org_id = p_org;
END;
$$;

CREATE FUNCTION set_organization_settings(
  p_token_hash text, p_org uuid, p_time_zone text, p_date_format text, p_content_language text)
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
  IF v_actor IS NULL OR v_role NOT IN ('organization_owner', 'organization_admin') THEN
    RAISE EXCEPTION 'settings cannot be changed' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_time_zone) THEN
    RAISE EXCEPTION 'unknown time zone' USING ERRCODE = '22023';
  END IF;
  IF p_date_format NOT IN ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD') THEN
    RAISE EXCEPTION 'unknown date format' USING ERRCODE = '22023';
  END IF;
  IF p_content_language !~ '^[a-z]{2}(-[A-Z]{2})?$' THEN
    RAISE EXCEPTION 'unknown content language' USING ERRCODE = '22023';
  END IF;

  INSERT INTO organization_settings (org_id, time_zone, date_format, content_language, updated_at, updated_by)
  VALUES (p_org, p_time_zone, p_date_format, p_content_language, now(), v_actor)
  ON CONFLICT (org_id) DO UPDATE
    SET time_zone = EXCLUDED.time_zone,
        date_format = EXCLUDED.date_format,
        content_language = EXCLUDED.content_language,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by;

  INSERT INTO audit_log (org_id, actor_user_id, action, target)
  VALUES (p_org, v_actor, 'settings.updated', p_org::text);
END;
$$;

-- Owners and admins may revoke any member except owners (admins cannot touch owners).
-- A member may always revoke their own sessions. sessions is not tenant-scoped, so a
-- revocation applies to the user's sessions in every organization (see ADR 0038).
CREATE FUNCTION revoke_member_sessions(p_token_hash text, p_org uuid, p_user uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_target_role text;
  v_count integer;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'sessions cannot be revoked' USING ERRCODE = '42501';
  END IF;

  SELECT m.role INTO v_target_role FROM memberships m WHERE m.org_id = p_org AND m.user_id = p_user;
  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'member not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_user <> v_actor THEN
    IF v_role NOT IN ('organization_owner', 'organization_admin') THEN
      RAISE EXCEPTION 'sessions cannot be revoked' USING ERRCODE = '42501';
    END IF;
    IF v_role = 'organization_admin' AND v_target_role = 'organization_owner' THEN
      RAISE EXCEPTION 'sessions cannot be revoked' USING ERRCODE = '42501';
    END IF;
    -- sessions carry no org column, so revocation is user-global. Refuse
    -- when the target belongs to another org, so one tenant cannot sign out
    -- or bypass owner protection in another tenant. memberships is FORCE RLS,
    -- so this lookup only sees other orgs when the function owner can bypass
    -- RLS. Fail closed otherwise.
    IF NOT EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname = current_user AND (r.rolsuper OR r.rolbypassrls)) THEN
      RAISE EXCEPTION 'sessions cannot be revoked' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = p_user AND m.org_id <> p_org) THEN
      RAISE EXCEPTION 'sessions cannot be revoked' USING ERRCODE = '42501';
    END IF;
  END IF;

  UPDATE sessions SET revoked_at = now()
   WHERE user_id = p_user AND revoked_at IS NULL AND expires_at > now();
  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO audit_log (org_id, actor_user_id, action, target)
  VALUES (p_org, v_actor, 'sessions.revoked', p_user::text);

  RETURN v_count;
END;
$$;

CREATE FUNCTION create_data_request(p_token_hash text, p_org uuid, p_kind text)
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
  IF v_actor IS NULL OR v_role NOT IN ('organization_owner', 'organization_admin') THEN
    RAISE EXCEPTION 'data requests cannot be created' USING ERRCODE = '42501';
  END IF;
  IF p_kind NOT IN ('export', 'deletion') THEN
    RAISE EXCEPTION 'unknown request kind' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM data_requests WHERE org_id = p_org AND kind = p_kind AND status = 'pending') THEN
    RAISE EXCEPTION 'a request of this kind is already pending' USING ERRCODE = 'P0409';
  END IF;

  INSERT INTO data_requests (org_id, kind, requested_by)
  VALUES (p_org, p_kind, v_actor)
  RETURNING id INTO v_id;

  INSERT INTO audit_log (org_id, actor_user_id, action, target)
  VALUES (p_org, v_actor, 'data_request.created', p_kind);

  RETURN v_id;
END;
$$;

CREATE FUNCTION list_data_requests(p_token_hash text, p_org uuid)
RETURNS TABLE (id uuid, kind text, status text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR v_role NOT IN ('organization_owner', 'organization_admin') THEN
    RAISE EXCEPTION 'data requests not available' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT r.id, r.kind, r.status, r.created_at
      FROM data_requests r
     WHERE r.org_id = p_org
     ORDER BY r.created_at DESC
     LIMIT 50;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_organization_settings(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION set_organization_settings(text, uuid, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION revoke_member_sessions(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION create_data_request(text, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_data_requests(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_organization_settings(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION set_organization_settings(text, uuid, text, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION revoke_member_sessions(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION create_data_request(text, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION list_data_requests(text, uuid) TO episode_app;
