-- 0002_client_grants.sql
-- Agency-to-client grants (EP-0205). A client user receives scoped, expiring
-- access to one client account of an agency. A grant is an offer until the
-- client accepts it (consent, as with invitations in RT-0008). Access is denied
-- at once when a grant is revoked or expires. Every check reads the database
-- clock and the token-bound session, never caller-supplied values (RT-0006).

CREATE TABLE client_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_account text NOT NULL CHECK (length(client_account) BETWEEN 1 AND 120),
  granted_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  CHECK (expires_at > created_at)
);

CREATE INDEX client_grants_client_user_idx ON client_grants (client_user_id);

-- Not FORCEd: the definer functions below do the explicit authorization checks,
-- as with organizations (RT-0009). The policy still protects any future direct access.
ALTER TABLE client_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY client_grants_tenant ON client_grants
  USING (agency_org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Returns the user behind a live token when that user may manage client access
-- in p_org (owner, admin, or creative manager). NULL otherwise.
CREATE FUNCTION client_grant_manager(p_token_hash text, p_org uuid)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.user_id
  FROM sessions s
  JOIN memberships m ON m.user_id = s.user_id AND m.org_id = p_org
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
    AND m.role IN ('organization_owner', 'organization_admin', 'creative_manager')
  LIMIT 1;
$$;

-- Writes an audit entry for p_org. audit_log is FORCEd, so the org must be set
-- for the insert. The previous value is restored afterwards.
CREATE FUNCTION client_grant_audit(p_org uuid, p_actor uuid, p_action text, p_target text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_previous text;
BEGIN
  v_previous := current_setting('app.org_id', true);
  PERFORM set_config('app.org_id', p_org::text, true);
  INSERT INTO audit_log (org_id, actor_user_id, action, target) VALUES (p_org, p_actor, p_action, p_target);
  PERFORM set_config('app.org_id', COALESCE(v_previous, ''), true);
END
$$;

-- Offers a client user access to one client account of p_org until p_expires.
-- The offer does nothing until the client accepts it.
CREATE FUNCTION grant_client_access(p_token_hash text, p_org uuid, p_client_user uuid, p_account text, p_expires timestamptz)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_grant uuid;
BEGIN
  v_actor := client_grant_manager(p_token_hash, p_org);
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to grant client access' USING ERRCODE = '42501';
  END IF;
  IF p_client_user = v_actor THEN
    RAISE EXCEPTION 'cannot grant client access to yourself' USING ERRCODE = '42501';
  END IF;
  IF p_expires <= now() OR p_expires > now() + interval '365 days' THEN
    RAISE EXCEPTION 'client access must expire within 365 days' USING ERRCODE = '22023';
  END IF;
  INSERT INTO client_grants (agency_org_id, client_user_id, client_account, granted_by, expires_at)
  VALUES (p_org, p_client_user, p_account, v_actor, p_expires)
  RETURNING id INTO v_grant;
  PERFORM client_grant_audit(p_org, v_actor, 'client_grant.offered', v_grant::text);
  RETURN v_grant;
END
$$;

-- The client user accepts their own pending offer. Nobody can accept for another user.
CREATE FUNCTION accept_client_grant(p_token_hash text, p_grant uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
  v_org uuid;
BEGIN
  SELECT s.user_id INTO v_user
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  UPDATE client_grants SET accepted_at = now()
  WHERE id = p_grant AND client_user_id = v_user AND accepted_at IS NULL
    AND revoked_at IS NULL AND expires_at > now()
  RETURNING agency_org_id INTO v_org;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'no pending client access to accept' USING ERRCODE = '42501';
  END IF;
  PERFORM client_grant_audit(v_org, v_user, 'client_grant.accepted', p_grant::text);
END
$$;

-- Ends a grant immediately. Only a manager of p_org can revoke a grant in p_org.
CREATE FUNCTION revoke_client_access(p_token_hash text, p_org uuid, p_grant uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
BEGIN
  v_actor := client_grant_manager(p_token_hash, p_org);
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to revoke client access' USING ERRCODE = '42501';
  END IF;
  UPDATE client_grants SET revoked_at = now()
  WHERE id = p_grant AND agency_org_id = p_org AND revoked_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no active client access to revoke' USING ERRCODE = 'P0002';
  END IF;
  PERFORM client_grant_audit(p_org, v_actor, 'client_grant.revoked', p_grant::text);
END
$$;

-- Lists the live grants (pending or accepted) for the client user behind a live
-- session. Agency internals are not returned, only the grant and its account.
CREATE FUNCTION auth_list_client_grants(p_token_hash text)
RETURNS TABLE (grant_id uuid, agency_org_id uuid, client_account text, expires_at timestamptz, accepted boolean)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT g.id, g.agency_org_id, g.client_account, g.expires_at, g.accepted_at IS NOT NULL
  FROM client_grants g
  JOIN sessions s ON s.user_id = g.client_user_id
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
    AND g.revoked_at IS NULL AND g.expires_at > now()
  ORDER BY g.created_at;
$$;

-- True only when the live session's user holds an accepted, unrevoked, unexpired
-- grant for this agency account. Callers must check this before any client read.
CREATE FUNCTION client_access_allowed(p_token_hash text, p_org uuid, p_account text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM client_grants g
    JOIN sessions s ON s.user_id = g.client_user_id
    WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
      AND g.agency_org_id = p_org AND g.client_account = p_account
      AND g.accepted_at IS NOT NULL AND g.revoked_at IS NULL AND g.expires_at > now()
  );
$$;

REVOKE EXECUTE ON FUNCTION client_grant_manager(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION client_grant_audit(uuid, uuid, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION grant_client_access(text, uuid, uuid, text, timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION accept_client_grant(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION revoke_client_access(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_list_client_grants(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION client_access_allowed(text, uuid, text) FROM PUBLIC;

-- The helpers stay unreachable from the runtime role. Only the public functions are granted.
-- client_grants has no direct grants for episode_app.
GRANT EXECUTE ON FUNCTION grant_client_access(text, uuid, uuid, text, timestamptz) TO episode_app;
GRANT EXECUTE ON FUNCTION accept_client_grant(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION revoke_client_access(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION auth_list_client_grants(text) TO episode_app;
GRANT EXECUTE ON FUNCTION client_access_allowed(text, uuid, text) TO episode_app;
