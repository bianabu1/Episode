-- Explicit active organization per session (EP-0209). A person who belongs to several organizations
-- chooses one for the session. The choice is only honoured while the membership exists, so a removed
-- member loses it at once. The application role reaches the column only through these functions.

ALTER TABLE sessions ADD COLUMN active_org_id uuid REFERENCES organizations(id) ON DELETE SET NULL;

-- Sets (or clears, with NULL) the caller's active organization. Only a member may activate it.
CREATE FUNCTION set_active_organization(p_token_hash text, p_org uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
BEGIN
  SELECT s.user_id INTO v_user
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
  END IF;
  IF p_org IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM memberships m WHERE m.org_id = p_org AND m.user_id = v_user
  ) THEN
    RAISE EXCEPTION 'not a member of that organization' USING ERRCODE = '42501';
  END IF;
  UPDATE sessions SET active_org_id = p_org WHERE token_hash = p_token_hash;
  RETURN p_org;
END
$$;

-- Returns the caller's active organization, or NULL if none is set or the membership has ended.
CREATE FUNCTION active_organization(p_token_hash text)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.active_org_id
  FROM sessions s
  JOIN memberships m ON m.org_id = s.active_org_id AND m.user_id = s.user_id
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
$$;

REVOKE EXECUTE ON FUNCTION set_active_organization(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION active_organization(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_active_organization(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION active_organization(text) TO episode_app;
