-- Durable webhook event dedupe (EP-0407, boundary review gap G1). A replayed provider event id
-- must not apply twice, even when the replay reaches a different API instance or follows a restart.
-- The table has no direct grants for episode_app; the claim and release functions are the only
-- way in, matching the other migrations. Provider events are not tenant data, so there is no RLS.

CREATE TABLE provider_webhook_events (
  event_id text PRIMARY KEY CHECK (length(event_id) BETWEEN 1 AND 200),
  job_id text NOT NULL CHECK (length(job_id) BETWEEN 1 AND 200),
  received_at timestamptz NOT NULL DEFAULT now()
);

-- Returns true only for the first claim of an event id. Concurrent claims are resolved by the
-- primary key, so exactly one caller wins.
CREATE OR REPLACE FUNCTION claim_webhook_event(p_event_id text, p_job_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO provider_webhook_events (event_id, job_id)
  VALUES (p_event_id, p_job_id)
  ON CONFLICT (event_id) DO NOTHING;
  RETURN FOUND;
END;
$$;

-- Frees a claim when the event could not be applied, so a later delivery can still succeed.
-- Only the claimant's own row is removed.
CREATE OR REPLACE FUNCTION release_webhook_event(p_event_id text, p_job_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM provider_webhook_events
  WHERE event_id = p_event_id AND job_id = p_job_id;
END;
$$;

GRANT EXECUTE ON FUNCTION claim_webhook_event(text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION release_webhook_event(text, text) TO episode_app;
