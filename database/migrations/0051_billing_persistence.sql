-- Billing persistence (EP-0903, EP-0910, EP-0415, EP-0911, EP-0906). Subscription events are append-only and idempotent per event id;
-- entitlements are recomputed from them. Budget guards are configured by owners and admins only. Failure settlements use only the
-- rules that are decided: the table below is seeded from ADR 0010, and a failure class with no rule is refused rather than defaulted.
-- Tenant data: RLS applies, and every function checks membership and role first.

CREATE TABLE subscription_events (
  id bigserial PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
  kind text NOT NULL CHECK (kind IN ('subscribed', 'trial_started', 'plan_changed', 'add_on_added', 'add_on_removed', 'cancelled')),
  plan text NULL CHECK (plan IS NULL OR length(plan) BETWEEN 1 AND 60),
  add_on text NULL CHECK (add_on IS NULL OR length(add_on) BETWEEN 1 AND 60),
  at timestamptz NOT NULL,
  UNIQUE (org_id, event_id),
  CHECK (kind NOT IN ('subscribed', 'trial_started', 'plan_changed') OR plan IS NOT NULL),
  CHECK (kind NOT IN ('add_on_added', 'add_on_removed') OR add_on IS NOT NULL)
);

ALTER TABLE subscription_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_events FORCE ROW LEVEL SECURITY;
CREATE POLICY subscription_events_tenant ON subscription_events
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE TRIGGER subscription_events_no_change
  BEFORE UPDATE OR DELETE ON subscription_events
  FOR EACH ROW EXECUTE FUNCTION tenant_lifecycle_immutable();

-- Returns true when the event was applied, false when the same event id was already applied.
CREATE FUNCTION record_subscription_event(p_token_hash text, p_org uuid, p_event_id text, p_kind text, p_plan text, p_add_on text, p_at timestamptz)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_rows int;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR v_role NOT IN ('organization_owner', 'organization_admin', 'finance_manager') THEN
    RAISE EXCEPTION 'not authorized to record subscription events' USING ERRCODE = '42501';
  END IF;
  INSERT INTO subscription_events (org_id, event_id, kind, plan, add_on, at)
  VALUES (p_org, p_event_id, p_kind, p_plan, p_add_on, p_at)
  ON CONFLICT (org_id, event_id) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows = 1;
END
$$;

CREATE TABLE budget_guards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN ('job', 'episode', 'series', 'customer', 'task', 'workflow', 'campaign', 'day', 'tenant', 'provider', 'platform')),
  guard_key text NOT NULL CHECK (length(guard_key) BETWEEN 1 AND 200),
  limit_credits bigint NOT NULL CHECK (limit_credits > 0),
  mode text NOT NULL CHECK (mode IN ('warn', 'require_approval', 'block')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, scope, guard_key)
);

ALTER TABLE budget_guards ENABLE ROW LEVEL SECURITY;
ALTER TABLE budget_guards FORCE ROW LEVEL SECURITY;
CREATE POLICY budget_guards_tenant ON budget_guards
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION set_budget_guard(p_token_hash text, p_org uuid, p_scope text, p_key text, p_limit bigint, p_mode text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR v_role NOT IN ('organization_owner', 'organization_admin') THEN
    RAISE EXCEPTION 'only owners and administrators set budget guards' USING ERRCODE = '42501';
  END IF;
  INSERT INTO budget_guards (org_id, scope, guard_key, limit_credits, mode)
  VALUES (p_org, p_scope, p_key, p_limit, p_mode)
  ON CONFLICT (org_id, scope, guard_key) DO UPDATE SET limit_credits = EXCLUDED.limit_credits, mode = EXCLUDED.mode, updated_at = now();
END
$$;

-- The most severe verdict among guards for this scope and key that the projected spend would breach.
CREATE FUNCTION budget_verdict(p_token_hash text, p_org uuid, p_scope text, p_key text, p_projected bigint) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_verdict text := 'allow';
  g record;
BEGIN
  SELECT a.user_id INTO v_actor FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not a member of this organization' USING ERRCODE = '42501';
  END IF;
  FOR g IN SELECT b.mode, b.limit_credits FROM budget_guards b WHERE b.org_id = p_org AND b.scope = p_scope AND b.guard_key = p_key LOOP
    IF p_projected > g.limit_credits THEN
      IF g.mode = 'block' THEN RETURN 'block'; END IF;
      IF g.mode = 'require_approval' THEN v_verdict := 'require_approval';
      ELSIF v_verdict = 'allow' THEN v_verdict := 'warn';
      END IF;
    END IF;
  END LOOP;
  RETURN v_verdict;
END
$$;

-- Decided failure rules (ADR 0010, accepted under delegation). Classes not listed here have no rule and cannot be settled.
CREATE TABLE failure_rules (
  failure_class text PRIMARY KEY CHECK (failure_class IN ('provider', 'platform', 'quality_rejection', 'customer_requested', 'invalid_input')),
  credits text NOT NULL CHECK (credits IN ('release_all', 'charge_actual', 'charge_estimate')),
  cost_bearer text NOT NULL CHECK (cost_bearer IN ('platform', 'customer', 'provider_credit')),
  source text NOT NULL
);

INSERT INTO failure_rules (failure_class, credits, cost_bearer, source) VALUES
  ('provider', 'release_all', 'platform', 'ADR 0010: provider failure before output is released; platform absorbs provider cost'),
  ('quality_rejection', 'release_all', 'platform', 'ADR 0010: output failing the automated quality gate is released'),
  ('customer_requested', 'charge_actual', 'customer', 'ADR 0010: customer cancels before delivery, finalized to actual cost');

CREATE TABLE failure_settlements (
  id bigserial PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  job_id text NOT NULL CHECK (length(job_id) BETWEEN 1 AND 200),
  failure_class text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  content_type text NOT NULL,
  reserved_credits bigint NOT NULL CHECK (reserved_credits >= 0),
  actual_credits bigint NOT NULL CHECK (actual_credits >= 0),
  charged_credits bigint NOT NULL CHECK (charged_credits >= 0),
  released_credits bigint NOT NULL CHECK (released_credits >= 0),
  unrecovered_credits bigint NOT NULL CHECK (unrecovered_credits >= 0),
  at timestamptz NOT NULL DEFAULT now(),
  CHECK (charged_credits + released_credits = reserved_credits)
);

ALTER TABLE failure_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE failure_settlements FORCE ROW LEVEL SECURITY;
CREATE POLICY failure_settlements_tenant ON failure_settlements
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE TRIGGER failure_settlements_no_change
  BEFORE UPDATE OR DELETE ON failure_settlements
  FOR EACH ROW EXECUTE FUNCTION tenant_lifecycle_immutable();

CREATE FUNCTION record_failure_settlement(p_token_hash text, p_org uuid, p_job text, p_class text, p_provider text, p_model text,
  p_content_type text, p_reserved bigint, p_actual bigint) RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_rule failure_rules%ROWTYPE;
  v_charged bigint;
  v_id bigint;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to settle a failure' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_rule FROM failure_rules WHERE failure_class = p_class;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no approved rule for failure class %', p_class USING ERRCODE = '22023';
  END IF;
  IF p_reserved < 0 OR p_actual < 0 THEN
    RAISE EXCEPTION 'credits must be zero or more' USING ERRCODE = '22023';
  END IF;
  v_charged := CASE v_rule.credits
    WHEN 'release_all' THEN 0
    WHEN 'charge_actual' THEN least(p_actual, p_reserved)
    ELSE p_reserved END;
  INSERT INTO failure_settlements (org_id, job_id, failure_class, provider, model, content_type, reserved_credits, actual_credits,
    charged_credits, released_credits, unrecovered_credits)
  VALUES (p_org, p_job, p_class, p_provider, p_model, p_content_type, p_reserved, p_actual, v_charged, p_reserved - v_charged,
    greatest(0, p_actual - v_charged))
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

-- Counts finalized cost records that match, and those that do not match, a provider usage export for one period.
CREATE TABLE cost_records (
  id bigserial PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  job_id text NOT NULL,
  provider text NOT NULL,
  period text NOT NULL CHECK (period ~ '^[0-9]{4}-[0-9]{2}$'),
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  kind text NOT NULL CHECK (kind IN ('estimate', 'finalized')),
  UNIQUE (org_id, job_id, kind)
);

ALTER TABLE cost_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_records FORCE ROW LEVEL SECURITY;
CREATE POLICY cost_records_tenant ON cost_records
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE TABLE provider_usage_lines (
  id bigserial PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  job_id text NOT NULL,
  provider text NOT NULL,
  period text NOT NULL CHECK (period ~ '^[0-9]{4}-[0-9]{2}$'),
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  UNIQUE (org_id, job_id, provider, period)
);

ALTER TABLE provider_usage_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE provider_usage_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY provider_usage_lines_tenant ON provider_usage_lines
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION reconcile_period(p_token_hash text, p_org uuid, p_period text) RETURNS TABLE (matched bigint, unmatched bigint, publishable boolean)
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
  RETURN QUERY
  WITH finalized AS (SELECT c.job_id, c.provider, c.amount_cents FROM cost_records c
                     WHERE c.org_id = p_org AND c.period = p_period AND c.kind = 'finalized'),
       joined AS (
         SELECT f.job_id, f.amount_cents AS ours, u.amount_cents AS theirs
         FROM finalized f
         LEFT JOIN provider_usage_lines u ON u.org_id = p_org AND u.job_id = f.job_id AND u.provider = f.provider AND u.period = p_period)
  SELECT count(*) FILTER (WHERE theirs = ours)::bigint,
         count(*) FILTER (WHERE theirs IS NULL OR theirs <> ours)::bigint,
         (count(*) FILTER (WHERE theirs IS NULL OR theirs <> ours)) = 0
  FROM joined;
END
$$;

REVOKE EXECUTE ON FUNCTION record_subscription_event(text, uuid, text, text, text, text, timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION set_budget_guard(text, uuid, text, text, bigint, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION budget_verdict(text, uuid, text, text, bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_failure_settlement(text, uuid, text, text, text, text, text, bigint, bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION reconcile_period(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION record_subscription_event(text, uuid, text, text, text, text, timestamptz) TO episode_app;
GRANT EXECUTE ON FUNCTION set_budget_guard(text, uuid, text, text, bigint, text) TO episode_app;
GRANT EXECUTE ON FUNCTION budget_verdict(text, uuid, text, text, bigint) TO episode_app;
GRANT EXECUTE ON FUNCTION record_failure_settlement(text, uuid, text, text, text, text, text, bigint, bigint) TO episode_app;
GRANT EXECUTE ON FUNCTION reconcile_period(text, uuid, text) TO episode_app;
GRANT SELECT ON failure_rules TO episode_app;
