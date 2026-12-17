-- Account lockout after repeated failed logins. Keyed by normalized email, so it
-- also covers distributed guessing that rotates IP addresses. Lock state lives in
-- the database so every API process shares it (the in-process rate limiter does not).
-- Counters are written only through the functions below; no application role has
-- direct access to this table.
CREATE TABLE login_lockouts (
  email text PRIMARY KEY CHECK (length(email) <= 320),
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  locked_until timestamptz
);

-- Returns true while the email is locked. Uses the database clock.
CREATE FUNCTION auth_login_is_locked(p_email text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT l.locked_until > now() FROM login_lockouts l WHERE l.email = p_email),
    false
  );
$$;

-- Records one failed attempt. The tenth consecutive failure locks the email for 15
-- minutes and resets the counter, so a lock expiring starts a fresh count.
CREATE FUNCTION auth_login_record_failure(p_email text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO login_lockouts (email, failed_count)
  VALUES (p_email, 1)
  ON CONFLICT (email) DO UPDATE SET
    failed_count = CASE WHEN login_lockouts.failed_count + 1 >= 10 THEN 0
                        ELSE login_lockouts.failed_count + 1 END,
    locked_until = CASE WHEN login_lockouts.failed_count + 1 >= 10 THEN now() + interval '15 minutes'
                        ELSE login_lockouts.locked_until END;
$$;

-- Clears the counter after a successful login.
CREATE FUNCTION auth_login_clear_failures(p_email text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  DELETE FROM login_lockouts WHERE email = p_email;
$$;

REVOKE EXECUTE ON FUNCTION auth_login_is_locked(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_login_record_failure(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_login_clear_failures(text) FROM PUBLIC;

-- Only the login service role calls these, as part of its own login flow.
GRANT EXECUTE ON FUNCTION auth_login_is_locked(text) TO episode_auth;
GRANT EXECUTE ON FUNCTION auth_login_record_failure(text) TO episode_auth;
GRANT EXECUTE ON FUNCTION auth_login_clear_failures(text) TO episode_auth;
