-- 0007_brand_brain.sql
-- Brand Brain storage (EP-0304). Each save appends an immutable version; earlier
-- versions are never updated. The body is a JSON document validated by the API
-- (apps/api/src/brand/brand-brain.ts) before it reaches this table. Access is
-- through definer functions that resolve the token-bound session, as in 0002.
-- Client viewers never read brand profiles: the profile is agency-internal.

CREATE TABLE brand_profile_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version >= 1),
  body jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object'),
  edited_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  edited_at timestamptz NOT NULL DEFAULT now(),
  change_note text CHECK (change_note IS NULL OR length(change_note) <= 500),
  UNIQUE (org_id, version)
);

ALTER TABLE brand_profile_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY brand_profile_versions_tenant ON brand_profile_versions
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Returns the user behind a live token when that user is a member of p_org who may
-- edit the brand profile. NULL otherwise.
CREATE FUNCTION brand_profile_editor(p_token_hash text, p_org uuid)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.user_id
  FROM sessions s
  JOIN memberships m ON m.user_id = s.user_id AND m.org_id = p_org
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
    AND m.role IN ('organization_owner', 'organization_admin', 'creative_manager', 'marketing_manager')
  LIMIT 1;
$$;

-- Returns the user behind a live token when that user may read the brand profile.
CREATE FUNCTION brand_profile_reader(p_token_hash text, p_org uuid)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.user_id
  FROM sessions s
  JOIN memberships m ON m.user_id = s.user_id AND m.org_id = p_org
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
    AND m.role <> 'client_viewer'
  LIMIT 1;
$$;

-- Appends the next version of p_org's brand profile and returns its number. A
-- concurrent save that picks the same number fails on the unique key rather than
-- overwriting, so the caller can reload and retry.
CREATE FUNCTION brand_profile_save(p_token_hash text, p_org uuid, p_body jsonb, p_note text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_version integer;
  v_previous_body jsonb;
  v_previous text;
  v_body jsonb;
BEGIN
  v_actor := brand_profile_editor(p_token_hash, p_org);
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to edit the brand profile' USING ERRCODE = '42501';
  END IF;
  SELECT body INTO v_previous_body
  FROM brand_profile_versions
  WHERE org_id = p_org
  ORDER BY version DESC
  LIMIT 1;
  -- A verified fact whose value and provenance are unchanged keeps the verifier recorded
  -- when it was first verified. A new or changed verified fact is attributed to the
  -- authenticated editor and the database clock. Client-supplied verifier fields are never stored.
  SELECT COALESCE(jsonb_object_agg(
    f.key,
    CASE WHEN f.value->>'status' = 'verified'
      THEN CASE
        WHEN prev.value->>'status' = 'verified'
             AND prev.value->'value' = f.value->'value'
             AND prev.value->'provenance' = f.value->'provenance'
             AND prev.value ? 'verifiedBy' AND prev.value ? 'verifiedAt'
          THEN jsonb_set(
                 jsonb_set(f.value, '{verifiedBy}', prev.value->'verifiedBy'),
                 '{verifiedAt}', prev.value->'verifiedAt')
        ELSE jsonb_set(
               jsonb_set(f.value, '{verifiedBy}', to_jsonb(v_actor::text)),
               '{verifiedAt}', to_jsonb(to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
      END
      ELSE f.value
    END
  ), '{}'::jsonb)
  INTO v_body
  FROM jsonb_each(p_body) AS f
  LEFT JOIN jsonb_each(COALESCE(v_previous_body, '{}'::jsonb)) AS prev ON prev.key = f.key;
  -- RLS is enabled but not forced, so the table owner bypasses it; the explicit org_id filters below are the isolation control.
  v_previous := current_setting('app.org_id', true);
  PERFORM set_config('app.org_id', p_org::text, true);
  SELECT COALESCE(MAX(version), 0) + 1 INTO v_version FROM brand_profile_versions WHERE org_id = p_org;
  INSERT INTO brand_profile_versions (org_id, version, body, edited_by, change_note)
  VALUES (p_org, v_version, v_body, v_actor, p_note);
  PERFORM set_config('app.org_id', COALESCE(v_previous, ''), true);
  PERFORM client_grant_audit(p_org, v_actor, 'brand_profile.saved', v_version::text);
  RETURN v_version;
END
$$;

-- Returns the latest brand profile version for p_org, or no rows when none exists.
CREATE FUNCTION brand_profile_latest(p_token_hash text, p_org uuid)
RETURNS TABLE (version integer, body jsonb, edited_by uuid, edited_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_reader uuid;
BEGIN
  v_reader := brand_profile_reader(p_token_hash, p_org);
  IF v_reader IS NULL THEN
    RAISE EXCEPTION 'not authorized to read the brand profile' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT b.version, b.body, b.edited_by, b.edited_at
    FROM brand_profile_versions b
    WHERE b.org_id = p_org
    ORDER BY b.version DESC
    LIMIT 1;
END
$$;

-- Token helpers and the save and read functions are reachable only through the grants below.
REVOKE EXECUTE ON FUNCTION brand_profile_editor(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION brand_profile_reader(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION brand_profile_save(text, uuid, jsonb, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION brand_profile_latest(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION brand_profile_save(text, uuid, jsonb, text) TO episode_app;
GRANT EXECUTE ON FUNCTION brand_profile_latest(text, uuid) TO episode_app;
