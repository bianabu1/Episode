-- The email worker functions are SECURITY DEFINER, so they bypass RLS for the owner role.
-- Require the org argument to match the org bound to the session by withTenantContext,
-- so one tenant's worker call cannot claim or record another tenant's deliveries.
-- CREATE OR REPLACE keeps the grants made in 0013.

CREATE OR REPLACE FUNCTION claim_email_deliveries(p_org uuid, p_limit int)
RETURNS TABLE (delivery_id uuid, recipient_email text, kind text, asset_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM NULLIF(current_setting('app.org_id', true), '')::uuid THEN
    RAISE EXCEPTION 'worker org does not match session org' USING ERRCODE = '42501';
  END IF;

  UPDATE notification_deliveries d
  SET status = 'failed', last_error = 'Email could not be delivered.', claimed_at = NULL, updated_at = now()
  WHERE d.org_id = p_org AND d.status = 'sending' AND d.attempts >= 5
    AND d.claimed_at < now() - interval '5 minutes';

  RETURN QUERY
    WITH claimed AS (
      UPDATE notification_deliveries d
      SET status = 'sending', attempts = d.attempts + 1, claimed_at = now(), updated_at = now()
      WHERE d.id IN (
        SELECT q.id FROM notification_deliveries q
        WHERE q.org_id = p_org AND q.channel = 'email' AND q.attempts < 5
          AND (q.status = 'queued' OR (q.status = 'sending' AND q.claimed_at < now() - interval '5 minutes'))
        ORDER BY q.created_at
        LIMIT LEAST(GREATEST(COALESCE(p_limit, 10), 1), 50)
        FOR UPDATE SKIP LOCKED
      )
      AND d.org_id = p_org
      RETURNING d.id, d.notification_id, d.recipient_user_id
    )
    SELECT c.id, u.email::text, n.kind, n.asset_id
    FROM claimed c
    JOIN users u ON u.id = c.recipient_user_id
    JOIN notifications n ON n.id = c.notification_id;
END
$$;

CREATE OR REPLACE FUNCTION record_delivery_result(p_org uuid, p_delivery uuid, p_sent boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM NULLIF(current_setting('app.org_id', true), '')::uuid THEN
    RAISE EXCEPTION 'worker org does not match session org' USING ERRCODE = '42501';
  END IF;

  UPDATE notification_deliveries d
  SET status = CASE
        WHEN p_sent THEN 'sent'
        WHEN d.attempts >= 5 THEN 'failed'
        ELSE 'queued'
      END,
      last_error = CASE WHEN p_sent THEN NULL ELSE 'Email could not be delivered.' END,
      claimed_at = NULL,
      updated_at = now()
  WHERE d.id = p_delivery AND d.org_id = p_org AND d.status = 'sending'
  RETURNING d.status INTO v_status;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'delivery not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_status;
END
$$;
