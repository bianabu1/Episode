-- Scene reference integration (EP-0321). A scene is an ordered list of references: image assets
-- or character profiles, each with a role. Character references snapshot the profile's current
-- version when the list is saved, so a later profile edit does not change an existing scene.
-- Every resolution is stored with the references_version it was computed from.
-- Provider-specific reference passing is not modelled here (see ADR 0048).

CREATE TABLE scenes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  references_version int NOT NULL DEFAULT 1 CHECK (references_version >= 1),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX scenes_org_idx ON scenes (org_id, created_at);

CREATE TABLE scene_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scene_id uuid NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  position int NOT NULL CHECK (position BETWEEN 1 AND 30),
  role text NOT NULL CHECK (role IN ('character', 'environment', 'object', 'style', 'scene_specific')),
  required boolean NOT NULL DEFAULT false,
  override boolean NOT NULL DEFAULT false,
  -- For character references the slot is the profile id, so two different characters never
  -- conflict. Other roles use a customer-supplied slot such as "location:beach".
  slot text NOT NULL DEFAULT '' CHECK (length(slot) <= 120),
  asset_id uuid REFERENCES assets(id),
  profile_id uuid,
  profile_version int,
  UNIQUE (scene_id, position),
  CHECK ((asset_id IS NULL) <> (profile_id IS NULL)),
  CHECK ((profile_id IS NULL) = (profile_version IS NULL)),
  CHECK ((role = 'character') = (profile_id IS NOT NULL)),
  CHECK (profile_id IS NULL OR slot = profile_id::text),
  FOREIGN KEY (profile_id, profile_version)
    REFERENCES character_profile_versions (profile_id, version)
);

CREATE UNIQUE INDEX scene_references_asset_uniq ON scene_references (scene_id, asset_id)
  WHERE asset_id IS NOT NULL;
CREATE UNIQUE INDEX scene_references_profile_uniq ON scene_references (scene_id, profile_id)
  WHERE profile_id IS NOT NULL;

CREATE TABLE reference_resolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scene_id uuid NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  references_version int NOT NULL CHECK (references_version >= 1),
  status text NOT NULL CHECK (status IN ('ready', 'blocked', 'needs_customer_choice')),
  decisions jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(decisions) = 'array'),
  order_sent jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(order_sent) = 'array'),
  provider_limit int CHECK (provider_limit IS NULL OR provider_limit >= 1),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX reference_resolutions_scene_idx ON reference_resolutions (scene_id, created_at);

ALTER TABLE scenes ENABLE ROW LEVEL SECURITY;
ALTER TABLE scenes FORCE ROW LEVEL SECURITY;
CREATE POLICY scenes_tenant ON scenes
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE scene_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE scene_references FORCE ROW LEVEL SECURITY;
CREATE POLICY scene_references_tenant ON scene_references
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE reference_resolutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE reference_resolutions FORCE ROW LEVEL SECURITY;
CREATE POLICY reference_resolutions_tenant ON reference_resolutions
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION create_scene(p_token_hash text, p_org uuid, p_title text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_scene uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to create scenes' USING ERRCODE = '42501';
  END IF;

  INSERT INTO scenes (org_id, title, created_by)
  VALUES (p_org, p_title, v_actor)
  RETURNING id INTO v_scene;

  RETURN v_scene;
END
$$;

CREATE FUNCTION list_scene_references(p_token_hash text, p_org uuid, p_scene uuid)
RETURNS TABLE ("position" int, role text, required boolean, override boolean, slot text,
               asset_id uuid, profile_id uuid, profile_version int, available boolean)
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
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to read scenes' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_found FROM scenes s WHERE s.org_id = p_org AND s.id = p_scene;
  IF v_found <> 1 THEN
    RAISE EXCEPTION 'scene not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY
    SELECT r.position, r.role, r.required, r.override, r.slot, r.asset_id, r.profile_id,
           r.profile_version,
           CASE
             WHEN r.asset_id IS NOT NULL THEN EXISTS (
               SELECT 1 FROM assets a
               JOIN asset_versions av ON av.asset_id = a.id AND av.version = a.current_version
               WHERE a.id = r.asset_id AND a.org_id = p_org
                 AND a.status = 'active' AND av.scan_status = 'clean')
             ELSE true
           END AS available
    FROM scene_references r
    WHERE r.org_id = p_org AND r.scene_id = p_scene
    ORDER BY r.position;
END
$$;

CREATE FUNCTION get_scene_version(p_token_hash text, p_org uuid, p_scene uuid)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_version int;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to read scenes' USING ERRCODE = '42501';
  END IF;

  SELECT s.references_version INTO v_version FROM scenes s WHERE s.org_id = p_org AND s.id = p_scene;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'scene not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_version;
END
$$;

-- Replaces the whole reference list. Items are validated here (SQLSTATE 22023 for bad input).
-- The caller passes expected_version; a stale value raises P0409 so two editors cannot
-- overwrite each other. Reordering is a replacement with the same items in a new order.
CREATE FUNCTION set_scene_references(
  p_token_hash text, p_org uuid, p_scene uuid, p_expected int, p_items jsonb)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_current int;
  v_next int;
  v_item jsonb;
  v_pos int := 0;
  v_ref_role text;
  v_required boolean;
  v_override boolean;
  v_asset uuid;
  v_profile uuid;
  v_profile_version int;
  v_slot text;
  v_exists boolean;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to edit scenes' USING ERRCODE = '42501';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'references must be an array' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_items) > 30 THEN
    RAISE EXCEPTION 'too many references' USING ERRCODE = '22023';
  END IF;

  SELECT s.references_version INTO v_current
  FROM scenes s WHERE s.org_id = p_org AND s.id = p_scene
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'scene not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_current <> p_expected THEN
    RAISE EXCEPTION 'scene references changed by someone else' USING ERRCODE = 'P0409';
  END IF;

  DELETE FROM scene_references WHERE org_id = p_org AND scene_id = p_scene;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_pos := v_pos + 1;
    v_ref_role := v_item->>'role';
    IF v_ref_role IS NULL OR v_ref_role NOT IN ('character', 'environment', 'object', 'style', 'scene_specific') THEN
      RAISE EXCEPTION 'unknown reference role' USING ERRCODE = '22023';
    END IF;
    v_required := COALESCE((v_item->>'required')::boolean, false);
    v_override := COALESCE((v_item->>'override')::boolean, false);
    v_asset := NULLIF(v_item->>'assetId', '')::uuid;
    v_profile := NULLIF(v_item->>'profileId', '')::uuid;

    IF (v_asset IS NULL) = (v_profile IS NULL) THEN
      RAISE EXCEPTION 'each reference needs exactly one of assetId or profileId' USING ERRCODE = '22023';
    END IF;
    IF (v_ref_role = 'character') <> (v_profile IS NOT NULL) THEN
      RAISE EXCEPTION 'character references must name a profile; other roles must name an asset' USING ERRCODE = '22023';
    END IF;

    IF v_profile IS NOT NULL THEN
      SELECT p.current_version INTO v_profile_version
      FROM character_profiles p WHERE p.org_id = p_org AND p.id = v_profile;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'character not found in this organization' USING ERRCODE = '22023';
      END IF;
      v_slot := v_profile::text;
      SELECT EXISTS (SELECT 1 FROM scene_references r
                     WHERE r.scene_id = p_scene AND r.profile_id = v_profile) INTO v_exists;
    ELSE
      SELECT EXISTS (
        SELECT 1 FROM assets a
        JOIN asset_versions av ON av.asset_id = a.id AND av.version = a.current_version
        WHERE a.id = v_asset AND a.org_id = p_org
          AND a.kind = 'image' AND a.status = 'active' AND av.scan_status = 'clean'
      ) INTO v_exists;
      IF NOT v_exists THEN
        RAISE EXCEPTION 'reference assets must be clean, active images in this organization' USING ERRCODE = '22023';
      END IF;
      v_slot := COALESCE(v_item->>'slot', '');
      v_profile_version := NULL;
      SELECT EXISTS (SELECT 1 FROM scene_references r
                     WHERE r.scene_id = p_scene AND r.asset_id = v_asset) INTO v_exists;
    END IF;
    IF v_exists THEN
      RAISE EXCEPTION 'the same reference appears twice in this scene' USING ERRCODE = '22023';
    END IF;

    INSERT INTO scene_references
      (scene_id, org_id, position, role, required, override, slot, asset_id, profile_id, profile_version)
    VALUES
      (p_scene, p_org, v_pos, v_ref_role, v_required, v_override, v_slot, v_asset, v_profile, v_profile_version);
  END LOOP;

  v_next := v_current + 1;
  UPDATE scenes SET references_version = v_next, updated_at = now()
  WHERE org_id = p_org AND id = p_scene;

  RETURN v_next;
END
$$;

-- Stores a resolution computed by the API. The references_version must match the scene's
-- current version, so a resolution is never stored against a list that has since changed.
CREATE FUNCTION record_reference_resolution(
  p_token_hash text, p_org uuid, p_scene uuid, p_version int, p_status text,
  p_decisions jsonb, p_order jsonb, p_provider_limit int)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_current int;
  v_id uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to record resolutions' USING ERRCODE = '42501';
  END IF;

  SELECT s.references_version INTO v_current
  FROM scenes s WHERE s.org_id = p_org AND s.id = p_scene
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'scene not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_current <> p_version THEN
    RAISE EXCEPTION 'scene references changed by someone else' USING ERRCODE = 'P0409';
  END IF;

  INSERT INTO reference_resolutions
    (scene_id, org_id, references_version, status, decisions, order_sent, provider_limit, created_by)
  VALUES
    (p_scene, p_org, p_version, p_status, p_decisions, p_order, p_provider_limit, v_actor)
  RETURNING id INTO v_id;

  RETURN v_id;
END
$$;

CREATE FUNCTION list_reference_resolutions(p_token_hash text, p_org uuid, p_scene uuid)
RETURNS TABLE (id uuid, references_version int, status text, decisions jsonb,
               order_sent jsonb, provider_limit int, created_at timestamptz)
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
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to read resolutions' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_found FROM scenes s WHERE s.org_id = p_org AND s.id = p_scene;
  IF v_found <> 1 THEN
    RAISE EXCEPTION 'scene not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY
    SELECT r.id, r.references_version, r.status, r.decisions, r.order_sent, r.provider_limit, r.created_at
    FROM reference_resolutions r
    WHERE r.org_id = p_org AND r.scene_id = p_scene
    ORDER BY r.created_at DESC, r.id;
END
$$;

REVOKE EXECUTE ON FUNCTION create_scene(text, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_scene_version(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_scene_references(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION set_scene_references(text, uuid, uuid, int, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_reference_resolution(text, uuid, uuid, int, text, jsonb, jsonb, int) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_reference_resolutions(text, uuid, uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION create_scene(text, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION get_scene_version(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION list_scene_references(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION set_scene_references(text, uuid, uuid, int, jsonb) TO episode_app;
GRANT EXECUTE ON FUNCTION record_reference_resolution(text, uuid, uuid, int, text, jsonb, jsonb, int) TO episode_app;
GRANT EXECUTE ON FUNCTION list_reference_resolutions(text, uuid, uuid) TO episode_app;
