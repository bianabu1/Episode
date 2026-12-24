import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// Billing persistence: subscription events are idempotent and immutable; only owners set budget guards; a failure class without a
// decided rule cannot be settled; reconciliation counts matches and mismatches for a period.

describe('billing persistence (EP-0903, EP-0910, EP-0415, EP-0911, EP-0906)', () => {
  let db: PGlite;
  let org: string;
  let owner: string;
  let viewer: string;
  let ownerToken: string;
  let viewerToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('bill-a', 'A') RETURNING id")).rows[0]!.id;
    owner = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('bill-owner@example.com', 'x') RETURNING id")).rows[0]!.id;
    viewer = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('bill-viewer@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'client_viewer')", [org, owner, viewer]);
    ownerToken = await tokenFor(owner);
    viewerToken = await tokenFor(viewer);
  });

  it('applies a subscription event once, and refuses to change it afterwards', async () => {
    const first = await db.query<{ record_subscription_event: boolean }>(
      "SELECT record_subscription_event($1, $2, 'evt-1', 'subscribed', 'pro', NULL, '2026-06-01T00:00:00Z'::timestamptz) AS record_subscription_event",
      [ownerToken, org],
    );
    const again = await db.query<{ record_subscription_event: boolean }>(
      "SELECT record_subscription_event($1, $2, 'evt-1', 'subscribed', 'pro', NULL, '2026-06-01T00:00:00Z'::timestamptz) AS record_subscription_event",
      [ownerToken, org],
    );
    expect([first.rows[0]!.record_subscription_event, again.rows[0]!.record_subscription_event]).toEqual([true, false]);
    await expect(db.query("UPDATE subscription_events SET plan = 'free'")).rejects.toMatchObject({ code: '42501' });
  });

  it('refuses a subscription event from a viewer, and a plan event without a plan', async () => {
    await expect(
      db.query("SELECT record_subscription_event($1, $2, 'v-1', 'subscribed', 'pro', NULL, now())", [viewerToken, org]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      db.query("SELECT record_subscription_event($1, $2, 'o-2', 'subscribed', NULL, NULL, now())", [ownerToken, org]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('only owners set a budget guard, and a block verdict wins over a warn', async () => {
    await expect(db.query("SELECT set_budget_guard($1, $2, 'episode', 'ep-1', 300, 'block')", [viewerToken, org])).rejects.toMatchObject({ code: '42501' });
    await db.query("SELECT set_budget_guard($1, $2, 'episode', 'ep-1', 300, 'require_approval')", [ownerToken, org]);
    await db.query("SELECT set_budget_guard($1, $2, 'episode', 'ep-1', 300, 'block')", [ownerToken, org]);
    const verdict = await db.query<{ budget_verdict: string }>("SELECT budget_verdict($1, $2, 'episode', 'ep-1', 500) AS budget_verdict", [ownerToken, org]);
    expect(verdict.rows[0]!.budget_verdict).toBe('block');
    const under = await db.query<{ budget_verdict: string }>("SELECT budget_verdict($1, $2, 'episode', 'ep-1', 200) AS budget_verdict", [ownerToken, org]);
    expect(under.rows[0]!.budget_verdict).toBe('allow');
  });

  it('settles a decided failure class, and refuses a class with no decided rule', async () => {
    const id = await db.query<{ record_failure_settlement: string }>(
      "SELECT record_failure_settlement($1, $2, 'job-1', 'provider', 'p', 'm', 'short_form_video', 40, 30) AS record_failure_settlement",
      [ownerToken, org],
    );
    expect(id.rows[0]!.record_failure_settlement).toBeDefined();
    const rows = await db.query<{ charged_credits: string; released_credits: string; unrecovered_credits: string }>(
      'SELECT charged_credits::int, released_credits::int, unrecovered_credits::int FROM failure_settlements',
    );
    expect(rows.rows[0]).toEqual({ charged_credits: 0, released_credits: 40, unrecovered_credits: 30 });
    await expect(
      db.query("SELECT record_failure_settlement($1, $2, 'job-2', 'invalid_input', 'p', 'm', 'x', 40, 0)", [ownerToken, org]),
    ).rejects.toMatchObject({ code: '22023' });
    await expect(db.query('UPDATE failure_settlements SET charged_credits = 40')).rejects.toMatchObject({ code: '42501' });
  });

  it('counts matched and unmatched finalized costs for a period, and holds month-end on any mismatch', async () => {
    await db.query("INSERT INTO cost_records (org_id, job_id, provider, period, amount_cents, kind) VALUES ($1, 'j1', 'p', '2026-06', 500, 'finalized'), ($1, 'j2', 'p', '2026-06', 300, 'finalized'), ($1, 'j3', 'p', '2026-06', 900, 'estimate')", [org]);
    await db.query("INSERT INTO provider_usage_lines (org_id, job_id, provider, period, amount_cents) VALUES ($1, 'j1', 'p', '2026-06', 500)", [org]);
    const result = await db.query<{ matched: string; unmatched: string; publishable: boolean }>('SELECT matched::int, unmatched::int, publishable FROM reconcile_period($1, $2, $3)', [ownerToken, org, '2026-06']);
    expect(result.rows[0]).toEqual({ matched: 1, unmatched: 1, publishable: false });
  });
});
