-- 0001_identity_and_tenancy.sql
-- Identity, organizations, memberships, sessions, and the audit log.
-- Tenant-scoped tables (memberships, audit_log, organizations) use row-level
-- security keyed on the app.org_id setting. No app.user_id setting exists: the
-- acting user is always resolved from a session token hash.
-- Two roles: episode_app (runtime API) and episode_auth (login only, can mint
-- sessions and read password hashes). See ADR 0015.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'episode_app') THEN
    CREATE ROLE episode_app NOLOGIN;
  END IF;
  -- Login-only role. Ops grants it to the login service's DB user; the runtime
  -- API never connects as this role.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'episode_auth') THEN
    CREATE ROLE episode_auth NOLOGIN;
  END IF;
END
$$;

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{3,63}$'),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) <= 320),
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN (
    'organization_owner',
    'organization_admin',
    'creative_manager',
    'marketing_manager',
    'team_leader',
    'team_member',
    'finance_manager',
    'client_viewer'
  )),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);

-- Sessions are looked up by a SHA-256 hash of the opaque token; the raw token
-- is never stored. Sessions are not tenant-scoped: they identify the user.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY CHECK (length(token_hash) = 64),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (length(action) BETWEEN 1 AND 120),
  target text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_log_org_created_idx ON audit_log (org_id, created_at);

-- A pending offer to join an organization. A user becomes a member only by
-- accepting it (accept_invitation), so an admin cannot add someone without their
-- consent (RT-0008). Accepted and expired rows are kept for the audit trail.
CREATE TABLE invitations (
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN (
    'organization_owner',
    'organization_admin',
    'creative_manager',
    'marketing_manager',
    'team_leader',
    'team_member',
    'finance_manager',
    'client_viewer'
  )),
  invited_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  accepted_at timestamptz,
  PRIMARY KEY (org_id, user_id)
);

ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY invitations_tenant ON invitations
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY memberships_select ON memberships FOR SELECT
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Writes never stay inside the caller's own row: they must stay in the active
-- organization. Role changes also need an admin check, which set_membership_role
-- performs, so the application role cannot write memberships directly.
CREATE POLICY memberships_write ON memberships FOR ALL
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_log_tenant ON audit_log
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- The application role has no direct access to organizations. Reads go through
-- auth_list_organizations and creation through create_organization, both bound to
-- a live session token. A forged app.org_id cannot reveal another organization's
-- name or slug (RT-0009). RLS stays enabled without FORCE, so the table owner
-- (the definer of those functions) is not blocked by it.
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

-- Changes a membership role or adds a member. The acting user is identified by a
-- verified session token hash, never by the app.user_id setting, which the
-- application role can set to any value. Only an owner or admin of the
-- organization may call it. The caller must run with orgId = p_org so the
-- write satisfies the membership policy.
CREATE FUNCTION set_membership_role(p_token_hash text, p_org uuid, p_user uuid, p_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_actor_role text;
  v_target_role text;
BEGIN
  SELECT s.user_id INTO v_actor
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  SELECT m.role INTO v_actor_role FROM memberships m WHERE m.org_id = p_org AND m.user_id = v_actor;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('organization_owner', 'organization_admin') THEN
    RAISE EXCEPTION 'not authorized to change memberships' USING ERRCODE = '42501';
  END IF;
  -- Only an owner may grant the owner role or change an existing owner. An admin
  -- cannot promote themselves or demote an owner.
  SELECT m.role INTO v_target_role FROM memberships m WHERE m.org_id = p_org AND m.user_id = p_user;
  -- New members never join through this function. They join by accepting an invitation.
  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'user must accept an invitation before a role can be set' USING ERRCODE = '42501';
  END IF;
  IF v_actor_role <> 'organization_owner'
     AND ('organization_owner' IN (p_role, v_target_role)) THEN
    RAISE EXCEPTION 'only an organization owner can change owner roles' USING ERRCODE = '42501';
  END IF;
  -- Lock the owner rows so two concurrent demotions cannot both see another owner.
  IF p_role <> 'organization_owner' AND EXISTS (
    SELECT 1 FROM memberships m WHERE m.org_id = p_org AND m.user_id = p_user AND m.role = 'organization_owner'
  ) AND (
    SELECT count(*) FROM (
      SELECT 1 FROM memberships m
      WHERE m.org_id = p_org AND m.role = 'organization_owner'
      FOR UPDATE
    ) owners
  ) <= 1 THEN
    RAISE EXCEPTION 'cannot remove the last organization owner' USING ERRCODE = 'P0001';
  END IF;
  UPDATE memberships SET role = p_role WHERE org_id = p_org AND user_id = p_user;
END
$$;

-- Login needs the password hash, but the application role must not read it
-- directly. This returns the hash for one normalized email only.
CREATE FUNCTION auth_lookup_user(p_email text)
RETURNS TABLE (id uuid, password_hash text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.id, u.password_hash FROM users u WHERE u.email = p_email;
$$;

-- Creates a user row. Signup goes through this function so episode_app never gets
-- INSERT on users or the ability to read back ids. Returns the new user id.
CREATE FUNCTION auth_register_user(p_email text, p_password_hash text)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO users (email, password_hash) VALUES (p_email, p_password_hash) RETURNING id;
$$;

-- Revokes one session by its token hash. The application role cannot update
-- sessions directly, so it cannot revoke another user's session. The clock is
-- the database's, so a caller cannot pass an old timestamp (RT-0006).
CREATE FUNCTION auth_revoke_session(p_token_hash text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE sessions SET revoked_at = now() WHERE token_hash = p_token_hash AND revoked_at IS NULL;
$$;

-- Creates a session row. The application role has no direct INSERT on sessions,
-- so it cannot forge a session or read existing token hashes.
CREATE FUNCTION auth_create_session(p_user uuid, p_token_hash text, p_expires timestamptz)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (p_token_hash, p_user, p_expires);
$$;

-- Returns the user id for a live session, or NULL when the session is unknown,
-- revoked, or expired. Uses the database clock (RT-0006).
CREATE FUNCTION auth_resolve_session(p_token_hash text)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.user_id FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
  LIMIT 1;
$$;

-- Lists the memberships of the user behind a live session token. Token-bound,
-- so a caller cannot enumerate another user's memberships by forging a GUC.
CREATE FUNCTION auth_list_memberships(p_token_hash text)
RETURNS TABLE (org_id uuid, role text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT m.org_id, m.role
  FROM memberships m
  JOIN sessions s ON s.user_id = m.user_id
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
$$;

-- Organizations the user behind a live token belongs to. A forged app.org_id
-- cannot widen this list.
CREATE FUNCTION auth_list_organizations(p_token_hash text)
RETURNS TABLE (id uuid, slug text, name text, role text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT o.id, o.slug, o.name, m.role
  FROM organizations o
  JOIN memberships m ON m.org_id = o.id
  JOIN sessions s ON s.user_id = m.user_id
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
  ORDER BY o.name;
$$;

-- Creates an organization owned by the user behind a live token, with the owner
-- membership and an audit entry written in the same transaction.
CREATE FUNCTION create_organization(p_token_hash text, p_slug text, p_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
  v_org uuid;
  v_previous text;
BEGIN
 SELECT s.user_id INTO v_user
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not authorized to create organizations' USING ERRCODE = '42501';
  END IF;

  BEGIN
    INSERT INTO organizations (slug, name) VALUES (p_slug, p_name) RETURNING id INTO v_org;
  EXCEPTION WHEN unique_violation THEN
    -- Hide the duplicate key value from the error message (RT-0009 follow-up). Success and the SQLSTATE still reveal whether a slug is taken.
    RAISE EXCEPTION 'organization could not be created' USING ERRCODE = '23505';
  END;
  -- memberships and audit_log are forced under RLS, so the new org must be the
  -- active one while they are written. The previous value is restored after.
  v_previous := current_setting('app.org_id', true);
  PERFORM set_config('app.org_id', v_org::text, true);
  INSERT INTO memberships (org_id, user_id, role) VALUES (v_org, v_user, 'organization_owner');
  INSERT INTO audit_log (org_id, actor_user_id, action, target)
  VALUES (v_org, v_user, 'organization.created', v_org::text);
  PERFORM set_config('app.org_id', COALESCE(v_previous, ''), true);
  RETURN v_org;
END;
$$;

-- Appends an audit entry for the live session's user. The actor comes from the
-- token and the write requires membership in p_org, so a forged app.org_id
-- cannot write into another tenant's log or attribute entries to another user.
CREATE FUNCTION audit_append(p_token_hash text, p_org uuid, p_action text, p_target text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT s.user_id INTO v_actor
  FROM sessions s
  JOIN memberships m ON m.user_id = s.user_id AND m.org_id = p_org
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
  LIMIT 1;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authorized to write audit entries' USING ERRCODE = '42501';
  END IF;
  INSERT INTO audit_log (org_id, actor_user_id, action, target) VALUES (p_org, v_actor, p_action, p_target);
END
$$;

-- Owners and admins offer membership. The invitee must accept it, so the offer
-- is the only path to a new membership row.
CREATE FUNCTION invite_member(p_token_hash text, p_org uuid, p_user uuid, p_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_actor_role text;
BEGIN
  SELECT s.user_id INTO v_actor
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  SELECT m.role INTO v_actor_role FROM memberships m WHERE m.org_id = p_org AND m.user_id = v_actor;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('organization_owner', 'organization_admin') THEN
    RAISE EXCEPTION 'not authorized to invite members' USING ERRCODE = '42501';
  END IF;
  IF p_role = 'organization_owner' AND v_actor_role <> 'organization_owner' THEN
    RAISE EXCEPTION 'only an organization owner can invite an owner' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM memberships m WHERE m.org_id = p_org AND m.user_id = p_user) THEN
    RAISE EXCEPTION 'user is already a member' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO invitations (org_id, user_id, role, invited_by) VALUES (p_org, p_user, p_role, v_actor)
  ON CONFLICT (org_id, user_id) DO UPDATE SET
    role = EXCLUDED.role,
    invited_by = EXCLUDED.invited_by,
    created_at = now(),
    expires_at = now() + interval '7 days',
    accepted_at = NULL;
END
$$;

-- Lists the pending, unexpired invitations for the user behind a live session.
CREATE FUNCTION auth_list_invitations(p_token_hash text)
RETURNS TABLE (org_id uuid, role text, expires_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT i.org_id, i.role, i.expires_at
  FROM invitations i
  JOIN sessions s ON s.user_id = i.user_id
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
    AND i.accepted_at IS NULL AND i.expires_at > now();
$$;

-- Accepts the caller's own pending invitation to p_org and creates the membership.
-- The caller is identified by the session token, so nobody can accept for another user.
CREATE FUNCTION accept_invitation(p_token_hash text, p_org uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
  v_role text;
BEGIN
  SELECT s.user_id INTO v_user
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  UPDATE invitations SET accepted_at = now()
  WHERE org_id = p_org AND user_id = v_user AND accepted_at IS NULL AND expires_at > now()
  RETURNING role INTO v_role;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'no pending invitation to accept' USING ERRCODE = '42501';
  END IF;
  INSERT INTO memberships (org_id, user_id, role) VALUES (p_org, v_user, v_role);
END
$$;

REVOKE EXECUTE ON FUNCTION audit_append(text, uuid, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION set_membership_role(text, uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION invite_member(text, uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_list_invitations(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION accept_invitation(text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_lookup_user(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_register_user(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_revoke_session(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_create_session(uuid, text, timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_resolve_session(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_list_memberships(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_list_organizations(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION create_organization(text, text, text) FROM PUBLIC;

GRANT USAGE ON SCHEMA public TO episode_app;
-- No direct grants on organizations (RT-0004, RT-0009). Reads and creation go
-- through the token-bound functions below.
-- Users have no direct grants for episode_app. Signup goes through auth_register_user
-- so ids cannot be listed (RT-0005), and password_hash is never readable.
-- Sessions have no direct grants. Resolution, revocation, and membership listing
-- go through SECURITY DEFINER functions so token hashes are never readable.
-- Memberships have no direct grants either: reads go through auth_list_memberships
-- and writes through set_membership_role, both bound to a live session token.
-- Audit log has no direct grants: entries are written through audit_append.
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO episode_app;
GRANT EXECUTE ON FUNCTION set_membership_role(text, uuid, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION auth_revoke_session(text) TO episode_app;
GRANT EXECUTE ON FUNCTION auth_resolve_session(text) TO episode_app;
GRANT EXECUTE ON FUNCTION auth_list_memberships(text) TO episode_app;
GRANT EXECUTE ON FUNCTION audit_append(text, uuid, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION invite_member(text, uuid, uuid, text) TO episode_app;
GRANT EXECUTE ON FUNCTION auth_list_invitations(text) TO episode_app;
GRANT EXECUTE ON FUNCTION accept_invitation(text, uuid) TO episode_app;
GRANT EXECUTE ON FUNCTION auth_list_organizations(text) TO episode_app;
GRANT EXECUTE ON FUNCTION create_organization(text, text, text) TO episode_app;

-- Login-only role. Only the auth service connects as episode_auth. It can look up
-- a password hash, register a user, and create a session. Migrations 0004 and 0005
-- also let it mint and revoke platform sessions. Each of those calls is audited on
-- the platform side, so this role is trusted to call them only after its own checks.
GRANT USAGE ON SCHEMA public TO episode_auth;
GRANT EXECUTE ON FUNCTION auth_lookup_user(text) TO episode_auth;
GRANT EXECUTE ON FUNCTION auth_register_user(text, text) TO episode_auth;
GRANT EXECUTE ON FUNCTION auth_create_session(uuid, text, timestamptz) TO episode_auth;
