-- 0020_asset_type_registry.sql
-- Asset type registry and library extension (EP-0317). Asset types are rows, not code.
-- Each row's `fields` drives both server-side metadata validation and the UI form, so
-- adding a type is an INSERT into asset_types. An asset keeps one stable ID across versions.

CREATE TABLE asset_types (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  category text NOT NULL CHECK (length(category) BETWEEN 1 AND 40),
  fields jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(fields) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Reference data shared by every tenant, so it has no RLS policy.
INSERT INTO asset_types (key, label, category, fields) VALUES
  ('character', 'Character', 'character',
   '[{"key":"role","label":"Role","type":"text","required":true,"maxLength":80},
     {"key":"description","label":"Description","type":"text","required":false,"maxLength":500}]'),
  ('outfit', 'Outfit', 'outfit',
   '[{"key":"garment","label":"Garment","type":"text","required":true,"maxLength":120},
     {"key":"season","label":"Season","type":"select","required":false,
       "options":["spring","summer","autumn","winter","all_year"]}]'),
  ('location', 'Location', 'location',
   '[{"key":"setting","label":"Setting","type":"select","required":true,
       "options":["indoor","outdoor","studio","virtual"]},
     {"key":"description","label":"Description","type":"text","required":false,"maxLength":500}]'),
  ('object', 'Object', 'object',
   '[{"key":"material","label":"Material","type":"text","required":false,"maxLength":120}]'),
  ('style', 'Style', 'style',
   '[{"key":"palette","label":"Palette","type":"text","required":false,"maxLength":200},
     {"key":"mood","label":"Mood","type":"text","required":false,"maxLength":200}]'),
  ('scene_specific', 'Scene-specific', 'scene',
   '[{"key":"scene","label":"Scene","type":"text","required":true,"maxLength":120},
     {"key":"shot","label":"Shot","type":"select","required":false,"options":["wide","medium","close_up"]}]'),
  ('background', 'Background', 'background',
   '[{"key":"setting","label":"Setting","type":"text","required":false,"maxLength":120}]'),
  ('brand', 'Brand', 'brand',
   '[{"key":"brandName","label":"Brand name","type":"text","required":true,"maxLength":120},
     {"key":"guidelineRef","label":"Guideline reference","type":"text","required":false,"maxLength":200}]'),
  ('product', 'Product', 'product',
   '[{"key":"productName","label":"Product name","type":"text","required":true,"maxLength":120},
     {"key":"sku","label":"SKU","type":"text","required":false,"maxLength":60}]'),
  ('other', 'Other', 'other',
   '[{"key":"notes","label":"Notes","type":"text","required":false,"maxLength":500}]');

ALTER TABLE assets
  ADD COLUMN asset_type text NOT NULL DEFAULT 'other' REFERENCES asset_types(key),
  ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}'
    CHECK (jsonb_typeof(metadata) = 'object' AND octet_length(metadata::text) <= 4096);

CREATE INDEX assets_type_idx ON assets (org_id, asset_type);

-- Links between assets in the same tenant, e.g. an outfit that pairs with a character.
CREATE TABLE asset_relationships (
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  from_asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  to_asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  relation text NOT NULL CHECK (relation IN ('uses', 'pairs_with', 'variant_of', 'part_of')),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_asset_id, to_asset_id, relation),
  CHECK (from_asset_id <> to_asset_id)
);

-- Usage history records which version of an asset was used, and where.
CREATE TABLE asset_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  version int NOT NULL CHECK (version >= 1),
  context text NOT NULL CHECK (length(context) BETWEEN 1 AND 120),
  used_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  used_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX asset_usage_asset_idx ON asset_usage_events (org_id, asset_id, used_at DESC);

ALTER TABLE asset_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_relationships FORCE ROW LEVEL SECURITY;
CREATE POLICY asset_relationships_tenant ON asset_relationships
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE asset_usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_usage_events FORCE ROW LEVEL SECURITY;
CREATE POLICY asset_usage_events_tenant ON asset_usage_events
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- The signatures change, so the old functions are dropped first. Dropping a function also
-- drops its grants, so the grants are reissued below.
DROP FUNCTION create_asset(text, uuid, uuid, uuid, text, text, text, text[], text, text, text, bigint, text, text);
DROP FUNCTION list_assets(text, uuid);

-- Creates an asset and its first version with a registry type and validated metadata.
-- The app validates metadata against the registry before calling; the type check here
-- keeps the database honest if another caller skips that step.
CREATE FUNCTION create_asset(
  p_token_hash text, p_org uuid, p_asset uuid, p_version uuid, p_folder text, p_title text,
  p_kind text, p_tags text[], p_rights text, p_storage_key text, p_content_type text,
  p_byte_size bigint, p_sha256 text, p_scan_status text, p_asset_type text, p_metadata jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to upload assets' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM asset_types t WHERE t.key = p_asset_type) THEN
    RAISE EXCEPTION 'unknown asset type' USING ERRCODE = '22023';
  END IF;

  INSERT INTO assets (id, org_id, folder, title, kind, tags, rights_status, asset_type, metadata, created_by)
  VALUES (p_asset, p_org, COALESCE(p_folder, ''), p_title, p_kind, COALESCE(p_tags, '{}'),
          COALESCE(p_rights, 'unknown'), p_asset_type, COALESCE(p_metadata, '{}'::jsonb), v_actor);

  INSERT INTO asset_versions (id, asset_id, org_id, version, storage_key, content_type, byte_size,
                              sha256, scan_status, uploaded_by)
  VALUES (p_version, p_asset, p_org, 1, p_storage_key, p_content_type, p_byte_size, p_sha256,
          p_scan_status, v_actor);

  RETURN p_asset;
END
$$;

-- Lists assets for agency roles. Optional filters narrow by type, tag, or a case-insensitive
-- title match. Storage keys are never returned.
CREATE FUNCTION list_assets(p_token_hash text, p_org uuid, p_asset_type text DEFAULT NULL,
                            p_tag text DEFAULT NULL, p_query text DEFAULT NULL)
RETURNS TABLE (id uuid, folder text, title text, kind text, asset_type text, metadata jsonb,
               tags text[], rights_status text, status text, current_version int,
               created_at timestamptz, updated_at timestamptz)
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
    RAISE EXCEPTION 'not authorized to list assets' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT s.id, s.folder, s.title, s.kind, s.asset_type, s.metadata, s.tags, s.rights_status,
           s.status, s.current_version, s.created_at, s.updated_at
    FROM assets s
    WHERE s.org_id = p_org
      AND (p_asset_type IS NULL OR s.asset_type = p_asset_type)
      AND (p_tag IS NULL OR p_tag = ANY (s.tags))
      AND (p_query IS NULL OR strpos(lower(s.title), lower(p_query)) > 0)
    ORDER BY s.created_at DESC, s.id;
END
$$;

-- Links two assets in the same tenant. Both must exist in the caller's organization.
CREATE FUNCTION set_asset_relationship(p_token_hash text, p_org uuid, p_from uuid, p_to uuid, p_relation text)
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
    RAISE EXCEPTION 'not authorized to link assets' USING ERRCODE = '42501';
  END IF;
  IF p_from = p_to THEN
    RAISE EXCEPTION 'an asset cannot link to itself' USING ERRCODE = '22023';
  END IF;
  IF p_relation NOT IN ('uses', 'pairs_with', 'variant_of', 'part_of') THEN
    RAISE EXCEPTION 'unknown relation' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_found FROM assets s WHERE s.org_id = p_org AND s.id IN (p_from, p_to);
  IF v_found <> 2 THEN
    RAISE EXCEPTION 'asset not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO asset_relationships (org_id, from_asset_id, to_asset_id, relation, created_by)
  VALUES (p_org, p_from, p_to, p_relation, v_actor)
  ON CONFLICT DO NOTHING;
END
$$;

CREATE FUNCTION list_asset_relationships(p_token_hash text, p_org uuid, p_asset uuid)
RETURNS TABLE (from_asset_id uuid, to_asset_id uuid, relation text, created_at timestamptz)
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
    RAISE EXCEPTION 'not authorized to view asset links' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT r.from_asset_id, r.to_asset_id, r.relation, r.created_at
    FROM asset_relationships r
    WHERE r.org_id = p_org AND (r.from_asset_id = p_asset OR r.to_asset_id = p_asset)
    ORDER BY r.created_at DESC, r.from_asset_id, r.to_asset_id, r.relation;
END
$$;

-- Records that an asset version was used in a given context. The version is read from the
-- asset at write time so usage always points at the version that was current then.
CREATE FUNCTION record_asset_usage(p_token_hash text, p_org uuid, p_asset uuid, p_context text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_version int;
  v_id uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to record asset usage' USING ERRCODE = '42501';
  END IF;

  SELECT s.current_version INTO v_version FROM assets s WHERE s.id = p_asset AND s.org_id = p_org;
  IF v_version IS NULL THEN
    RAISE EXCEPTION 'asset not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO asset_usage_events (org_id, asset_id, version, context, used_by)
  VALUES (p_org, p_asset, v_version, p_context, v_actor)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

CREATE FUNCTION list_asset_usage(p_token_hash text, p_org uuid, p_asset uuid)
RETURNS TABLE (id uuid, version int, context text, used_at timestamptz)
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
    RAISE EXCEPTION 'not authorized to view asset usage' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT u.id, u.version, u.context, u.used_at
    FROM asset_usage_events u
    WHERE u.org_id = p_org AND u.asset_id = p_asset
    ORDER BY u.used_at DESC, u.id
    LIMIT 200;
END
$$;

REVOKE EXECUTE ON FUNCTION create_asset(text, uuid, uuid, uuid, text, text, text, text[], text, text, text, bigint, text, text, text, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_assets(text, uuid, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION set_asset_relationship(text, uuid, uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_asset_relationships(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_asset_usage(text, uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_asset_usage(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION create_asset(text, uuid, uuid, uuid, text, text, text, text[], text, text, text, bigint, text, text, text, jsonb) TO episode_app;
GRANT EXECUTE ON FUNCTION list_assets(text, uuid, text, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION set_asset_relationship(text, uuid, uuid, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION list_asset_relationships(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION record_asset_usage(text, uuid, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION list_asset_usage(text, uuid, uuid) TO episode_app;
GRANT SELECT ON asset_types TO episode_app;
