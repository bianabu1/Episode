-- 0010_asset_library.sql
-- Asset library (EP-0307). Files live in object storage under keys the server
-- builds from tenant, asset and version IDs; clients never choose a key. Every
-- check reads the token-bound session and the database clock.

CREATE TABLE assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  folder text NOT NULL DEFAULT '' CHECK (length(folder) <= 120),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  kind text NOT NULL CHECK (kind IN ('image', 'video', 'document')),
  tags text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 20),
  rights_status text NOT NULL DEFAULT 'unknown'
    CHECK (rights_status IN ('owned', 'licensed', 'client_supplied', 'unknown')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  current_version int NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX assets_org_idx ON assets (org_id, folder);

-- Versions are append-only. A version is only downloadable once its scan is clean.
CREATE TABLE asset_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  version int NOT NULL CHECK (version >= 1),
  storage_key text NOT NULL UNIQUE CHECK (length(storage_key) BETWEEN 1 AND 300),
  content_type text NOT NULL CHECK (length(content_type) BETWEEN 1 AND 100),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  scan_status text NOT NULL CHECK (scan_status IN ('pending', 'clean')),
  uploaded_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (asset_id, version)
);

ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets FORCE ROW LEVEL SECURITY;
CREATE POLICY assets_tenant ON assets
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE asset_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY asset_versions_tenant ON asset_versions
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Lets the app refuse an upload before it writes bytes to storage. create_asset and
-- add_asset_version still enforce the same rule inside the transaction.
CREATE FUNCTION asset_write_allowed(p_token_hash text, p_org uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  RETURN v_actor IS NOT NULL AND campaign_role_can_write(v_role);
END
$$;

-- Creates an asset and its first version. The app supplies the IDs so the
-- storage key can be built before the row is written.
CREATE FUNCTION create_asset(
  p_token_hash text, p_org uuid, p_asset uuid, p_version uuid, p_folder text, p_title text,
  p_kind text, p_tags text[], p_rights text, p_storage_key text, p_content_type text,
  p_byte_size bigint, p_sha256 text, p_scan_status text)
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

  INSERT INTO assets (id, org_id, folder, title, kind, tags, rights_status, created_by)
  VALUES (p_asset, p_org, COALESCE(p_folder, ''), p_title, p_kind, COALESCE(p_tags, '{}'),
          COALESCE(p_rights, 'unknown'), v_actor);

  INSERT INTO asset_versions (id, asset_id, org_id, version, storage_key, content_type, byte_size,
                              sha256, scan_status, uploaded_by)
  VALUES (p_version, p_asset, p_org, 1, p_storage_key, p_content_type, p_byte_size, p_sha256,
          p_scan_status, v_actor);

  RETURN p_asset;
END
$$;

-- Adds a new version. The expected version guards against two uploads racing.
CREATE FUNCTION add_asset_version(
  p_token_hash text, p_org uuid, p_asset uuid, p_expected_version int, p_version uuid,
  p_storage_key text, p_content_type text, p_byte_size bigint, p_sha256 text, p_scan_status text)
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
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to upload assets' USING ERRCODE = '42501';
  END IF;

  SELECT s.current_version INTO v_current FROM assets s
  WHERE s.id = p_asset AND s.org_id = p_org FOR UPDATE;
  IF v_current IS NULL THEN
    RAISE EXCEPTION 'asset not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_current <> p_expected_version THEN
    RAISE EXCEPTION 'asset version changed' USING ERRCODE = 'P0409';
  END IF;

  v_next := v_current + 1;
  INSERT INTO asset_versions (id, asset_id, org_id, version, storage_key, content_type, byte_size,
                              sha256, scan_status, uploaded_by)
  VALUES (p_version, p_asset, p_org, v_next, p_storage_key, p_content_type, p_byte_size, p_sha256,
          p_scan_status, v_actor);
  UPDATE assets SET current_version = v_next, updated_at = now() WHERE id = p_asset AND org_id = p_org;

  RETURN v_next;
END
$$;

-- Lists assets for agency roles. Storage keys are never returned.
CREATE FUNCTION list_assets(p_token_hash text, p_org uuid)
RETURNS TABLE (id uuid, folder text, title text, kind text, tags text[], rights_status text,
               status text, current_version int, created_at timestamptz, updated_at timestamptz)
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
    SELECT s.id, s.folder, s.title, s.kind, s.tags, s.rights_status, s.status, s.current_version,
           s.created_at, s.updated_at
    FROM assets s
    WHERE s.org_id = p_org
    ORDER BY s.created_at DESC, s.id;
END
$$;

-- Returns the storage details of one version. Only clean versions are released.
-- A pending version raises 55000 so the caller can fail closed.
CREATE FUNCTION get_asset_version_for_download(p_token_hash text, p_org uuid, p_asset uuid, p_version uuid)
RETURNS TABLE (storage_key text, content_type text, byte_size bigint, sha256 text, title text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_scan text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to download assets' USING ERRCODE = '42501';
  END IF;

  SELECT av.scan_status INTO v_scan
  FROM asset_versions av
  WHERE av.id = p_version AND av.asset_id = p_asset AND av.org_id = p_org;
  IF v_scan IS NULL THEN
    RAISE EXCEPTION 'asset version not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_scan <> 'clean' THEN
    RAISE EXCEPTION 'asset version is not ready' USING ERRCODE = '55000';
  END IF;

  RETURN QUERY
    SELECT av.storage_key, av.content_type, av.byte_size, av.sha256, s.title
    FROM asset_versions av
    JOIN assets s ON s.id = av.asset_id
    WHERE av.id = p_version AND av.asset_id = p_asset AND av.org_id = p_org;
END
$$;

REVOKE EXECUTE ON FUNCTION asset_write_allowed(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION asset_write_allowed(text, uuid) TO episode_app;
REVOKE EXECUTE ON FUNCTION create_asset(text, uuid, uuid, uuid, text, text, text, text[], text, text, text, bigint, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION add_asset_version(text, uuid, uuid, int, uuid, text, text, bigint, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_assets(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_asset_version_for_download(text, uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION create_asset(text, uuid, uuid, uuid, text, text, text, text[], text, text, text, bigint, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION add_asset_version(text, uuid, uuid, int, uuid, text, text, bigint, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION list_assets(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION get_asset_version_for_download(text, uuid, uuid, uuid) TO episode_app;
