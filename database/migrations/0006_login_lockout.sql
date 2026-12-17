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

-- Reserves one login attempt for the email before its password is checked. Returns
-- false while the email is locked. Every other call counts as an attempt, so ten
-- attempts within a 15-minute window lock the email for 15 minutes. Counting before
-- verification means concurrent guesses cannot slip past the threshold. Rows idle
-- for a day are pruned here, so unknown emails probed once cannot grow the table
-- without bound.
CREATE FUNCTION auth_login_reserve(p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count integer;
  v_start timestamptz;
  v_locked timestamptz;
BEGIN
  DELETE FROM login_lockouts WHERE window_start < now() - interval '1 day';

  -- Lock the row for the rest of this call. The loop covers a row that a concurrent
  -- prune removed between the insert and the select.
  LOOP
    SELECT l.failed_count, l.window_start, l.locked_until INTO v_count, v_start, v_locked
    FROM login_lockouts l WHERE l.email = p_email FOR UPDATE;
    EXIT WHEN FOUND;
    INSERT INTO login_lockouts (email) VALUES (p_email) ON CONFLICT (email) DO NOTHING;
  END LOOP;

  IF v_locked IS NOT NULL AND v_locked > now() THEN
    RETURN false;
  END IF;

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
  RETURN true;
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

REVOKE EXECUTE ON FUNCTION auth_login_reserve(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_login_clear_failures(text) FROM PUBLIC;

-- Only the login service role calls these, as part of its own login flow.
GRANT EXECUTE ON FUNCTION auth_login_reserve(text) TO episode_auth;
GRANT EXECUTE ON FUNCTION auth_login_clear_failures(text) TO episode_auth;
