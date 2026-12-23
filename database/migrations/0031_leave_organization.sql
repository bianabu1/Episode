-- Leaving an organization (EP-0209, owner departure). A member removes their own membership. The last
-- owner cannot leave: they must transfer ownership first, so an organization never loses its owner by
-- accident. The departure is audited before the membership is removed, because audit_append requires a
-- live membership. Removing a membership also clears the session's active organization (0030).

CREATE FUNCTION leave_organization(p_token_hash text, p_org uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
  v_role text;
  v_owners int;
BEGIN
  SELECT s.user_id INTO v_user
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
  END IF;

  SELECT m.role INTO v_role FROM memberships m WHERE m.org_id = p_org AND m.user_id = v_user FOR UPDATE;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'not a member of that organization' USING ERRCODE = '42501';
  END IF;

  IF v_role = 'organization_owner' THEN
    SELECT count(*) INTO v_owners FROM (
      SELECT 1 FROM memberships m
      WHERE m.org_id = p_org AND m.role = 'organization_owner'
      FOR UPDATE
    ) owners;
    IF v_owners <= 1 THEN
      RAISE EXCEPTION 'the last organization owner cannot leave; transfer ownership first' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  PERFORM audit_append(p_token_hash, p_org, 'membership.left', v_user::text);
  DELETE FROM memberships WHERE org_id = p_org AND user_id = v_user;
END
$$;

REVOKE EXECUTE ON FUNCTION leave_organization(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION leave_organization(text, uuid) TO episode_app;
