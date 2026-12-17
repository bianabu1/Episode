-- Account lockout after repeated failed logins. Keyed by normalized email, so it
-- also covers distributed guessing that rotates IP addresses. Lock state lives in
-- the database so every API process shares it (the in-process rate limiter does not).
-- Counters are written only through the functions below; no application role has
-- direct access to this table.
CREATE TABLE login_lockouts (
  email text PRIMARY KEY CHECK (length(email) <= 320),
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  window_start timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz
);

CREATE INDEX login_lockouts_window_start_idx ON login_lockouts (window_start);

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

-- Records one failed attempt. Ten failures within a 15-minute window lock the email
-- for 15 minutes. Rows idle for a day are pruned here, so unknown emails that are
-- probed once cannot grow the table without bound. The row lock serializes
-- concurrent failures so none are lost.
CREATE FUNCTION auth_login_record_failure(p_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count integer;
  v_start timestamptz;
BEGIN
  DELETE FROM login_lockouts WHERE window_start < now() - interval '1 day';

  INSERT INTO login_lockouts (email) VALUES (p_email) ON CONFLICT (email) DO NOTHING;

  SELECT l.failed_count, l.window_start INTO v_count, v_start
  FROM login_lockouts l WHERE l.email = p_email FOR UPDATE;

  IF v_start < now() - interval '15 minutes' THEN
    v_count := 0;
    v_start := now();
  END IF;
  v_count := v_count + 1;

  IF v_count >= 10 THEN
    UPDATE login_lockouts
    SET failed_count = 0, window_start = now(), locked_until = now() + interval '15 minutes'
    WHERE email = p_email;
  ELSE
    UPDATE login_lockouts SET failed_count = v_count, window_start = v_start WHERE email = p_email;
  END IF;
END;
$$;

-- Clears the counter and any lock after a successful login.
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
