-- Routing and fallback decision records (EP-0413, EP-0414; boundary review gap G2). Every provider
-- call can be traced to the policy version that chose it, the candidates that were rejected and why,
-- and any fallback that followed. Records are tenant data: RLS applies and writes go through a
-- function that checks the caller's role, following create_scene in migration 0023.

CREATE TABLE provider_routing_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  job_key text NOT NULL CHECK (length(job_key) BETWEEN 1 AND 200),
  task_type text NOT NULL CHECK (length(task_type) BETWEEN 1 AND 100),
  policy_version text NOT NULL CHECK (length(policy_version) BETWEEN 1 AND 100),
  outcome text NOT NULL CHECK (outcome IN ('selected', 'no_eligible_provider', 'succeeded', 'failed')),
  selected_model text CHECK (selected_model IS NULL OR length(selected_model) BETWEEN 1 AND 200),
  final_model text CHECK (final_model IS NULL OR length(final_model) BETWEEN 1 AND 200),
  fallback_count int NOT NULL DEFAULT 0 CHECK (fallback_count >= 0),
  stop text CHECK (stop IS NULL OR length(stop) BETWEEN 1 AND 100),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX provider_routing_decisions_org_idx ON provider_routing_decisions (org_id, created_at);
CREATE INDEX provider_routing_decisions_job_idx ON provider_routing_decisions (org_id, job_key);

ALTER TABLE provider_routing_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE provider_routing_decisions FORCE ROW LEVEL SECURITY;
CREATE POLICY provider_routing_decisions_tenant ON provider_routing_decisions
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION record_routing_decision(
  p_token_hash text,
  p_org uuid,
  p_job_key text,
  p_task_type text,
  p_policy_version text,
  p_outcome text,
  p_selected_model text,
  p_final_model text,
  p_fallback_count int,
  p_stop text,
  p_detail jsonb
)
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
    RAISE EXCEPTION 'not authorized to record routing decisions' USING ERRCODE = '42501';
  END IF;

  INSERT INTO provider_routing_decisions (
    org_id, job_key, task_type, policy_version, outcome, selected_model, final_model,
    fallback_count, stop, detail, created_by
  )
  VALUES (
    p_org, p_job_key, p_task_type, p_policy_version, p_outcome, p_selected_model, p_final_model,
    p_fallback_count, p_stop, p_detail, v_actor
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END
$$;

REVOKE EXECUTE ON FUNCTION record_routing_decision(text, uuid, text, text, text, text, text, text, int, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION record_routing_decision(text, uuid, text, text, text, text, text, text, int, text, jsonb) TO episode_app;
