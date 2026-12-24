-- Platform operations records in the database: immutable artifact promotion (EP-1202) and incident process (EP-1213). Both are written
-- by platform staff through platform sessions. A promotion records a sha256 digest only, and each environment receives only the digest
-- the previous environment holds. An incident moves through fixed stages, is closed only after a review, and its timeline is append-only.

CREATE TABLE artifact_promotions (
  id bigserial PRIMARY KEY,
  environment text NOT NULL CHECK (environment IN ('development', 'staging', 'production')),
  digest text NOT NULL CHECK (digest ~ '^sha256:[a-f0-9]{64}$'),
  promoted_by uuid NOT NULL REFERENCES platform_identities(id),
  at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER artifact_promotions_no_change
  BEFORE UPDATE OR DELETE ON artifact_promotions
  FOR EACH ROW EXECUTE FUNCTION tenant_lifecycle_immutable();

CREATE FUNCTION promote_artifact(p_token_hash text, p_environment text, p_digest text) RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_previous text;
  v_id bigint;
BEGIN
  SELECT r.actor_id, r.actor_role INTO v_actor, v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS DISTINCT FROM 'platform_owner' AND v_role IS DISTINCT FROM 'platform_administrator' THEN
    RAISE EXCEPTION 'only platform owners and administrators promote artifacts' USING ERRCODE = '42501';
  END IF;
  IF p_environment = 'staging' THEN v_previous := 'development';
  ELSIF p_environment = 'production' THEN v_previous := 'staging';
  END IF;
  IF v_previous IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM artifact_promotions a
      WHERE a.environment = v_previous AND a.digest = p_digest
    ) THEN
      RAISE EXCEPTION '% can only receive the digest already verified in %', p_environment, v_previous USING ERRCODE = '55000';
    END IF;
  END IF;
  INSERT INTO artifact_promotions (environment, digest, promoted_by) VALUES (p_environment, p_digest, v_actor)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

CREATE TABLE incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drill boolean NOT NULL,
  stage text NOT NULL CHECK (stage IN ('detected', 'triaged', 'mitigating', 'resolved', 'reviewed', 'closed')),
  review_recorded boolean NOT NULL DEFAULT false,
  opened_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE incident_timeline (
  id bigserial PRIMARY KEY,
  incident_id uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  stage text NOT NULL,
  note text NOT NULL CHECK (length(note) BETWEEN 1 AND 1000),
  at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER incident_timeline_no_change
  BEFORE UPDATE OR DELETE ON incident_timeline
  FOR EACH ROW EXECUTE FUNCTION tenant_lifecycle_immutable();

CREATE FUNCTION open_incident(p_token_hash text, p_drill boolean) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_id uuid;
BEGIN
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS NULL OR v_role NOT IN ('platform_owner', 'platform_administrator', 'platform_support') THEN
    RAISE EXCEPTION 'not authorized to open an incident' USING ERRCODE = '42501';
  END IF;
  INSERT INTO incidents (drill, stage) VALUES (p_drill, 'detected') RETURNING id INTO v_id;
  INSERT INTO incident_timeline (incident_id, stage, note)
  VALUES (v_id, 'detected', CASE WHEN p_drill THEN 'drill started' ELSE 'incident detected' END);
  RETURN v_id;
END
$$;

CREATE FUNCTION advance_incident(p_token_hash text, p_incident uuid, p_to text, p_note text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_stage text;
  v_review boolean;
  v_next text;
BEGIN
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS NULL OR v_role NOT IN ('platform_owner', 'platform_administrator', 'platform_support') THEN
    RAISE EXCEPTION 'not authorized to change an incident' USING ERRCODE = '42501';
  END IF;
  SELECT i.stage, i.review_recorded INTO v_stage, v_review FROM incidents i WHERE i.id = p_incident FOR UPDATE;
  IF v_stage IS NULL THEN
    RAISE EXCEPTION 'incident not found' USING ERRCODE = 'P0002';
  END IF;
  v_next := CASE v_stage
    WHEN 'detected' THEN 'triaged'
    WHEN 'triaged' THEN 'mitigating'
    WHEN 'mitigating' THEN 'resolved'
    WHEN 'resolved' THEN 'reviewed'
    WHEN 'reviewed' THEN 'closed'
    ELSE NULL END;
  IF v_next IS DISTINCT FROM p_to THEN
    RAISE EXCEPTION 'cannot move an incident from % to %', v_stage, p_to USING ERRCODE = '55000';
  END IF;
  IF p_to = 'closed' AND NOT v_review THEN
    RAISE EXCEPTION 'an incident cannot close before its review is recorded' USING ERRCODE = '55000';
  END IF;
  UPDATE incidents SET stage = p_to WHERE id = p_incident;
  INSERT INTO incident_timeline (incident_id, stage, note) VALUES (p_incident, p_to, p_note);
END
$$;

CREATE FUNCTION record_incident_review(p_token_hash text, p_incident uuid, p_summary text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS NULL OR v_role NOT IN ('platform_owner', 'platform_administrator') THEN
    RAISE EXCEPTION 'only owners and administrators record incident reviews' USING ERRCODE = '42501';
  END IF;
  IF p_summary IS NULL OR length(trim(p_summary)) = 0 THEN
    RAISE EXCEPTION 'a review needs a summary' USING ERRCODE = '22023';
  END IF;
  UPDATE incidents SET review_recorded = true WHERE id = p_incident;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'incident not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO incident_timeline (incident_id, stage, note)
  SELECT p_incident, i.stage, 'review: ' || p_summary FROM incidents i WHERE i.id = p_incident;
END
$$;

REVOKE EXECUTE ON FUNCTION promote_artifact(text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION open_incident(text, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION advance_incident(text, uuid, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_incident_review(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION promote_artifact(text, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION open_incident(text, boolean) TO episode_app;
GRANT EXECUTE ON FUNCTION advance_incident(text, uuid, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION record_incident_review(text, uuid, text) TO episode_app;
