-- Executive overview (EP-0311). One read function returns persisted counts only, so every
-- number can be traced to a table and drilled through to the list that produced it.
-- Only agency roles may read it. Non-members and client viewers both get 42501, which the
-- API maps to 404 (ADR 0037), so the overview is not visible to people it does not serve.

CREATE FUNCTION get_executive_overview(p_token_hash text, p_org uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_campaigns jsonb;
  v_assets jsonb;
  v_unread bigint;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'overview not available' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_object_agg(st.status, COALESCE(c.n, 0))
    INTO v_campaigns
    FROM unnest(ARRAY['draft', 'in_review', 'approved', 'active', 'paused', 'completed']) AS st(status)
    LEFT JOIN (
      SELECT status, count(*) AS n FROM campaigns WHERE org_id = p_org GROUP BY status
    ) c ON c.status = st.status;

  WITH latest AS (
    SELECT DISTINCT ON (av.asset_id) av.id
      FROM asset_versions av
     WHERE av.org_id = p_org
     ORDER BY av.asset_id, av.version DESC
  ), last_decision AS (
    SELECT DISTINCT ON (r.asset_version_id) r.asset_version_id, r.decision
      FROM asset_version_reviews r
     WHERE r.org_id = p_org
     ORDER BY r.asset_version_id, r.seq DESC
  )
  SELECT jsonb_build_object(
           'awaiting_review', count(*) FILTER (WHERE ld.decision IS NULL),
           'needs_revision', count(*) FILTER (WHERE ld.decision = 'revision_requested'),
           'approved', count(*) FILTER (WHERE ld.decision = 'approved'))
    INTO v_assets
    FROM latest l
    LEFT JOIN last_decision ld ON ld.asset_version_id = l.id;

  SELECT count(*) INTO v_unread
    FROM notifications
   WHERE org_id = p_org AND recipient_user_id = v_actor AND read_at IS NULL;

  RETURN jsonb_build_object(
    'campaigns', v_campaigns,
    'assets', v_assets,
    'unread_notifications', v_unread);
END;
$$;

REVOKE EXECUTE ON FUNCTION get_executive_overview(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_executive_overview(text, uuid) TO episode_app;
