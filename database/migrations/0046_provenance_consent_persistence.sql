-- Provenance records and consent records in the database (EP-0607, EP-0612). Provenance is write-once: a recorded asset cannot be
-- changed or removed. Consent is recorded and revoked through functions; a likeness or voice generation is checked against an active
-- consent for the same subject, kind and scope. Tenant data: RLS applies, and every function checks membership and role first.

CREATE TABLE provenance_records (
  asset_id text NOT NULL CHECK (length(asset_id) BETWEEN 1 AND 120),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  task_id text NOT NULL CHECK (length(task_id) BETWEEN 1 AND 120),
  run_id text NOT NULL CHECK (length(run_id) BETWEEN 1 AND 120),
  provider text NOT NULL,
  model text NOT NULL,
  prompt_ref text NOT NULL CHECK (prompt_ref ~ '^prompt:[A-Za-z0-9_-]+$'),
  parameters jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(parameters) = 'object'),
  cost_micros bigint NOT NULL CHECK (cost_micros >= 0),
  licence text NOT NULL,
  licence_expires_on date NULL,
  consent_ids text[] NOT NULL DEFAULT '{}',
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, asset_id)
);

CREATE INDEX provenance_records_task_idx ON provenance_records (org_id, task_id);

ALTER TABLE provenance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE provenance_records FORCE ROW LEVEL SECURITY;
CREATE POLICY provenance_records_tenant ON provenance_records
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION provenance_records_immutable() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'provenance is write-once' USING ERRCODE = '42501';
END
$$;

CREATE TRIGGER provenance_records_no_update
  BEFORE UPDATE OR DELETE ON provenance_records
  FOR EACH ROW EXECUTE FUNCTION provenance_records_immutable();

CREATE FUNCTION record_provenance(
  p_token_hash text,
  p_org uuid,
  p_asset text,
  p_task text,
  p_run text,
  p_provider text,
  p_model text,
  p_prompt_ref text,
  p_parameters jsonb,
  p_cost_micros bigint,
  p_licence text,
  p_licence_expires_on date,
  p_consent_ids text[]
) RETURNS void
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
    RAISE EXCEPTION 'not authorized to record provenance' USING ERRCODE = '42501';
  END IF;
  INSERT INTO provenance_records (asset_id, org_id, task_id, run_id, provider, model, prompt_ref, parameters, cost_micros, licence, licence_expires_on, consent_ids)
  VALUES (p_asset, p_org, p_task, p_run, p_provider, p_model, p_prompt_ref, coalesce(p_parameters, '{}'::jsonb), p_cost_micros, p_licence, p_licence_expires_on, coalesce(p_consent_ids, '{}'));
END
$$;

-- Returns the task and run that created an asset, for any member of the organization.
CREATE FUNCTION trace_asset(p_token_hash text, p_org uuid, p_asset text) RETURNS TABLE (task_id text, run_id text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT a.user_id INTO v_actor FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not a member of this organization' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT p.task_id, p.run_id FROM provenance_records p WHERE p.org_id = p_org AND p.asset_id = p_asset;
END
$$;

CREATE TABLE consent_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_id text NOT NULL CHECK (length(subject_id) BETWEEN 1 AND 120),
  kind text NOT NULL CHECK (kind IN ('likeness', 'voice')),
  scope text NOT NULL CHECK (length(scope) BETWEEN 1 AND 200),
  granted_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz NULL,
  CHECK (expires_at > granted_at)
);

ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records FORCE ROW LEVEL SECURITY;
CREATE POLICY consent_records_tenant ON consent_records
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION grant_consent(p_token_hash text, p_org uuid, p_subject text, p_kind text, p_scope text, p_expires_at timestamptz)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_id uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to record consent' USING ERRCODE = '42501';
  END IF;
  INSERT INTO consent_records (org_id, subject_id, kind, scope, expires_at)
  VALUES (p_org, p_subject, p_kind, p_scope, p_expires_at)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

CREATE FUNCTION revoke_consent(p_token_hash text, p_org uuid, p_consent uuid) RETURNS void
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
    RAISE EXCEPTION 'not authorized to revoke consent' USING ERRCODE = '42501';
  END IF;
  UPDATE consent_records SET revoked_at = coalesce(revoked_at, now()) WHERE id = p_consent AND org_id = p_org;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'consent not found' USING ERRCODE = 'P0002';
  END IF;
END
$$;

-- True only when an active, unrevoked, unexpired consent matches the subject, kind and scope exactly.
CREATE FUNCTION consent_active(p_token_hash text, p_org uuid, p_subject text, p_kind text, p_scope text) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT a.user_id INTO v_actor FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not a member of this organization' USING ERRCODE = '42501';
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM consent_records c
    WHERE c.org_id = p_org AND c.subject_id = p_subject AND c.kind = p_kind AND c.scope = p_scope
      AND c.revoked_at IS NULL AND c.granted_at <= now() AND now() < c.expires_at
  );
END
$$;

REVOKE EXECUTE ON FUNCTION provenance_records_immutable() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_provenance(text, uuid, text, text, text, text, text, text, jsonb, bigint, text, date, text[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION trace_asset(text, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION grant_consent(text, uuid, text, text, text, timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION revoke_consent(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION consent_active(text, uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION record_provenance(text, uuid, text, text, text, text, text, text, jsonb, bigint, text, date, text[]) TO episode_app;
GRANT EXECUTE ON FUNCTION trace_asset(text, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION grant_consent(text, uuid, text, text, text, timestamptz) TO episode_app;
GRANT EXECUTE ON FUNCTION revoke_consent(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION consent_active(text, uuid, text, text, text) TO episode_app;
GRANT SELECT, INSERT, UPDATE ON consent_records TO episode_app;
GRANT SELECT, INSERT ON provenance_records TO episode_app;
