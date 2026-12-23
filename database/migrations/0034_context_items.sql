-- Task-scoped context (EP-0506). Context is retrieved on demand, filtered by organization in the same
-- query that searches it, and never returned for another tenant. Each item records its category, owner,
-- source, timestamp, classification and access policy. Tenant data: RLS applies, and every read and write
-- goes through a function that checks membership first.

CREATE TABLE context_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('system', 'architecture', 'department', 'task', 'historical', 'risk', 'decision', 'customer')),
  owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (length(source) BETWEEN 1 AND 200),
  classification text NOT NULL CHECK (classification IN ('public', 'internal', 'confidential', 'restricted')),
  access_policy text NOT NULL CHECK (access_policy IN ('org_members', 'agency_only')),
  task_ref text CHECK (task_ref IS NULL OR length(task_ref) BETWEEN 1 AND 120),
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX context_items_org_task_idx ON context_items (org_id, task_ref, created_at);

ALTER TABLE context_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE context_items FORCE ROW LEVEL SECURITY;
CREATE POLICY context_items_tenant ON context_items
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

CREATE FUNCTION add_context_item(
  p_token_hash text,
  p_org uuid,
  p_category text,
  p_source text,
  p_classification text,
  p_access_policy text,
  p_task_ref text,
  p_content text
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
    RAISE EXCEPTION 'not authorized to add context' USING ERRCODE = '42501';
  END IF;
  INSERT INTO context_items (org_id, category, owner_user_id, source, classification, access_policy, task_ref, content)
  VALUES (p_org, p_category, v_actor, p_source, p_classification, p_access_policy, p_task_ref, p_content)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

-- Returns the context a caller may see for one task, optionally filtered by a text query. The organization
-- and access policy are checked in the same query that searches, so nothing is filtered after it is read.
CREATE FUNCTION retrieve_context(p_token_hash text, p_org uuid, p_task_ref text, p_query text)
RETURNS TABLE (id uuid, category text, source text, classification text, content text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not a member of that organization' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT c.id, c.category, c.source, c.classification, c.content, c.created_at
    FROM context_items c
    WHERE c.org_id = p_org
      AND (p_task_ref IS NULL OR c.task_ref = p_task_ref)
      AND (p_query IS NULL OR position(lower(p_query) IN lower(c.content)) > 0)
      AND (c.access_policy = 'org_members' OR campaign_role_is_agency(v_role))
    ORDER BY c.created_at DESC, c.id
    LIMIT 50;
END
$$;

REVOKE EXECUTE ON FUNCTION add_context_item(text, uuid, text, text, text, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION retrieve_context(text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION add_context_item(text, uuid, text, text, text, text, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION retrieve_context(text, uuid, text, text) TO episode_app;
