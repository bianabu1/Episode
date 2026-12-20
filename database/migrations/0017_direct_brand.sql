-- EP-0313 Direct Brand Workspace (ADR 0039).
-- A workspace is either an agency (client accounts, four-eyes approval by default) or a
-- direct brand (one org that is both tenant and brand, self-approval allowed).
-- Existing organizations keep the agency kind and four-eyes approval.

ALTER TABLE organizations
  ADD COLUMN workspace_kind text NOT NULL DEFAULT 'agency'
    CHECK (workspace_kind IN ('agency', 'direct_brand')),
  ADD COLUMN self_approval_allowed boolean NOT NULL DEFAULT false;

-- Replaces the 3-argument version from 0001. The new argument has a default, so existing
-- 3-argument calls keep working as agency workspaces.
DROP FUNCTION create_organization(text, text, text);

CREATE FUNCTION create_organization(p_token_hash text, p_slug text, p_name text, p_kind text DEFAULT 'agency')
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
  v_org uuid;
  v_previous text;
BEGIN
  SELECT s.user_id INTO v_user
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not authorized to create organizations' USING ERRCODE = '42501';
  END IF;

  IF p_kind NOT IN ('agency', 'direct_brand') THEN
    RAISE EXCEPTION 'unknown workspace kind' USING ERRCODE = '22023';
  END IF;

  BEGIN
    INSERT INTO organizations (slug, name, workspace_kind, self_approval_allowed)
    VALUES (p_slug, p_name, p_kind, p_kind = 'direct_brand')
    RETURNING id INTO v_org;
  EXCEPTION WHEN unique_violation THEN
    -- Hide the duplicate key value from the error message (RT-0009 follow-up).
    RAISE EXCEPTION 'organization could not be created' USING ERRCODE = '23505';
  END;
  -- memberships and audit_log are forced under RLS, so the new org must be the
  -- active one while they are written. The previous value is restored after.
  v_previous := current_setting('app.org_id', true);
  PERFORM set_config('app.org_id', v_org::text, true);
  INSERT INTO memberships (org_id, user_id, role) VALUES (v_org, v_user, 'organization_owner');
  INSERT INTO audit_log (org_id, actor_user_id, action, target)
  VALUES (v_org, v_user, 'organization.created', v_org::text);
  PERFORM set_config('app.org_id', COALESCE(v_previous, ''), true);
  RETURN v_org;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_organization(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION create_organization(text, text, text, text) TO episode_app;

-- Returns the workspace kind for a member. Non-members get 42501 (mapped to 404 by the API).
CREATE FUNCTION get_workspace(p_token_hash text, p_org uuid)
RETURNS TABLE (workspace_kind text, self_approval_allowed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT a.user_id INTO v_actor FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'organization not found' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT o.workspace_kind, o.self_approval_allowed FROM organizations o WHERE o.id = p_org;
END
$$;

REVOKE EXECUTE ON FUNCTION get_workspace(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_workspace(text, uuid) TO episode_app;

-- Same as 0011, except the uploader may approve their own version only when the
-- organization allows self-approval (direct brands). Agency four-eyes is unchanged.
CREATE OR REPLACE FUNCTION record_asset_review(p_token_hash text, p_org uuid, p_asset uuid, p_version uuid,
                                               p_decision text, p_note text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_scan text;
  v_uploader uuid;
  v_review uuid;
  v_self_approval boolean;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_approve(v_role) THEN
    RAISE EXCEPTION 'not authorized to decide on assets' USING ERRCODE = '42501';
  END IF;

  SELECT av.scan_status, av.uploaded_by INTO v_scan, v_uploader
  FROM asset_versions av
  WHERE av.id = p_version AND av.asset_id = p_asset AND av.org_id = p_org;
  IF v_uploader IS NULL THEN
    RAISE EXCEPTION 'asset version not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_decision NOT IN ('approved', 'revision_requested') THEN
    RAISE EXCEPTION 'unknown review decision' USING ERRCODE = '22023';
  END IF;

  IF p_decision = 'approved' THEN
    IF v_scan <> 'clean' THEN
      RAISE EXCEPTION 'asset version is not ready' USING ERRCODE = '55000';
    END IF;
    SELECT o.self_approval_allowed INTO v_self_approval FROM organizations o WHERE o.id = p_org;
    IF v_uploader = v_actor AND NOT COALESCE(v_self_approval, false) THEN
      RAISE EXCEPTION 'the uploader cannot approve their own version' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO asset_version_reviews (org_id, asset_version_id, decision, note, decided_by)
  VALUES (p_org, p_version, p_decision, COALESCE(p_note, ''), v_actor)
  RETURNING id INTO v_review;

  IF v_uploader <> v_actor THEN
    INSERT INTO notifications (org_id, recipient_user_id, kind, asset_id, asset_version_id)
    VALUES (p_org, v_uploader, 'review_decision', p_asset, p_version);
  END IF;

  RETURN v_review;
END
$$;
