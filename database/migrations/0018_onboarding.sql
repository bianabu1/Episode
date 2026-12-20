-- EP-0315 Onboarding checklist engine (ADR 0041).
-- Progress is derived from existing tables, so there is no progress table and no write path.
-- One read-only function returns the timestamps the pure checklist module needs.
-- Client viewers never see onboarding (42501 -> 404). Account scope is agency-only.

CREATE FUNCTION get_onboarding_facts(p_token_hash text, p_org uuid, p_account uuid)
RETURNS TABLE (
  org_created_at timestamptz,
  workspace_kind text,
  member_count integer,
  latest_member_at timestamptz,
  brand_profile_at timestamptz,
  first_account_at timestamptz,
  account_created_at timestamptz,
  brief_at timestamptz,
  campaign_at timestamptz,
  approved_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR v_role = 'client_viewer' THEN
    RAISE EXCEPTION 'organization not found' USING ERRCODE = '42501';
  END IF;

  IF p_account IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM client_accounts ca
    JOIN organizations o ON o.id = ca.org_id
    WHERE ca.id = p_account AND ca.org_id = p_org AND o.workspace_kind = 'agency'
  ) THEN
    RAISE EXCEPTION 'client account not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY
    SELECT
      (SELECT o.created_at FROM organizations o WHERE o.id = p_org),
      (SELECT o.workspace_kind FROM organizations o WHERE o.id = p_org),
      (SELECT count(*)::integer FROM memberships m WHERE m.org_id = p_org AND m.role <> 'client_viewer'),
      (SELECT max(m.created_at) FROM memberships m WHERE m.org_id = p_org AND m.role <> 'client_viewer'),
      (SELECT min(bpv.edited_at) FROM brand_profile_versions bpv WHERE bpv.org_id = p_org),
      (SELECT min(ca.created_at) FROM client_accounts ca WHERE ca.org_id = p_org),
      (SELECT ca.created_at FROM client_accounts ca WHERE ca.id = p_account AND ca.org_id = p_org),
      (SELECT min(b.created_at) FROM briefs b
         WHERE b.org_id = p_org AND (p_account IS NULL OR b.account_id = p_account)),
      (SELECT min(c.created_at) FROM campaigns c
         WHERE c.org_id = p_org AND (p_account IS NULL OR c.account_id = p_account)),
      (SELECT min(r.decided_at) FROM asset_version_reviews r
         WHERE r.org_id = p_org AND r.decision = 'approved');
END
$$;

REVOKE EXECUTE ON FUNCTION get_onboarding_facts(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_onboarding_facts(text, uuid, uuid) TO episode_app;
