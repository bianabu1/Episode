-- 0004_platform_admin.sql
-- Platform Admin access model (EP-0206). Platform staff live in a separate identity
-- domain: their own identities, sessions and audit log. A customer session token
-- never matches a platform session, so no customer can reach a platform function.
-- Tenant data is readable only through a grant that is customer-approved or
-- break-glass, has an expiry, and is audited on both the platform and tenant side.

CREATE TABLE platform_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (length(email) BETWEEN 3 AND 320),
  role text NOT NULL CHECK (role IN (
    'platform_owner',
    'platform_administrator',
    'platform_finance',
    'platform_support',
    'platform_engineering',
    'platform_security_auditor',
    'platform_agent'
  )),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE platform_sessions (
  token_hash text PRIMARY KEY,
  identity_id uuid NOT NULL REFERENCES platform_identities(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  reauthenticated_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CHECK (expires_at > created_at)
);

CREATE INDEX platform_sessions_identity_idx ON platform_sessions (identity_id);

-- Append-only, like audit_log (EP-0207). Entries carry a correlation id.
CREATE TABLE platform_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_identity_id uuid REFERENCES platform_identities(id),
  action text NOT NULL CHECK (length(action) BETWEEN 1 AND 120),
  target_org_id uuid,
  target text,
  reason text,
  correlation_id uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER platform_audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON platform_audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_block_mutation();

CREATE TRIGGER platform_audit_log_no_truncate
  BEFORE TRUNCATE ON platform_audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_block_mutation();

-- Access to one tenant for one platform identity. customer_approved grants come
-- from an organization owner (max 72 hours). break_glass grants come from a
-- platform owner or administrator with a reason and a one-hour expiry.
CREATE TABLE support_access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  identity_id uuid NOT NULL REFERENCES platform_identities(id),
  kind text NOT NULL CHECK (kind IN ('customer_approved', 'break_glass')),
  purpose text NOT NULL CHECK (length(trim(purpose)) BETWEEN 1 AND 500),
  approved_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '72 hours'),
  CHECK (kind = 'break_glass' OR approved_by IS NOT NULL)
);

CREATE INDEX support_access_grants_identity_idx ON support_access_grants (identity_id, org_id);

-- Returns the platform identity behind a live platform token. A customer token
-- matches no platform session and returns no rows.
CREATE FUNCTION platform_resolve_session(p_token_hash text)
RETURNS TABLE (actor_id uuid, actor_role text, reauthenticated_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT i.id, i.role, s.reauthenticated_at
  FROM platform_sessions s
  JOIN platform_identities i ON i.id = s.identity_id
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
    AND i.is_active;
$$;

-- Returns the customer user behind a live token when that user owns p_org.
CREATE FUNCTION customer_owner_user(p_token_hash text, p_org uuid)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.user_id
  FROM sessions s
  JOIN memberships m ON m.user_id = s.user_id AND m.org_id = p_org
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
    AND m.role = 'organization_owner'
  LIMIT 1;
$$;

-- Platform sessions are minted only by the auth service (episode_auth), after it has
-- verified credentials and MFA outside the database.
CREATE FUNCTION platform_create_session(p_identity uuid, p_token_hash text, p_expires timestamptz)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_expires <= now() OR p_expires > now() + interval '12 hours' THEN
    RAISE EXCEPTION 'platform sessions must expire within 12 hours' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM platform_identities WHERE id = p_identity AND is_active) THEN
    RAISE EXCEPTION 'unknown or inactive platform identity' USING ERRCODE = '42501';
  END IF;
  INSERT INTO platform_sessions (token_hash, identity_id, expires_at) VALUES (p_token_hash, p_identity, p_expires);
END
$$;

-- Records a fresh re-authentication for a live platform session. Sensitive actions
-- check how recent it is. The auth service calls this after its own re-auth check.
CREATE FUNCTION platform_reauthenticate(p_token_hash text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_identity uuid;
BEGIN
  UPDATE platform_sessions SET reauthenticated_at = now()
  WHERE token_hash = p_token_hash AND revoked_at IS NULL AND expires_at > now()
  RETURNING identity_id INTO v_identity;
  IF v_identity IS NULL THEN
    RAISE EXCEPTION 'no live platform session to re-authenticate' USING ERRCODE = '42501';
  END IF;
  INSERT INTO platform_audit_log (actor_identity_id, action) VALUES (v_identity, 'platform.reauthenticated');
END
$$;

-- A customer owner approves support access for one platform identity. Only support
-- and administrator roles can receive tenant access; agents, finance and engineering
-- cannot.
CREATE FUNCTION customer_grant_support_access(p_token_hash text, p_org uuid, p_identity uuid, p_purpose text, p_expires timestamptz)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
  v_role text;
  v_grant uuid;
BEGIN
  v_user := customer_owner_user(p_token_hash, p_org);
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'only the organization owner can approve support access' USING ERRCODE = '42501';
  END IF;
  SELECT i.role INTO v_role FROM platform_identities i WHERE i.id = p_identity AND i.is_active;
  IF v_role IS NULL OR v_role NOT IN ('platform_support', 'platform_administrator') THEN
    RAISE EXCEPTION 'this platform role cannot receive tenant support access' USING ERRCODE = '42501';
  END IF;
  IF p_expires <= now() OR p_expires > now() + interval '72 hours' THEN
    RAISE EXCEPTION 'support access must expire within 72 hours' USING ERRCODE = '22023';
  END IF;
  INSERT INTO support_access_grants (org_id, identity_id, kind, purpose, approved_by, expires_at)
  VALUES (p_org, p_identity, 'customer_approved', p_purpose, v_user, p_expires)
  RETURNING id INTO v_grant;
  PERFORM client_grant_audit(p_org, v_user, 'support_access.granted', v_grant::text);
  RETURN v_grant;
END
$$;

-- The owner ends a support grant at once. Expiry needs no action.
CREATE FUNCTION customer_revoke_support_access(p_token_hash text, p_org uuid, p_grant uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
BEGIN
  v_user := customer_owner_user(p_token_hash, p_org);
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'only the organization owner can revoke support access' USING ERRCODE = '42501';
  END IF;
  UPDATE support_access_grants SET revoked_at = now()
  WHERE id = p_grant AND org_id = p_org AND revoked_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no active support access to revoke' USING ERRCODE = 'P0002';
  END IF;
  PERFORM client_grant_audit(p_org, v_user, 'support_access.revoked', p_grant::text);
END
$$;

-- Emergency access. Needs a platform owner or administrator, a login in the last five
-- minutes, and a reason. The grant lasts one hour and is recorded on both sides.
CREATE FUNCTION platform_request_break_glass(p_token_hash text, p_org uuid, p_reason text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_reauth timestamptz;
  v_grant uuid;
BEGIN
  SELECT r.actor_id, r.actor_role, r.reauthenticated_at INTO v_actor, v_role, v_reauth
  FROM platform_resolve_session(p_token_hash) AS r;
  IF v_actor IS NULL OR v_role NOT IN ('platform_owner', 'platform_administrator') THEN
    RAISE EXCEPTION 'not authorized for emergency access' USING ERRCODE = '42501';
  END IF;
  IF v_reauth <= now() - interval '5 minutes' THEN
    RAISE EXCEPTION 'emergency access needs recent re-authentication' USING ERRCODE = '42501';
  END IF;
  IF length(trim(coalesce(p_reason, ''))) < 10 THEN
    RAISE EXCEPTION 'emergency access needs a reason of at least 10 characters' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM organizations o WHERE o.id = p_org) THEN
    RAISE EXCEPTION 'unknown organization' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO support_access_grants (org_id, identity_id, kind, purpose, expires_at)
  VALUES (p_org, v_actor, 'break_glass', p_reason, now() + interval '1 hour')
  RETURNING id INTO v_grant;
  INSERT INTO platform_audit_log (actor_identity_id, action, target_org_id, target, reason)
  VALUES (v_actor, 'support_access.break_glass', p_org, v_grant::text, p_reason);
  PERFORM client_grant_audit(p_org, NULL, 'support_access.break_glass', v_grant::text);
  RETURN v_grant;
END
$$;

-- Reads one tenant's organization record. Requires an active grant for that tenant.
-- Every read is recorded in the platform audit log.
CREATE FUNCTION platform_view_organization(p_token_hash text, p_org uuid)
RETURNS TABLE (organization_id uuid, slug text, display_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT r.actor_id INTO v_actor FROM platform_resolve_session(p_token_hash) AS r;
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM support_access_grants g
    WHERE g.org_id = p_org AND g.identity_id = v_actor
      AND g.revoked_at IS NULL AND g.expires_at > now()
  ) THEN
    RAISE EXCEPTION 'no active support access to this organization' USING ERRCODE = '42501';
  END IF;
  INSERT INTO platform_audit_log (actor_identity_id, action, target_org_id, target)
  VALUES (v_actor, 'tenant.read', p_org, 'organization');
  RETURN QUERY SELECT o.id, o.slug, o.name FROM organizations o WHERE o.id = p_org;
END
$$;

-- Lists only the tenants this identity can currently reach. Support staff cannot
-- browse the whole customer base.
CREATE FUNCTION platform_list_granted_organizations(p_token_hash text)
RETURNS TABLE (organization_id uuid, slug text, display_name text, access_expires_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT o.id, o.slug, o.name, g.expires_at
  FROM support_access_grants g
  JOIN platform_resolve_session(p_token_hash) AS a ON a.actor_id = g.identity_id
  JOIN organizations o ON o.id = g.org_id
  WHERE g.revoked_at IS NULL AND g.expires_at > now()
  ORDER BY g.expires_at;
$$;

REVOKE EXECUTE ON FUNCTION platform_resolve_session(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION customer_owner_user(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION platform_create_session(uuid, text, timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION platform_reauthenticate(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION customer_grant_support_access(text, uuid, uuid, text, timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION customer_revoke_support_access(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION platform_request_break_glass(text, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION platform_view_organization(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION platform_list_granted_organizations(text) FROM PUBLIC;

-- Platform tables have no direct grants for any runtime role. Every path goes through
-- the functions above.
GRANT EXECUTE ON FUNCTION platform_resolve_session(text) TO episode_app;
GRANT EXECUTE ON FUNCTION customer_grant_support_access(text, uuid, uuid, text, timestamptz) TO episode_app;
GRANT EXECUTE ON FUNCTION customer_revoke_support_access(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION platform_request_break_glass(text, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION platform_view_organization(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION platform_list_granted_organizations(text) TO episode_app;
GRANT EXECUTE ON FUNCTION platform_create_session(uuid, text, timestamptz) TO episode_auth;
GRANT EXECUTE ON FUNCTION platform_reauthenticate(text) TO episode_auth;
