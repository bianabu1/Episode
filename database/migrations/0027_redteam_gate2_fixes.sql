-- Red Team Gate 2 fixes for Phase 3 and Phase 4 (findings RT-0020 and RT-0021).
--
-- RT-0020: claim_webhook_event and release_webhook_event were executable by PUBLIC, so any database
-- role could release a claim. Only episode_app may execute them.
--
-- RT-0021: platform_request_break_glass inserted tenant_security_alerts without setting app.org_id.
-- The table is FORCE row-level secured, so the insert only worked for a superuser or BYPASSRLS owner.
-- The function now sets the tenant context before the insert, as the other tenant functions do.

REVOKE EXECUTE ON FUNCTION claim_webhook_event(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION release_webhook_event(text, text) FROM PUBLIC;

-- Same checks and rate limits as migration 0026, with the tenant context set before the alert insert.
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
  -- RT-0021: set the tenant context for the alert rows (transaction-local, as in the other functions).
  PERFORM set_config('app.org_id', p_org::text, true);
  INSERT INTO tenant_security_alerts (org_id, recipient_user_id, kind, grant_id)
  SELECT p_org, m.user_id, 'break_glass_access', v_grant
  FROM memberships m
  WHERE m.org_id = p_org AND m.role = 'organization_owner';
  RETURN v_grant;
END
$$;
