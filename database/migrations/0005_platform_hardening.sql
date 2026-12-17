-- 0005_platform_hardening.sql
-- Fixes from the EP-0206 security review (RT-0012 to RT-0016, RT-0018).

-- RT-0014: fire for every session, including session_replication_role = replica.
ALTER TABLE audit_log ENABLE ALWAYS TRIGGER audit_log_no_update_delete;
ALTER TABLE audit_log ENABLE ALWAYS TRIGGER audit_log_no_truncate;
ALTER TABLE platform_audit_log ENABLE ALWAYS TRIGGER platform_audit_log_no_update_delete;
ALTER TABLE platform_audit_log ENABLE ALWAYS TRIGGER platform_audit_log_no_truncate;

-- RT-0015: every platform session mint is recorded on the platform side.
CREATE OR REPLACE FUNCTION platform_create_session(p_identity uuid, p_token_hash text, p_expires timestamptz)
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
  INSERT INTO platform_audit_log (actor_identity_id, action) VALUES (p_identity, 'platform.session_created');
END
$$;

-- RT-0012: a platform session can be ended at runtime, for example on logout, on
-- suspected compromise, or when an identity is deactivated.
CREATE FUNCTION platform_revoke_session(p_token_hash text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_identity uuid;
BEGIN
  UPDATE platform_sessions SET revoked_at = now()
  WHERE token_hash = p_token_hash AND revoked_at IS NULL
  RETURNING identity_id INTO v_identity;
  IF v_identity IS NULL THEN
    RAISE EXCEPTION 'no live platform session to revoke' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO platform_audit_log (actor_identity_id, action) VALUES (v_identity, 'platform.session_revoked');
END
$$;

REVOKE EXECUTE ON FUNCTION platform_revoke_session(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform_revoke_session(text) TO episode_auth;

-- RT-0013: break-glass is rate limited. One identity gets at most two grants per
-- tenant in 24 hours, and a tenant sees at most four in total across all identities.
-- Customer notification is sent by the notification service from the tenant audit row.
CREATE OR REPLACE FUNCTION platform_request_break_glass(p_token_hash text, p_org uuid, p_reason text)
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
  -- Serialise break-glass per organisation so concurrent requests cannot both pass the count (RT-0013).
  PERFORM pg_advisory_xact_lock(hashtext('break_glass:' || p_org::text));
  IF (SELECT count(*) FROM support_access_grants g
      WHERE g.kind = 'break_glass' AND g.identity_id = v_actor AND g.org_id = p_org
        AND g.created_at > now() - interval '24 hours') >= 2 THEN
    RAISE EXCEPTION 'emergency access limit reached for this identity' USING ERRCODE = '53400';
  END IF;
  IF (SELECT count(*) FROM support_access_grants g
      WHERE g.kind = 'break_glass' AND g.org_id = p_org
        AND g.created_at > now() - interval '24 hours') >= 4 THEN
    RAISE EXCEPTION 'emergency access limit reached for this organization' USING ERRCODE = '53400';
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

-- RT-0016 and RT-0018: a grant works only while its identity is active and still holds
-- a role that may receive tenant access. The tenant sees who read the record.
CREATE OR REPLACE FUNCTION platform_view_organization(p_token_hash text, p_org uuid)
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
    JOIN platform_identities i ON i.id = g.identity_id
    WHERE g.org_id = p_org AND g.identity_id = v_actor
      AND g.revoked_at IS NULL AND g.expires_at > now()
      AND i.is_active AND i.role IN ('platform_owner', 'platform_administrator', 'platform_support')
  ) THEN
    RAISE EXCEPTION 'no active support access to this organization' USING ERRCODE = '42501';
  END IF;
  INSERT INTO platform_audit_log (actor_identity_id, action, target_org_id, target)
  VALUES (v_actor, 'tenant.read', p_org, 'organization');
  PERFORM client_grant_audit(p_org, NULL, 'tenant.read', 'organization read by platform identity ' || v_actor::text);
  RETURN QUERY SELECT o.id, o.slug, o.name FROM organizations o WHERE o.id = p_org;
END
$$;

-- Lists only the tenants this identity can currently reach, and records the list call.
DROP FUNCTION platform_list_granted_organizations(text);

CREATE FUNCTION platform_list_granted_organizations(p_token_hash text)
RETURNS TABLE (organization_id uuid, slug text, display_name text, access_expires_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT r.actor_id INTO v_actor FROM platform_resolve_session(p_token_hash) AS r;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'no live platform session' USING ERRCODE = '42501';
  END IF;
  INSERT INTO platform_audit_log (actor_identity_id, action) VALUES (v_actor, 'tenant.list');
  RETURN QUERY
    SELECT o.id, o.slug, o.name, g.expires_at
    FROM support_access_grants g
    JOIN platform_identities i ON i.id = g.identity_id
    JOIN organizations o ON o.id = g.org_id
    WHERE g.identity_id = v_actor AND g.revoked_at IS NULL AND g.expires_at > now()
      AND i.is_active AND i.role IN ('platform_owner', 'platform_administrator', 'platform_support')
    ORDER BY g.expires_at;
END
$$;

REVOKE EXECUTE ON FUNCTION platform_list_granted_organizations(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform_list_granted_organizations(text) TO episode_app;
