-- Platform-level records: tenant lifecycle (EP-1102) and router change records (EP-1118). Both are written by platform staff
-- through platform sessions (platform_resolve_session), not by tenant members. Tenant lifecycle transitions follow the same rules as
-- the application: active -> suspended, suspended -> active or closing, closing -> deleted or active. Deletion needs two different
-- approvers. Router changes are append-only, and every change needs a reason and a benchmark reference.

CREATE TABLE tenant_lifecycle (
  org_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'suspended', 'closing', 'deleted')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenant_lifecycle_history (
  id bigserial PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  from_state text NOT NULL,
  to_state text NOT NULL,
  reason text NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  approver_a uuid NULL,
  approver_b uuid NULL,
  at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION tenant_lifecycle_immutable() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'tenant lifecycle history is append-only' USING ERRCODE = '42501';
END
$$;

CREATE TRIGGER tenant_lifecycle_history_no_change
  BEFORE UPDATE OR DELETE ON tenant_lifecycle_history
  FOR EACH ROW EXECUTE FUNCTION tenant_lifecycle_immutable();

CREATE FUNCTION platform_transition_tenant(p_token_hash text, p_org uuid, p_to text, p_reason text, p_approver_a uuid, p_approver_b uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_from text;
  v_allowed boolean;
BEGIN
  SELECT r.actor_role INTO v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS DISTINCT FROM 'platform_owner' AND v_role IS DISTINCT FROM 'platform_administrator' THEN
    RAISE EXCEPTION 'only platform owners and administrators change tenant lifecycle' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'a tenant transition needs a reason' USING ERRCODE = '22023';
  END IF;

  INSERT INTO tenant_lifecycle (org_id) VALUES (p_org) ON CONFLICT (org_id) DO NOTHING;
  SELECT t.state INTO v_from FROM tenant_lifecycle t WHERE t.org_id = p_org FOR UPDATE;

  v_allowed := (v_from, p_to) IN (('active', 'suspended'), ('suspended', 'active'), ('suspended', 'closing'), ('closing', 'deleted'), ('closing', 'active'));
  IF NOT v_allowed THEN
    RAISE EXCEPTION 'cannot move a tenant from % to %', v_from, p_to USING ERRCODE = '55000';
  END IF;
  IF p_to = 'deleted' AND (p_approver_a IS NULL OR p_approver_b IS NULL OR p_approver_a = p_approver_b) THEN
    RAISE EXCEPTION 'deleting a tenant needs two different approvers' USING ERRCODE = '42501';
  END IF;

  UPDATE tenant_lifecycle SET state = p_to, updated_at = now() WHERE org_id = p_org;
  INSERT INTO tenant_lifecycle_history (org_id, from_state, to_state, reason, approver_a, approver_b)
  VALUES (p_org, v_from, p_to, p_reason, p_approver_a, p_approver_b);
END
$$;

CREATE TABLE router_changes (
  id bigserial PRIMARY KEY,
  config_version int NOT NULL CHECK (config_version >= 1),
  changed_by uuid NOT NULL REFERENCES platform_identities(id),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 500),
  benchmark_ref text NOT NULL CHECK (length(trim(benchmark_ref)) BETWEEN 1 AND 300),
  from_weights jsonb NOT NULL CHECK (jsonb_typeof(from_weights) = 'object'),
  to_weights jsonb NOT NULL CHECK (jsonb_typeof(to_weights) = 'object'),
  at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER router_changes_no_change
  BEFORE UPDATE OR DELETE ON router_changes
  FOR EACH ROW EXECUTE FUNCTION tenant_lifecycle_immutable();

CREATE FUNCTION record_router_change(p_token_hash text, p_reason text, p_benchmark text, p_from jsonb, p_to jsonb)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_version int;
  v_id bigint;
BEGIN
  SELECT r.actor_id, r.actor_role INTO v_actor, v_role FROM platform_resolve_session(p_token_hash) AS r;
  IF v_role IS DISTINCT FROM 'platform_owner' AND v_role IS DISTINCT FROM 'platform_administrator' THEN
    RAISE EXCEPTION 'only platform owners and administrators change routing' USING ERRCODE = '42501';
  END IF;
  SELECT coalesce(max(c.config_version), 0) + 1 INTO v_version FROM router_changes c;
  INSERT INTO router_changes (config_version, changed_by, reason, benchmark_ref, from_weights, to_weights)
  VALUES (v_version, v_actor, p_reason, p_benchmark, p_from, p_to)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

REVOKE EXECUTE ON FUNCTION tenant_lifecycle_immutable() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION platform_transition_tenant(text, uuid, text, text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_router_change(text, text, text, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform_transition_tenant(text, uuid, text, text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION record_router_change(text, text, text, jsonb, jsonb) TO episode_app;
