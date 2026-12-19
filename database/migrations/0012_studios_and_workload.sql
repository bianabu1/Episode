-- Studios (teams), studio membership, and campaign studio assignment (EP-0309).
-- Workload is counted per studio by campaign status. No per-person activity, speed,
-- idle or completion data is stored or returned: this is delivery planning, not HR or
-- employee surveillance.

CREATE TABLE studios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id)
);

-- A member leaves the studio when they leave the organization. Membership role changes
-- are filtered at read time: only agency roles appear in a studio.
CREATE TABLE studio_members (
  org_id uuid NOT NULL,
  studio_id uuid NOT NULL,
  user_id uuid NOT NULL,
  added_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (studio_id, user_id),
  FOREIGN KEY (org_id, studio_id) REFERENCES studios (org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, user_id) REFERENCES memberships (org_id, user_id) ON DELETE CASCADE
);

ALTER TABLE campaigns ADD COLUMN studio_id uuid;
ALTER TABLE campaigns ADD CONSTRAINT campaigns_studio_in_org
  FOREIGN KEY (org_id, studio_id) REFERENCES studios (org_id, id);
CREATE INDEX campaigns_studio_idx ON campaigns (org_id, studio_id);

ALTER TABLE studios ENABLE ROW LEVEL SECURITY;
ALTER TABLE studios FORCE ROW LEVEL SECURITY;
CREATE POLICY studios_tenant ON studios
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE studio_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE studio_members FORCE ROW LEVEL SECURITY;
CREATE POLICY studio_members_tenant ON studio_members
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Creates a studio. Managers only.
CREATE FUNCTION create_studio(p_token_hash text, p_org uuid, p_name text)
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
  IF v_actor IS NULL OR NOT campaign_role_can_approve(v_role) THEN
    RAISE EXCEPTION 'not authorized to create studios' USING ERRCODE = '42501';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'studio name must be 1 to 120 characters' USING ERRCODE = '22023';
  END IF;

  INSERT INTO studios (org_id, name, created_by)
  VALUES (p_org, btrim(p_name), v_actor)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

-- Adds an agency-role member to a studio. Adding someone already in the studio is a no-op.
CREATE FUNCTION add_studio_member(p_token_hash text, p_org uuid, p_studio uuid, p_user uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_target_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_approve(v_role) THEN
    RAISE EXCEPTION 'not authorized to change studio members' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM studios s WHERE s.id = p_studio AND s.org_id = p_org) THEN
    RAISE EXCEPTION 'studio not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role INTO v_target_role FROM memberships m WHERE m.org_id = p_org AND m.user_id = p_user;
  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'member not found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT campaign_role_is_agency(v_target_role) THEN
    RAISE EXCEPTION 'only agency members can join a studio' USING ERRCODE = '22023';
  END IF;

  INSERT INTO studio_members (org_id, studio_id, user_id, added_by)
  VALUES (p_org, p_studio, p_user, v_actor)
  ON CONFLICT (studio_id, user_id) DO NOTHING;
END
$$;

-- Removes a member from a studio. Managers only.
CREATE FUNCTION remove_studio_member(p_token_hash text, p_org uuid, p_studio uuid, p_user uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_approve(v_role) THEN
    RAISE EXCEPTION 'not authorized to change studio members' USING ERRCODE = '42501';
  END IF;

  DELETE FROM studio_members sm
  WHERE sm.org_id = p_org AND sm.studio_id = p_studio AND sm.user_id = p_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'member not found' USING ERRCODE = 'P0002';
  END IF;
END
$$;

-- Sets or clears a campaign's studio. Managers only. Completed campaigns are read-only.
CREATE FUNCTION assign_campaign_studio(
  p_token_hash text, p_org uuid, p_campaign uuid, p_studio uuid, p_expected_version integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v record;
  v_new_version integer;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_approve(v_role) THEN
    RAISE EXCEPTION 'not authorized to assign campaigns to studios' USING ERRCODE = '42501';
  END IF;

  SELECT c.status, c.version INTO v FROM campaigns c
  WHERE c.id = p_campaign AND c.org_id = p_org FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'campaign not found' USING ERRCODE = 'P0002';
  END IF;
  IF v.status = 'completed' THEN
    RAISE EXCEPTION 'completed campaigns are read-only' USING ERRCODE = '55000';
  END IF;
  IF v.version <> p_expected_version THEN
    RAISE EXCEPTION 'campaign was changed by someone else; reload and try again' USING ERRCODE = 'P0409';
  END IF;
  IF p_studio IS NOT NULL AND NOT EXISTS (SELECT 1 FROM studios s WHERE s.id = p_studio AND s.org_id = p_org) THEN
    RAISE EXCEPTION 'studio not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE campaigns
  SET studio_id = p_studio,
    version = version + 1,
    updated_at = now(),
    updated_by = v_actor
  WHERE id = p_campaign AND org_id = p_org
  RETURNING version INTO v_new_version;
  RETURN v_new_version;
END
$$;

-- Team view for agency roles: studios with agency members and open-campaign counts by status.
-- Client viewers get 'not authorized'. Completed campaigns are not counted as workload.
CREATE FUNCTION get_team_overview(p_token_hash text, p_org uuid)
RETURNS jsonb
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
    RAISE EXCEPTION 'not authorized to read the team view' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'studios', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'studio_id', s.id,
        'name', s.name,
        'created_at', s.created_at,
        'members', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'role', m.role)
                           ORDER BY u.email)
          FROM studio_members sm
          JOIN memberships m ON m.org_id = sm.org_id AND m.user_id = sm.user_id
          JOIN users u ON u.id = sm.user_id
          WHERE sm.org_id = s.org_id AND sm.studio_id = s.id AND campaign_role_is_agency(m.role)
        ), '[]'::jsonb),
        'workload', (
          SELECT jsonb_build_object(
            'draft', count(*) FILTER (WHERE c.status = 'draft'),
            'in_review', count(*) FILTER (WHERE c.status = 'in_review'),
            'approved', count(*) FILTER (WHERE c.status = 'approved'),
            'active', count(*) FILTER (WHERE c.status = 'active'),
            'paused', count(*) FILTER (WHERE c.status = 'paused'))
          FROM campaigns c
          WHERE c.org_id = s.org_id AND c.studio_id = s.id AND c.status <> 'completed'
        )
      ) ORDER BY s.name, s.id)
      FROM studios s
      WHERE s.org_id = p_org
    ), '[]'::jsonb),
    'unassigned_open_campaigns', (
      SELECT count(*) FROM campaigns c
      WHERE c.org_id = p_org AND c.studio_id IS NULL AND c.status <> 'completed'
    )
  );
END
$$;

REVOKE EXECUTE ON FUNCTION create_studio(text, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION add_studio_member(text, uuid, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION remove_studio_member(text, uuid, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION assign_campaign_studio(text, uuid, uuid, uuid, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_team_overview(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION create_studio(text, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION add_studio_member(text, uuid, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION remove_studio_member(text, uuid, uuid, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION assign_campaign_studio(text, uuid, uuid, uuid, integer) TO episode_app;
GRANT EXECUTE ON FUNCTION get_team_overview(text, uuid) TO episode_app;
