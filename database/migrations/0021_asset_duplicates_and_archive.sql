-- Duplicate warning and archive for the asset library (EP-0318).

-- Finds assets in the caller's organization whose any version has the given content hash.
-- Used to warn before a re-upload. Read access follows the agency read rule.
CREATE FUNCTION find_assets_by_sha256(p_token_hash text, p_org uuid, p_sha256 text)
RETURNS TABLE (id uuid, title text, asset_type text, status text, current_version int,
               created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to search assets' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT DISTINCT s.id, s.title, s.asset_type, s.status, s.current_version, s.created_at
    FROM assets s
    JOIN asset_versions v ON v.asset_id = s.id AND v.org_id = s.org_id
    WHERE s.org_id = p_org AND v.sha256 = p_sha256
    ORDER BY s.created_at DESC, s.id
    LIMIT 20;
END
$$;

-- Marks an asset archived. Nothing is deleted, so approved episodes that use the asset
-- keep their references and versions stay downloadable. Archiving twice is a no-op.
CREATE FUNCTION archive_asset(p_token_hash text, p_org uuid, p_asset uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_found int;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to archive assets' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_found FROM assets s WHERE s.org_id = p_org AND s.id = p_asset;
  IF v_found <> 1 THEN
    RAISE EXCEPTION 'asset not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE assets SET status = 'archived', updated_at = now()
  WHERE org_id = p_org AND id = p_asset AND status <> 'archived';
END
$$;

REVOKE EXECUTE ON FUNCTION find_assets_by_sha256(text, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION archive_asset(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION find_assets_by_sha256(text, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION archive_asset(text, uuid, uuid) TO episode_app;
