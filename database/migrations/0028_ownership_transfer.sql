-- Ownership transfer with audit (EP-0209). An owner hands the organization to another member in one
-- step: the new owner gets the owner role and the previous owner becomes an admin. The transfer is
-- audited. Membership rows are tenant data, so the function is the only write path for this change.
-- The last-owner guard in set_membership_role (0001) still applies to direct role changes.

CREATE FUNCTION transfer_ownership(p_token_hash text, p_org uuid, p_new_owner uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_actor_role text;
  v_target_role text;
BEGIN
  SELECT s.user_id INTO v_actor
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
  END IF;

  -- Lock both membership rows so two transfers cannot interleave.
  SELECT m.role INTO v_actor_role FROM memberships m WHERE m.org_id = p_org AND m.user_id = v_actor FOR UPDATE;
  IF v_actor_role IS DISTINCT FROM 'organization_owner' THEN
    RAISE EXCEPTION 'only the organization owner can transfer ownership' USING ERRCODE = '42501';
  END IF;
  IF p_new_owner = v_actor THEN
    RAISE EXCEPTION 'choose another member as the new owner' USING ERRCODE = '22023';
  END IF;
  SELECT m.role INTO v_target_role FROM memberships m WHERE m.org_id = p_org AND m.user_id = p_new_owner FOR UPDATE;
  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'the new owner must already be a member of the organization' USING ERRCODE = 'P0002';
  END IF;

  UPDATE memberships SET role = 'organization_owner' WHERE org_id = p_org AND user_id = p_new_owner;
  UPDATE memberships SET role = 'organization_admin' WHERE org_id = p_org AND user_id = v_actor;
  PERFORM audit_append(p_token_hash, p_org, 'membership.ownership_transferred', p_new_owner::text);
END
$$;

REVOKE EXECUTE ON FUNCTION transfer_ownership(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION transfer_ownership(text, uuid, uuid) TO episode_app;
