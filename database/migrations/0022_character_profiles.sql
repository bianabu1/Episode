-- Character profiles (EP-0320). A profile is a named character with append-only versions.
-- Each scene records the exact profile version it used, so a later edit never changes what an
-- earlier scene was built from. Reference images must be active image assets in the same org.
-- Provider-specific reference passing is not modelled here (see ADR 0047).

CREATE TABLE character_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  series text NOT NULL DEFAULT '' CHECK (length(series) <= 120),
  current_version int NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX character_profiles_org_idx ON character_profiles (org_id, name);

CREATE TABLE character_profile_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES character_profiles(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  version int NOT NULL CHECK (version >= 1),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 500),
  appearance jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(appearance) = 'object' AND length(appearance::text) <= 4000),
  outfits jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(outfits) = 'array' AND length(outfits::text) <= 8000),
  reference_asset_ids uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(reference_asset_ids) <= 20),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profile_id, version)
);

-- Scene uses point at an exact version. The composite key stops a use from naming a version
-- that does not exist.
CREATE TABLE character_profile_uses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL,
  profile_version int NOT NULL CHECK (profile_version >= 1),
  context text NOT NULL CHECK (length(context) BETWEEN 1 AND 200),
  used_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  used_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (profile_id, profile_version)
    REFERENCES character_profile_versions (profile_id, version) ON DELETE CASCADE
);

CREATE INDEX character_profile_uses_profile_idx ON character_profile_uses (profile_id, used_at);

ALTER TABLE character_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY character_profiles_tenant ON character_profiles
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE character_profile_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_profile_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY character_profile_versions_tenant ON character_profile_versions
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE character_profile_uses ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_profile_uses FORCE ROW LEVEL SECURITY;
CREATE POLICY character_profile_uses_tenant ON character_profile_uses
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Every reference must be a distinct, active image asset in the caller's org.
-- Invalid references raise 22023, which the API maps to 422.
CREATE FUNCTION assert_character_references(p_org uuid, p_reference_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_distinct int;
  v_valid int;
BEGIN
  SELECT count(DISTINCT r) INTO v_distinct FROM unnest(p_reference_ids) AS r;
  SELECT count(*) INTO v_valid
  FROM assets s
  WHERE s.org_id = p_org AND s.id = ANY (p_reference_ids) AND s.kind = 'image' AND s.status = 'active';
  IF v_valid <> v_distinct THEN
    RAISE EXCEPTION 'reference assets must be active images in this organization' USING ERRCODE = '22023';
  END IF;
END
$$;

CREATE FUNCTION create_character_profile(
  p_token_hash text, p_org uuid, p_name text, p_series text, p_description text,
  p_appearance jsonb, p_outfits jsonb, p_reference_ids uuid[])
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_profile uuid;
  v_refs uuid[] := COALESCE(p_reference_ids, '{}');
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to create characters' USING ERRCODE = '42501';
  END IF;

  PERFORM assert_character_references(p_org, v_refs);

  INSERT INTO character_profiles (org_id, name, series, current_version, created_by)
  VALUES (p_org, p_name, p_series, 1, v_actor)
  RETURNING id INTO v_profile;

  INSERT INTO character_profile_versions
    (profile_id, org_id, version, description, appearance, outfits, reference_asset_ids, created_by)
  VALUES (v_profile, p_org, 1, p_description, p_appearance, p_outfits, v_refs, v_actor);

  RETURN v_profile;
END
$$;

-- Appends a version. The caller must name the version it edited; a stale value raises P0409
-- so two editors cannot silently overwrite each other.
CREATE FUNCTION add_character_profile_version(
  p_token_hash text, p_org uuid, p_profile uuid, p_expected int, p_description text,
  p_appearance jsonb, p_outfits jsonb, p_reference_ids uuid[])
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
  v_refs uuid[] := COALESCE(p_reference_ids, '{}');
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to edit characters' USING ERRCODE = '42501';
  END IF;

  SELECT p.current_version INTO v_current
  FROM character_profiles p
  WHERE p.org_id = p_org AND p.id = p_profile
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'character not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_current <> p_expected THEN
    RAISE EXCEPTION 'character changed by someone else' USING ERRCODE = 'P0409';
  END IF;

  PERFORM assert_character_references(p_org, v_refs);

  v_next := v_current + 1;
  INSERT INTO character_profile_versions
    (profile_id, org_id, version, description, appearance, outfits, reference_asset_ids, created_by)
  VALUES (p_profile, p_org, v_next, p_description, p_appearance, p_outfits, v_refs, v_actor);

  UPDATE character_profiles SET current_version = v_next, updated_at = now()
  WHERE org_id = p_org AND id = p_profile;

  RETURN v_next;
END
$$;

CREATE FUNCTION list_character_profiles(p_token_hash text, p_org uuid)
RETURNS TABLE (id uuid, name text, series text, current_version int, updated_at timestamptz)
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
    RAISE EXCEPTION 'not authorized to read characters' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT p.id, p.name, p.series, p.current_version, p.updated_at
    FROM character_profiles p
    WHERE p.org_id = p_org
    ORDER BY p.name, p.id;
END
$$;

CREATE FUNCTION list_character_profile_versions(p_token_hash text, p_org uuid, p_profile uuid)
RETURNS TABLE (version int, description text, appearance jsonb, outfits jsonb,
               reference_asset_ids uuid[], created_at timestamptz)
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
    RAISE EXCEPTION 'not authorized to read characters' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_found FROM character_profiles p WHERE p.org_id = p_org AND p.id = p_profile;
  IF v_found <> 1 THEN
    RAISE EXCEPTION 'character not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY
    SELECT v.version, v.description, v.appearance, v.outfits, v.reference_asset_ids, v.created_at
    FROM character_profile_versions v
    WHERE v.org_id = p_org AND v.profile_id = p_profile
    ORDER BY v.version;
END
$$;

-- Records that a scene used a specific profile version. The version must already exist.
CREATE FUNCTION record_character_use(
  p_token_hash text, p_org uuid, p_profile uuid, p_version int, p_context text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_found int;
  v_use uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to record character use' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_found
  FROM character_profile_versions v
  WHERE v.org_id = p_org AND v.profile_id = p_profile AND v.version = p_version;
  IF v_found <> 1 THEN
    RAISE EXCEPTION 'character version not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO character_profile_uses (org_id, profile_id, profile_version, context, used_by)
  VALUES (p_org, p_profile, p_version, p_context, v_actor)
  RETURNING id INTO v_use;

  RETURN v_use;
END
$$;

CREATE FUNCTION list_character_uses(p_token_hash text, p_org uuid, p_profile uuid)
RETURNS TABLE (id uuid, profile_version int, context text, used_at timestamptz)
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
    RAISE EXCEPTION 'not authorized to read character use' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT u.id, u.profile_version, u.context, u.used_at
    FROM character_profile_uses u
    WHERE u.org_id = p_org AND u.profile_id = p_profile
    ORDER BY u.used_at DESC, u.id;
END
$$;

REVOKE EXECUTE ON FUNCTION assert_character_references(uuid, uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION create_character_profile(text, uuid, text, text, text, jsonb, jsonb, uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION add_character_profile_version(text, uuid, uuid, int, text, jsonb, jsonb, uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_character_profiles(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_character_profile_versions(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_character_use(text, uuid, uuid, int, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_character_uses(text, uuid, uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION create_character_profile(text, uuid, text, text, text, jsonb, jsonb, uuid[]) TO episode_app;
GRANT EXECUTE ON FUNCTION add_character_profile_version(text, uuid, uuid, int, text, jsonb, jsonb, uuid[]) TO episode_app;
GRANT EXECUTE ON FUNCTION list_character_profiles(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION list_character_profile_versions(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION record_character_use(text, uuid, uuid, int, text) TO episode_app;
GRANT EXECUTE ON FUNCTION list_character_uses(text, uuid, uuid) TO episode_app;
