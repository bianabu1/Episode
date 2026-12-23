-- Versioned terms acceptance (EP-0210). A person accepts a specific terms version once. The first
-- acceptance time is kept, and a new version needs its own acceptance. The table is person data with no
-- tenant column, so it has no RLS. The application role reaches it only through these functions.

CREATE TABLE terms_acceptances (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  terms_version text NOT NULL CHECK (length(terms_version) BETWEEN 1 AND 40),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, terms_version)
);

-- Records the caller's acceptance of one version. Repeating it keeps the original accepted_at.
CREATE FUNCTION accept_terms(p_token_hash text, p_version text)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
  v_at timestamptz;
BEGIN
  SELECT s.user_id INTO v_user
  FROM sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
  END IF;
  INSERT INTO terms_acceptances (user_id, terms_version) VALUES (v_user, p_version)
  ON CONFLICT (user_id, terms_version) DO NOTHING;
  SELECT t.accepted_at INTO v_at FROM terms_acceptances t WHERE t.user_id = v_user AND t.terms_version = p_version;
  RETURN v_at;
END
$$;

-- True when the caller has accepted this exact version.
CREATE FUNCTION terms_accepted(p_token_hash text, p_version text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM sessions s
    JOIN terms_acceptances t ON t.user_id = s.user_id
    WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
      AND t.terms_version = p_version
  );
$$;

REVOKE EXECUTE ON FUNCTION accept_terms(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION terms_accepted(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION accept_terms(text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION terms_accepted(text, text) TO episode_app;
