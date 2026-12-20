-- EP-0316 Trial, plan lifecycle and import (ADR 0042).
-- Every organization has one subscription row. New organizations start a trial with a cost cap.
-- The generation runtime records trial spend through record_trial_spend, which is never exposed
-- to tenant users. Plan changes are owner-only and need billing enabled in the API (payment
-- capture is blocked on EP-0009 provider credentials).
-- Imports record provenance and ownership for client material. An import without a permitted
-- ownership basis and a rights holder is refused.

CREATE TABLE organization_subscriptions (
  org_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  plan_key text NOT NULL DEFAULT 'trial' CHECK (plan_key IN ('trial', 'solo', 'team', 'agency')),
  status text NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'active', 'suspended', 'canceled')),
  trial_ends_at timestamptz NOT NULL,
  trial_cap_micros bigint NOT NULL DEFAULT 5000000 CHECK (trial_cap_micros >= 0),
  trial_used_micros bigint NOT NULL DEFAULT 0 CHECK (trial_used_micros >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  CHECK (trial_used_micros <= trial_cap_micros)
);

ALTER TABLE organization_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_subscriptions FORCE ROW LEVEL SECURITY;
CREATE POLICY organization_subscriptions_tenant ON organization_subscriptions
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Every new organization starts a 14-day trial. The trigger sets the tenant itself because
-- the organization insert runs before create_organization sets app.org_id.
CREATE FUNCTION organizations_start_trial() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM set_config('app.org_id', NEW.id::text, true);
  INSERT INTO organization_subscriptions (org_id, trial_ends_at)
  VALUES (NEW.id, NEW.created_at + interval '14 days');
  RETURN NEW;
END
$$;

CREATE TRIGGER organizations_start_trial AFTER INSERT ON organizations
  FOR EACH ROW EXECUTE FUNCTION organizations_start_trial();

-- Backfill existing organizations. Each one is set as the tenant while its row is written.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT o.id, o.created_at FROM organizations o LOOP
    PERFORM set_config('app.org_id', r.id::text, true);
    INSERT INTO organization_subscriptions (org_id, trial_ends_at)
    VALUES (r.id, r.created_at + interval '14 days')
    ON CONFLICT (org_id) DO NOTHING;
  END LOOP;
END
$$;

-- Atomically adds spend to a trial. Raises 53400 when the cap would be exceeded and 55000 when
-- the trial has ended. Paid plans are not capped by a trial, so the function returns NULL.
-- Returns the remaining trial budget in micros.
CREATE FUNCTION record_trial_spend(p_org uuid, p_amount_micros bigint) RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
  v_ends timestamptz;
  v_cap bigint;
  v_used bigint;
BEGIN
  IF p_amount_micros IS NULL OR p_amount_micros <= 0 THEN
    RAISE EXCEPTION 'spend must be a positive amount' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.org_id', p_org::text, true);
  SELECT s.status, s.trial_ends_at, s.trial_cap_micros, s.trial_used_micros
    INTO v_status, v_ends, v_cap, v_used
    FROM organization_subscriptions s
    WHERE s.org_id = p_org
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'subscription not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_status <> 'trialing' THEN
    RETURN NULL;
  END IF;
  IF now() > v_ends THEN
    RAISE EXCEPTION 'trial has ended' USING ERRCODE = '55000';
  END IF;
  IF v_used + p_amount_micros > v_cap THEN
    RAISE EXCEPTION 'trial cost cap reached' USING ERRCODE = '53400';
  END IF;

  UPDATE organization_subscriptions
    SET trial_used_micros = trial_used_micros + p_amount_micros, updated_at = now()
    WHERE org_id = p_org;
  RETURN v_cap - v_used - p_amount_micros;
END
$$;

-- Returns the subscription for agency members who handle billing. Other roles get 42501.
CREATE FUNCTION get_subscription(p_token_hash text, p_org uuid)
RETURNS TABLE (plan_key text, status text, trial_ends_at timestamptz,
               trial_cap_micros bigint, trial_used_micros bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR v_role NOT IN ('organization_owner', 'organization_admin', 'finance_manager') THEN
    RAISE EXCEPTION 'subscription not available' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT s.plan_key, s.status, s.trial_ends_at, s.trial_cap_micros, s.trial_used_micros
    FROM organization_subscriptions s
    WHERE s.org_id = p_org;
END
$$;

-- Owner-only plan change. Ends the trial and activates the chosen paid plan.
-- A suspended or canceled subscription cannot change plan.
CREATE FUNCTION change_plan(p_token_hash text, p_org uuid, p_plan_key text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_status text;
  v_previous text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR v_role <> 'organization_owner' THEN
    RAISE EXCEPTION 'only the owner can change the plan' USING ERRCODE = '42501';
  END IF;

  IF p_plan_key NOT IN ('solo', 'team', 'agency') THEN
    RAISE EXCEPTION 'unknown plan' USING ERRCODE = '22023';
  END IF;

  SELECT s.status, s.plan_key INTO v_status, v_previous
    FROM organization_subscriptions s WHERE s.org_id = p_org FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'subscription not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_status IN ('suspended', 'canceled') THEN
    RAISE EXCEPTION 'subscription is not active' USING ERRCODE = '55000';
  END IF;

  UPDATE organization_subscriptions
    SET plan_key = p_plan_key, status = 'active', updated_at = now(), updated_by = v_actor
    WHERE org_id = p_org;
  INSERT INTO audit_log (org_id, actor_user_id, action, target)
  VALUES (p_org, v_actor, 'subscription.plan_changed', v_previous || ' -> ' || p_plan_key);
END
$$;

CREATE TABLE client_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  account_id uuid REFERENCES client_accounts(id) ON DELETE SET NULL,
  source_kind text NOT NULL CHECK (source_kind IN ('client_brief', 'asset_archive', 'brand_document', 'other')),
  source_label text NOT NULL CHECK (char_length(source_label) BETWEEN 1 AND 200),
  ownership_basis text NOT NULL CHECK (ownership_basis IN ('owned', 'licensed', 'client_provided')),
  rights_holder text NOT NULL CHECK (char_length(rights_holder) BETWEEN 1 AND 200),
  rights_expires_on date,
  provenance jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(provenance) = 'object'),
  imported_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX client_imports_org_created_idx ON client_imports (org_id, created_at DESC);

ALTER TABLE client_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_imports FORCE ROW LEVEL SECURITY;
CREATE POLICY client_imports_tenant ON client_imports
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Records an import with its ownership basis and rights holder. Writers only (client viewers
-- and non-members get 42501). Expired rights are refused.
CREATE FUNCTION record_import(p_token_hash text, p_org uuid, p_account uuid, p_source_kind text,
                              p_source_label text, p_ownership_basis text, p_rights_holder text,
                              p_rights_expires_on date, p_provenance jsonb)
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
    RAISE EXCEPTION 'not allowed to import' USING ERRCODE = '42501';
  END IF;

  IF p_account IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM client_accounts ca WHERE ca.id = p_account AND ca.org_id = p_org
  ) THEN
    RAISE EXCEPTION 'client account not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_ownership_basis NOT IN ('owned', 'licensed', 'client_provided') THEN
    RAISE EXCEPTION 'an ownership basis is required' USING ERRCODE = '22023';
  END IF;
  IF p_rights_expires_on IS NOT NULL AND p_rights_expires_on < current_date THEN
    RAISE EXCEPTION 'the rights for this import have expired' USING ERRCODE = '22023';
  END IF;

  INSERT INTO client_imports (org_id, account_id, source_kind, source_label, ownership_basis,
                              rights_holder, rights_expires_on, provenance, imported_by)
  VALUES (p_org, p_account, p_source_kind, p_source_label, p_ownership_basis,
          p_rights_holder, p_rights_expires_on, COALESCE(p_provenance, '{}'::jsonb), v_actor)
  RETURNING id INTO v_id;

  INSERT INTO audit_log (org_id, actor_user_id, action, target)
  VALUES (p_org, v_actor, 'import.recorded', v_id::text);
  RETURN v_id;
END
$$;

-- Lists imports for agency and direct brand members. Client viewers get 42501.
CREATE FUNCTION list_imports(p_token_hash text, p_org uuid)
RETURNS TABLE (id uuid, account_id uuid, source_kind text, source_label text,
               ownership_basis text, rights_holder text, rights_expires_on date, created_at timestamptz)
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
    RAISE EXCEPTION 'imports not available' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT i.id, i.account_id, i.source_kind, i.source_label, i.ownership_basis,
           i.rights_holder, i.rights_expires_on, i.created_at
    FROM client_imports i
    WHERE i.org_id = p_org
    ORDER BY i.created_at DESC
    LIMIT 200;
END
$$;

REVOKE EXECUTE ON FUNCTION organizations_start_trial() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_trial_spend(uuid, bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_subscription(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION change_plan(text, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_import(text, uuid, uuid, text, text, text, text, date, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_imports(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_subscription(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION change_plan(text, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION record_trial_spend(uuid, bigint) TO episode_app;
GRANT EXECUTE ON FUNCTION record_import(text, uuid, uuid, text, text, text, text, date, jsonb) TO episode_app;
GRANT EXECUTE ON FUNCTION list_imports(text, uuid) TO episode_app;
