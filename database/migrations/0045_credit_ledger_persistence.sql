-- Persistent credit ledger (EP-0904, EP-0905). Entries are append-only and idempotent. The database refuses a reservation or
-- an expiry larger than the pool's available balance, and a consume or release larger than the reservation still held, so the
-- invariants hold even if the application is wrong. Balances are derived from entries, never stored. Tenant data: RLS applies,
-- and writes go through a function that checks membership and role first.

CREATE TABLE credit_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  entry_type text NOT NULL CHECK (entry_type IN ('grant', 'reserve', 'consume', 'release', 'expire', 'refund', 'adjustment')),
  pool text NOT NULL CHECK (pool IN ('subscription', 'purchased')),
  amount bigint NOT NULL CHECK (amount <> 0),
  reservation_id uuid NULL,
  operation text NULL CHECK (operation IS NULL OR length(operation) BETWEEN 1 AND 120),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, idempotency_key),
  CHECK (entry_type = 'adjustment' OR amount > 0),
  CHECK (entry_type NOT IN ('reserve', 'consume', 'release') OR reservation_id IS NOT NULL)
);

CREATE INDEX credit_ledger_entries_org_pool_idx ON credit_ledger_entries (org_id, pool);
CREATE INDEX credit_ledger_entries_reservation_idx ON credit_ledger_entries (reservation_id) WHERE reservation_id IS NOT NULL;

ALTER TABLE credit_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_ledger_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY credit_ledger_entries_tenant ON credit_ledger_entries
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Append-only: no update and no delete, for anyone.
CREATE FUNCTION credit_ledger_entries_immutable() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'credit ledger entries are append-only' USING ERRCODE = '42501';
END
$$;

CREATE TRIGGER credit_ledger_entries_no_update
  BEFORE UPDATE OR DELETE ON credit_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION credit_ledger_entries_immutable();

-- Records one entry. Idempotent on (org, key): a repeated key returns the original entry id and writes nothing.
CREATE FUNCTION record_credit_entry(
  p_token_hash text,
  p_org uuid,
  p_type text,
  p_pool text,
  p_amount bigint,
  p_reservation uuid,
  p_operation text,
  p_key text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_existing uuid;
  v_available bigint;
  v_held bigint;
  v_id uuid;
BEGIN
  SELECT a.user_id, a.member_role INTO v_actor, v_role FROM campaign_actor(p_token_hash, p_org) a;
  IF v_actor IS NULL OR NOT campaign_role_can_write(v_role) THEN
    RAISE EXCEPTION 'not authorized to change credits' USING ERRCODE = '42501';
  END IF;

  SELECT e.id INTO v_existing FROM credit_ledger_entries e WHERE e.org_id = p_org AND e.idempotency_key = p_key;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  IF p_type NOT IN ('grant', 'reserve', 'consume', 'release', 'expire', 'refund', 'adjustment') THEN
    RAISE EXCEPTION 'unknown credit entry type' USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(sum(CASE
           WHEN e.entry_type IN ('grant', 'refund', 'adjustment', 'release') THEN e.amount
           WHEN e.entry_type IN ('reserve', 'expire') THEN -e.amount
           ELSE 0 END), 0)
    INTO v_available
  FROM credit_ledger_entries e
  WHERE e.org_id = p_org AND e.pool = p_pool;

  IF p_type IN ('reserve', 'expire') AND p_amount > v_available THEN
    RAISE EXCEPTION 'insufficient credits in the % pool', p_pool USING ERRCODE = 'P0003';
  END IF;

  IF p_type IN ('consume', 'release') THEN
    SELECT coalesce(sum(CASE
             WHEN e.entry_type = 'reserve' THEN e.amount
             WHEN e.entry_type IN ('consume', 'release') THEN -e.amount
             ELSE 0 END), 0)
      INTO v_held
    FROM credit_ledger_entries e
    WHERE e.org_id = p_org AND e.reservation_id = p_reservation;
    IF p_amount > v_held THEN
      RAISE EXCEPTION 'amount exceeds the reservation still held' USING ERRCODE = 'P0003';
    END IF;
  END IF;

  INSERT INTO credit_ledger_entries (org_id, entry_type, pool, amount, reservation_id, operation, idempotency_key)
  VALUES (p_org, p_type, p_pool, p_amount, p_reservation, p_operation, p_key)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

-- Available credits in one pool, for any member of the organization.
CREATE FUNCTION credit_available(p_token_hash text, p_org uuid, p_pool text) RETURNS bigint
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
    RAISE EXCEPTION 'not a member of this organization' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT coalesce(sum(CASE
             WHEN e.entry_type IN ('grant', 'refund', 'adjustment', 'release') THEN e.amount
             WHEN e.entry_type IN ('reserve', 'expire') THEN -e.amount
             ELSE 0 END), 0)::bigint
    FROM credit_ledger_entries e
    WHERE e.org_id = p_org AND e.pool = p_pool
  );
END
$$;

REVOKE EXECUTE ON FUNCTION credit_ledger_entries_immutable() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_credit_entry(text, uuid, text, text, bigint, uuid, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION credit_available(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION record_credit_entry(text, uuid, text, text, bigint, uuid, text, text) TO episode_app;
GRANT EXECUTE ON FUNCTION credit_available(text, uuid, text) TO episode_app;
GRANT SELECT, INSERT ON credit_ledger_entries TO episode_app;
