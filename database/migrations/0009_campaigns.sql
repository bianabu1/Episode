-- Campaigns and projects (EP-0306). Extends the minimal campaigns table from 0008.
-- Migrations that have been applied are never edited, so every change lives here.

-- A campaign may now be created directly, without a client brief.
ALTER TABLE campaigns ALTER COLUMN brief_id DROP NOT NULL;

ALTER TABLE campaigns
  ADD COLUMN status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_review', 'approved', 'active', 'paused', 'completed')),
  ADD COLUMN objective text CHECK (objective IS NULL OR length(objective) BETWEEN 1 AND 2000),
  ADD COLUMN strategy text CHECK (strategy IS NULL OR length(strategy) BETWEEN 1 AND 5000),
  ADD COLUMN platforms text[] NOT NULL DEFAULT '{}'
    CHECK (platforms <@ ARRAY['instagram', 'facebook', 'linkedin', 'x', 'tiktok', 'youtube', 'pinterest', 'snapchat', 'email', 'web']::text[]
           AND cardinality(platforms) <= 10),
  ADD COLUMN budget_cents bigint CHECK (budget_cents IS NULL OR budget_cents BETWEEN 0 AND 100000000000),
  ADD COLUMN budget_currency text NOT NULL DEFAULT 'USD' CHECK (budget_currency ~ '^[A-Z]{3}$'),
  ADD COLUMN starts_on date,
  ADD COLUMN ends_on date,
  ADD COLUMN owner_id uuid REFERENCES users(id),
  ADD COLUMN review_requested_by uuid REFERENCES users(id),
  ADD COLUMN approved_by uuid REFERENCES users(id),
  ADD COLUMN approved_at timestamptz,
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN updated_by uuid REFERENCES users(id),
  ADD CONSTRAINT campaigns_dates_in_order CHECK (starts_on IS NULL OR ends_on IS NULL OR ends_on >= starts_on);

-- Existing rows were created by a converter, who is also their owner.
UPDATE campaigns SET owner_id = created_by WHERE owner_id IS NULL;
ALTER TABLE campaigns ALTER COLUMN owner_id SET NOT NULL;

CREATE INDEX campaigns_account_status_idx ON campaigns (org_id, account_id, status);
CREATE INDEX campaigns_owner_idx ON campaigns (org_id, owner_id);

-- Inserts that do not name an owner (for example, brief conversion) default to the creator.
CREATE FUNCTION campaigns_default_owner() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.owner_id := COALESCE(NEW.owner_id, NEW.created_by);
  NEW.updated_by := COALESCE(NEW.updated_by, NEW.created_by);
  RETURN NEW;
END
$$;

CREATE TRIGGER campaigns_default_owner_trigger
  BEFORE INSERT ON campaigns
  FOR EACH ROW EXECUTE FUNCTION campaigns_default_owner();

-- Where a campaign belongs and who created it never change.
CREATE FUNCTION campaigns_keep_identity() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.org_id IS DISTINCT FROM OLD.org_id
     OR NEW.account_id IS DISTINCT FROM OLD.account_id
     OR NEW.brief_id IS DISTINCT FROM OLD.brief_id
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'campaign identity is immutable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER campaigns_keep_identity_trigger
  BEFORE UPDATE ON campaigns
  FOR EACH ROW EXECUTE FUNCTION campaigns_keep_identity();

-- Returns the caller's user and agency role in p_org, or no row.
-- memberships is FORCE RLS; set the tenant so the owner can read this org's rows.
CREATE FUNCTION campaign_actor(p_token_hash text, p_org uuid)
RETURNS TABLE (user_id uuid, member_role text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM set_config('app.org_id', p_org::text, true);
  RETURN QUERY
    SELECT s.user_id, m.role
    FROM sessions s
    JOIN memberships m ON m.user_id = s.user_id AND m.org_id = p_org
    WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
    LIMIT 1;
END
$$;

CREATE FUNCTION campaign_role_is_agency(r text) RETURNS boolean
LANGUAGE sql IMMUTABLE
AS $$
  SELECT r IN ('organization_owner', 'organization_admin', 'creative_manager',
               'marketing_manager', 'team_leader', 'team_member', 'finance_manager');
$$;

-- finance_manager reads campaigns but does not change them.
CREATE FUNCTION campaign_role_can_write(r text) RETURNS boolean
LANGUAGE sql IMMUTABLE
AS $$
  SELECT r IN ('organization_owner', 'organization_admin', 'creative_manager',
               'marketing_manager', 'team_leader', 'team_member');
$$;

-- Approval, activation, pausing and completion need a manager.
CREATE FUNCTION campaign_role_can_approve(r text) RETURNS boolean
LANGUAGE sql IMMUTABLE
AS $$
  SELECT r IN ('organization_owner', 'organization_admin', 'creative_manager', 'marketing_manager');
$$;

CREATE FUNCTION create_campaign(
  p_token_hash text, p_org uuid, p_account uuid, p_title text, p_objective text, p_strategy text,
  p_platforms text[], p_budget_cents bigint, p_currency text, p_starts_on date, p_ends_on date, p_language text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_campaign uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to create campaigns' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM client_accounts a WHERE a.id = p_account AND a.org_id = p_org) THEN
    RAISE EXCEPTION 'client account not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO campaigns (org_id, account_id, title, objective, strategy, platforms, budget_cents, budget_currency,
                         starts_on, ends_on, content_language, created_by, owner_id, updated_by)
  VALUES (p_org, p_account, p_title, p_objective, p_strategy, COALESCE(p_platforms, '{}'), p_budget_cents, p_currency,
          p_starts_on, p_ends_on, p_language, v_actor, v_actor, v_actor)
  RETURNING id INTO v_campaign;
  PERFORM client_grant_audit(p_org, v_actor, 'campaign.created', v_campaign::text);
  RETURN v_campaign;
END
$$;

-- Agency members only. Filters are optional; a NULL filter matches every campaign.
CREATE FUNCTION list_campaigns(p_token_hash text, p_org uuid, p_status text, p_owner uuid, p_account uuid, p_search text)
RETURNS SETOF campaigns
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
    RAISE EXCEPTION 'not authorized to list campaigns' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT c.* FROM campaigns c
    WHERE c.org_id = p_org
      AND (p_status IS NULL OR c.status = p_status)
      AND (p_owner IS NULL OR c.owner_id = p_owner)
      AND (p_account IS NULL OR c.account_id = p_account)
      AND (p_search IS NULL OR strpos(lower(c.title), lower(p_search)) > 0)
    ORDER BY c.updated_at DESC, c.id
    LIMIT 100;
END
$$;

CREATE FUNCTION get_campaign(p_token_hash text, p_org uuid, p_campaign uuid)
RETURNS campaigns
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_row campaigns%ROWTYPE;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_is_agency(v_role) THEN
    RAISE EXCEPTION 'not authorized to view campaigns' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_row FROM campaigns c WHERE c.id = p_campaign AND c.org_id = p_org;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'campaign not found' USING ERRCODE = 'P0002';
  END IF;
  RETURN v_row;
END
$$;

-- Saves the editable fields. The caller passes the version it read; a stale version fails with P0409.
-- Editing content while in review or approved sends the campaign back to draft, so approval never
-- covers text that changed afterwards. Active and paused campaigns keep their status.
CREATE FUNCTION update_campaign(
  p_token_hash text, p_org uuid, p_campaign uuid, p_expected_version integer,
  p_title text, p_objective text, p_strategy text, p_platforms text[], p_budget_cents bigint,
  p_currency text, p_starts_on date, p_ends_on date, p_language text, p_owner uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v campaigns%ROWTYPE;
  v_platforms text[] := COALESCE(p_platforms, '{}');
  v_reset boolean;
  v_version integer;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to edit campaigns' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v FROM campaigns c WHERE c.id = p_campaign AND c.org_id = p_org FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'campaign not found' USING ERRCODE = 'P0002';
  END IF;
  IF v.status = 'completed' THEN
    RAISE EXCEPTION 'completed campaigns are read-only' USING ERRCODE = '55000';
  END IF;
  IF v.version <> p_expected_version THEN
    RAISE EXCEPTION 'campaign was changed by someone else; reload and try again' USING ERRCODE = 'P0409';
  END IF;
  IF p_owner IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.org_id = p_org AND m.user_id = p_owner AND campaign_role_is_agency(m.role)
  ) THEN
    RAISE EXCEPTION 'campaign owner must be an agency member' USING ERRCODE = '22023';
  END IF;

  v_reset := v.status IN ('in_review', 'approved')
    AND ROW(v.title, v.objective, v.strategy, v.platforms, v.budget_cents, v.budget_currency,
            v.starts_on, v.ends_on, v.content_language)
        IS DISTINCT FROM ROW(p_title, p_objective, p_strategy, v_platforms, p_budget_cents, p_currency,
                             p_starts_on, p_ends_on, p_language);

  UPDATE campaigns SET
    title = p_title,
    objective = p_objective,
    strategy = p_strategy,
    platforms = v_platforms,
    budget_cents = p_budget_cents,
    budget_currency = p_currency,
    starts_on = p_starts_on,
    ends_on = p_ends_on,
    content_language = p_language,
    owner_id = COALESCE(p_owner, v.owner_id),
    status = CASE WHEN v_reset THEN 'draft' ELSE status END,
    review_requested_by = CASE WHEN v_reset THEN NULL ELSE review_requested_by END,
    approved_by = CASE WHEN v_reset THEN NULL ELSE approved_by END,
    approved_at = CASE WHEN v_reset THEN NULL ELSE approved_at END,
    version = version + 1,
    updated_at = now(),
    updated_by = v_actor
  WHERE id = p_campaign AND org_id = p_org
  RETURNING version INTO v_version;

  PERFORM client_grant_audit(p_org, v_actor, 'campaign.updated', p_campaign::text);
  RETURN v_version;
END
$$;

-- Moves a campaign through its lifecycle. Allowed moves:
--   draft <-> in_review                 (any agency writer)
--   in_review -> approved               (manager; not the person who requested review)
--   approved -> active                  (manager)
--   active <-> paused, active|paused -> completed (manager)
-- Completed campaigns are read-only.
CREATE FUNCTION transition_campaign(p_token_hash text, p_org uuid, p_campaign uuid, p_expected_version integer, p_to text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v campaigns%ROWTYPE;
  v_version integer;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to change campaign status' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v FROM campaigns c WHERE c.id = p_campaign AND c.org_id = p_org FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'campaign not found' USING ERRCODE = 'P0002';
  END IF;
  IF v.status = 'completed' THEN
    RAISE EXCEPTION 'completed campaigns are read-only' USING ERRCODE = '55000';
  END IF;
  IF v.version <> p_expected_version THEN
    RAISE EXCEPTION 'campaign was changed by someone else; reload and try again' USING ERRCODE = 'P0409';
  END IF;

  IF (v.status = 'draft' AND p_to = 'in_review') OR (v.status = 'in_review' AND p_to = 'draft') THEN
    IF NOT campaign_role_can_write(v_role) THEN
      RAISE EXCEPTION 'not authorized to change campaign status' USING ERRCODE = '42501';
    END IF;
  ELSIF (v.status = 'in_review' AND p_to = 'approved')
     OR (v.status = 'approved' AND p_to = 'active')
     OR (v.status = 'active' AND p_to IN ('paused', 'completed'))
     OR (v.status = 'paused' AND p_to IN ('active', 'completed')) THEN
    IF NOT campaign_role_can_approve(v_role) THEN
      RAISE EXCEPTION 'not authorized to approve or activate campaigns' USING ERRCODE = '42501';
    END IF;
    IF p_to = 'approved' AND v.review_requested_by = v_actor THEN
      RAISE EXCEPTION 'the person who requested review cannot approve it' USING ERRCODE = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'invalid status transition from % to %', v.status, p_to USING ERRCODE = '22023';
  END IF;

  UPDATE campaigns SET
    status = p_to,
    review_requested_by = CASE
      WHEN p_to = 'in_review' THEN v_actor
      WHEN p_to = 'draft' THEN NULL
      ELSE review_requested_by END,
    approved_by = CASE WHEN p_to = 'approved' THEN v_actor ELSE approved_by END,
    approved_at = CASE WHEN p_to = 'approved' THEN now() ELSE approved_at END,
    version = version + 1,
    updated_at = now(),
    updated_by = v_actor
  WHERE id = p_campaign AND org_id = p_org
  RETURNING version INTO v_version;

  PERFORM client_grant_audit(p_org, v_actor, 'campaign.status_changed', p_campaign::text || ':' || v.status || '->' || p_to);
  RETURN v_version;
END
$$;

REVOKE EXECUTE ON FUNCTION campaigns_default_owner() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION campaigns_keep_identity() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION campaign_actor(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION campaign_role_is_agency(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION campaign_role_can_write(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION campaign_role_can_approve(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION create_campaign(text, uuid, uuid, text, text, text, text[], bigint, text, date, date, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_campaigns(text, uuid, text, uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_campaign(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION update_campaign(text, uuid, uuid, integer, text, text, text, text[], bigint, text, date, date, text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION transition_campaign(text, uuid, uuid, integer, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION create_campaign(text, uuid, uuid, text, text, text, text[], bigint, text, date, date, text) TO episode_app;
GRANT EXECUTE ON FUNCTION list_campaigns(text, uuid, text, uuid, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION get_campaign(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION update_campaign(text, uuid, uuid, integer, text, text, text, text[], bigint, text, date, date, text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION transition_campaign(text, uuid, uuid, integer, text) TO episode_app;
