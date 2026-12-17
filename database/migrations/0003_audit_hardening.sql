-- EP-0207: make the audit log append-only for every role, and tie entries to a
-- correlation id so one user action can be traced across records.

ALTER TABLE audit_log
  ADD COLUMN correlation_id uuid NOT NULL DEFAULT gen_random_uuid();

-- RLS and grants do not stop a table owner or superuser from rewriting history.
-- The triggers refuse UPDATE, DELETE, and TRUNCATE for every role, and 0005 makes
-- them fire even under session_replication_role = replica. They do not stop the
-- table owner from running ALTER TABLE to drop them, so production must keep the
-- owner role separate from the runtime roles. Organization deletion is blocked
-- while audit rows exist, which is intended: the trail outlives tenant data.
CREATE FUNCTION audit_log_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only' USING ERRCODE = '42501';
END
$$;

CREATE TRIGGER audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_block_mutation();

CREATE TRIGGER audit_log_no_truncate
  BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_block_mutation();

REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM PUBLIC;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM episode_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM episode_auth;

-- Replaces audit_append to accept an optional correlation id. A missing id gets a
-- fresh one. The actor and membership checks are unchanged from 0001.
DROP FUNCTION audit_append(text, uuid, text, text);

CREATE FUNCTION audit_append(p_token_hash text, p_org uuid, p_action text, p_target text, p_correlation_id uuid DEFAULT NULL)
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
  INSERT INTO audit_log (org_id, actor_user_id, action, target, correlation_id)
  VALUES (p_org, v_actor, p_action, p_target, COALESCE(p_correlation_id, gen_random_uuid()));
END
$$;

REVOKE EXECUTE ON FUNCTION audit_append(text, uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION audit_append(text, uuid, text, text, uuid) TO episode_app;
