-- 0008_client_accounts_briefs.sql
-- Agency client accounts, briefs and brief-to-campaign conversion (EP-0305).
-- Authorized client contacts are the client grants from 0002: granting access
-- to an account uses grant_client_access with the account id as text. Every
-- check reads the token-bound session and the database clock (RT-0006).

CREATE TABLE client_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX client_accounts_org_idx ON client_accounts (org_id);

-- A brief keeps the text exactly as submitted. agency_notes is agency-internal
-- and is never returned by any client-facing function.
CREATE TABLE briefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES client_accounts(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submitted_from text NOT NULL CHECK (submitted_from IN ('client', 'agency')),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  original_text text NOT NULL CHECK (length(original_text) BETWEEN 1 AND 20000),
  content_language text NOT NULL CHECK (length(content_language) BETWEEN 2 AND 35),
  agency_notes text CHECK (agency_notes IS NULL OR length(agency_notes) BETWEEN 1 AND 5000),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'converted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  converted_at timestamptz,
  CHECK ((status = 'converted') = (converted_at IS NOT NULL))
);

CREATE INDEX briefs_account_idx ON briefs (account_id);

-- Campaigns are minimal here. EP-0306 extends this table.
CREATE TABLE campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES client_accounts(id) ON DELETE CASCADE,
  brief_id uuid NOT NULL UNIQUE REFERENCES briefs(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  content_language text NOT NULL CHECK (length(content_language) BETWEEN 2 AND 35),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE client_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY client_accounts_tenant ON client_accounts
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE briefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY briefs_tenant ON briefs
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY campaigns_tenant ON campaigns
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- The client's words and the language they were written in never change after
-- submission. Only the status fields may be updated, by the conversion function.
CREATE FUNCTION briefs_keep_source() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.org_id IS DISTINCT FROM OLD.org_id
     OR NEW.account_id IS DISTINCT FROM OLD.account_id
     OR NEW.submitted_by IS DISTINCT FROM OLD.submitted_by
     OR NEW.submitted_from IS DISTINCT FROM OLD.submitted_from
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.original_text IS DISTINCT FROM OLD.original_text
     OR NEW.content_language IS DISTINCT FROM OLD.content_language
     OR NEW.agency_notes IS DISTINCT FROM OLD.agency_notes THEN
    RAISE EXCEPTION 'brief source text is immutable' USING ERRCODE = '42501';
  END IF;
  -- The only permitted state change is submitted -> converted.
  IF OLD.status = 'converted' AND NEW.status IS DISTINCT FROM 'converted' THEN
    RAISE EXCEPTION 'converted briefs cannot change status' USING ERRCODE = '42501';
  END IF;
  IF OLD.status = 'submitted' AND NEW.status NOT IN ('submitted', 'converted') THEN
    RAISE EXCEPTION 'invalid brief status' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER briefs_keep_source_trigger
  BEFORE UPDATE ON briefs
  FOR EACH ROW EXECUTE FUNCTION briefs_keep_source();

-- Briefs are an audit trail of what the client asked for; they are never deleted.
CREATE FUNCTION briefs_block_delete() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'briefs cannot be deleted' USING ERRCODE = '42501';
END
$$;

CREATE TRIGGER briefs_block_delete_trigger
  BEFORE DELETE ON briefs
  FOR EACH ROW EXECUTE FUNCTION briefs_block_delete();

-- grant_client_access (0002) accepts any text account. A UUID-shaped account must
-- belong to the granting organization, so an agency cannot grant access to another
-- agency's client account.
CREATE FUNCTION client_grant_account_in_org() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.client_account ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     AND NOT EXISTS (
       SELECT 1 FROM client_accounts ca
       WHERE ca.id = NEW.client_account::uuid AND ca.org_id = NEW.agency_org_id
     ) THEN
    RAISE EXCEPTION 'client account not found' USING ERRCODE = 'P0002';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER client_grants_account_in_org_trigger
  BEFORE INSERT ON client_grants
  FOR EACH ROW EXECUTE FUNCTION client_grant_account_in_org();

-- Returns the user behind a live token, or NULL.
CREATE FUNCTION brief_actor_user(p_token_hash text)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.user_id
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
  LIMIT 1;
$$;

-- Returns the user behind a live token when that user is an agency member of
-- p_org. Client viewers are excluded, so agency internals stay hidden from them.
CREATE FUNCTION agency_member_user(p_token_hash text, p_org uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- memberships is FORCE RLS; set the tenant so the owner can read this org's rows.
  PERFORM set_config('app.org_id', p_org::text, true);
  RETURN (
    SELECT s.user_id
    FROM sessions s
    JOIN memberships m ON m.user_id = s.user_id AND m.org_id = p_org
    WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
      AND m.role IN ('organization_owner', 'organization_admin', 'creative_manager',
                     'marketing_manager', 'team_leader', 'team_member', 'finance_manager')
    LIMIT 1
  );
END
$$;

-- Returns the user behind a live token when that user may convert briefs into
-- campaigns in p_org.
CREATE FUNCTION brief_converter_user(p_token_hash text, p_org uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM set_config('app.org_id', p_org::text, true);
  RETURN (
    SELECT s.user_id
    FROM sessions s
    JOIN memberships m ON m.user_id = s.user_id AND m.org_id = p_org
    WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
      AND m.role IN ('organization_owner', 'organization_admin', 'creative_manager', 'marketing_manager')
    LIMIT 1
  );
END
$$;

-- Creates a client account. Account management follows client_grant_manager (0002).
CREATE FUNCTION create_client_account(p_token_hash text, p_org uuid, p_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_account uuid;
BEGIN
  -- memberships is FORCE RLS; set the tenant before client_grant_manager reads it.
  PERFORM set_config('app.org_id', p_org::text, true);
  v_actor := client_grant_manager(p_token_hash, p_org);
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to create client accounts' USING ERRCODE = '42501';
  END IF;
  INSERT INTO client_accounts (org_id, name, created_by)
  VALUES (p_org, p_name, v_actor)
  RETURNING id INTO v_account;
  PERFORM client_grant_audit(p_org, v_actor, 'client_account.created', v_account::text);
  RETURN v_account;
END
$$;

-- Lists client accounts for agency members only.
CREATE FUNCTION list_client_accounts(p_token_hash text, p_org uuid)
RETURNS TABLE (account_id uuid, name text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF agency_member_user(p_token_hash, p_org) IS NULL THEN
    RAISE EXCEPTION 'not authorized to list client accounts' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT a.id, a.name, a.created_at FROM client_accounts a
    WHERE a.org_id = p_org ORDER BY a.created_at;
END
$$;

-- A client with an accepted grant for the account submits a brief. The client
-- cannot set agency notes or change the status.
CREATE FUNCTION submit_client_brief(p_token_hash text, p_org uuid, p_account uuid, p_title text, p_text text, p_language text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_brief uuid;
BEGIN
  IF NOT client_access_allowed(p_token_hash, p_org, p_account::text) THEN
    RAISE EXCEPTION 'not authorized to submit a brief for this account' USING ERRCODE = '42501';
  END IF;
  -- A grant may name any UUID, so confirm the account belongs to this org.
  IF NOT EXISTS (SELECT 1 FROM client_accounts a WHERE a.id = p_account AND a.org_id = p_org) THEN
    RAISE EXCEPTION 'client account not found' USING ERRCODE = 'P0002';
  END IF;
  v_actor := brief_actor_user(p_token_hash);
  INSERT INTO briefs (org_id, account_id, submitted_by, submitted_from, title, original_text, content_language)
  VALUES (p_org, p_account, v_actor, 'client', p_title, p_text, p_language)
  RETURNING id INTO v_brief;
  PERFORM client_grant_audit(p_org, v_actor, 'brief.submitted', v_brief::text);
  RETURN v_brief;
END
$$;

-- An agency member records a brief on behalf of a client, with optional internal notes.
CREATE FUNCTION submit_agency_brief(p_token_hash text, p_org uuid, p_account uuid, p_title text, p_text text, p_language text, p_notes text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_brief uuid;
BEGIN
  v_actor := agency_member_user(p_token_hash, p_org);
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to submit briefs' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM client_accounts a WHERE a.id = p_account AND a.org_id = p_org) THEN
    RAISE EXCEPTION 'client account not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO briefs (org_id, account_id, submitted_by, submitted_from, title, original_text, content_language, agency_notes)
  VALUES (p_org, p_account, v_actor, 'agency', p_title, p_text, p_language, p_notes)
  RETURNING id INTO v_brief;
  PERFORM client_grant_audit(p_org, v_actor, 'brief.submitted', v_brief::text);
  RETURN v_brief;
END
$$;

-- Agency view of an account's briefs, including internal notes.
CREATE FUNCTION list_briefs_agency(p_token_hash text, p_org uuid, p_account uuid)
RETURNS TABLE (brief_id uuid, submitted_from text, title text, original_text text, content_language text, agency_notes text, status text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF agency_member_user(p_token_hash, p_org) IS NULL THEN
    RAISE EXCEPTION 'not authorized to list briefs' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT b.id, b.submitted_from, b.title, b.original_text, b.content_language, b.agency_notes, b.status, b.created_at
    FROM briefs b
    WHERE b.org_id = p_org AND b.account_id = p_account
    ORDER BY b.created_at;
END
$$;

-- Client view of an account's briefs. Agency notes and internal fields are never returned.
CREATE FUNCTION list_briefs_client(p_token_hash text, p_org uuid, p_account uuid)
RETURNS TABLE (brief_id uuid, title text, original_text text, content_language text, status text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT client_access_allowed(p_token_hash, p_org, p_account::text) THEN
    RAISE EXCEPTION 'not authorized to list briefs for this account' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT b.id, b.title, b.original_text, b.content_language, b.status, b.created_at
    FROM briefs b
    WHERE b.org_id = p_org AND b.account_id = p_account
    ORDER BY b.created_at;
END
$$;

-- Converts a submitted brief into a campaign. The status change, the campaign
-- insert and the audit entry run in one transaction, so a brief is converted at most once.
CREATE FUNCTION convert_brief_to_campaign(p_token_hash text, p_org uuid, p_brief uuid, p_title text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_account uuid;
  v_language text;
  v_campaign uuid;
BEGIN
  v_actor := brief_converter_user(p_token_hash, p_org);
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to convert briefs' USING ERRCODE = '42501';
  END IF;
  UPDATE briefs SET status = 'converted', converted_at = now()
  WHERE id = p_brief AND org_id = p_org AND status = 'submitted'
  RETURNING account_id, content_language INTO v_account, v_language;
  IF v_account IS NULL THEN
    RAISE EXCEPTION 'brief is not awaiting conversion' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO campaigns (org_id, account_id, brief_id, title, content_language, created_by)
  VALUES (p_org, v_account, p_brief, p_title, v_language, v_actor)
  RETURNING id INTO v_campaign;
  PERFORM client_grant_audit(p_org, v_actor, 'brief.converted', v_campaign::text);
  RETURN v_campaign;
END
$$;

REVOKE EXECUTE ON FUNCTION briefs_keep_source() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION brief_actor_user(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION agency_member_user(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION brief_converter_user(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION create_client_account(text, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_client_accounts(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION submit_client_brief(text, uuid, uuid, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION submit_agency_brief(text, uuid, uuid, text, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_briefs_agency(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_briefs_client(text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION convert_brief_to_campaign(text, uuid, uuid, text) FROM PUBLIC;

-- Tables get no direct grants for episode_app. Only the public functions are granted.
GRANT EXECUTE ON FUNCTION create_client_account(text, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION list_client_accounts(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION submit_client_brief(text, uuid, uuid, text, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION submit_agency_brief(text, uuid, uuid, text, text, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION list_briefs_agency(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION list_briefs_client(text, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION convert_brief_to_campaign(text, uuid, uuid, text) TO episode_app;
