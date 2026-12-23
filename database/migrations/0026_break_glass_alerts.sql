-- Break-glass alerts for tenants (EP-0021 / boundary review gap G3). Each emergency grant creates an
-- alert for every organization owner, so a tenant sees platform access to its data. The alert is
-- written in the same transaction as the grant and its platform audit row. Tenant data, so RLS applies.
-- Owners read their alerts through list_security_alerts; the table has no direct grants.

CREATE TABLE tenant_security_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('break_glass_access')),
  grant_id uuid NOT NULL REFERENCES support_access_grants(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tenant_security_alerts_recipient_idx ON tenant_security_alerts (org_id, recipient_user_id, created_at DESC);

ALTER TABLE tenant_security_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_security_alerts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_security_alerts_tenant ON tenant_security_alerts
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Same checks and rate limits as migration 0005, plus one alert per organization owner.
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
  INSERT INTO tenant_security_alerts (org_id, recipient_user_id, kind, grant_id)
  SELECT p_org, m.user_id, 'break_glass_access', v_grant
  FROM memberships m
  WHERE m.org_id = p_org AND m.role = 'organization_owner';
  RETURN v_grant;
END
$$;

CREATE FUNCTION list_security_alerts(p_token_hash text, p_org uuid)
RETURNS TABLE (id uuid, kind text, grant_id uuid, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR v_role <> 'organization_owner' THEN
    RAISE EXCEPTION 'only the organization owner can read security alerts' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT t.id, t.kind, t.grant_id, t.created_at
    FROM tenant_security_alerts t
    WHERE t.org_id = p_org AND t.recipient_user_id = v_actor
    ORDER BY t.created_at DESC;
END
$$;

REVOKE EXECUTE ON FUNCTION list_security_alerts(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION list_security_alerts(text, uuid) TO episode_app;
