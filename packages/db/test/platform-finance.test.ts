import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0907: platform finance reads figures across organizations for platform owners and administrators only. Support cannot read it.

describe('platform finance reads (EP-0907)', () => {
  let db: PGlite;
  let ownerToken: string;
  let supportToken: string;

  const platformSession = async (email: string, role: string) => {
    const identity = (await db.query<{ id: string }>('INSERT INTO platform_identities (email, role) VALUES ($1, $2) RETURNING id', [email, role])).rows[0]!.id;
    const token = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [token, identity]);
    return token;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    const orgA = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('fin-a', 'A') RETURNING id")).rows[0]!.id;
    const orgB = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('fin-b', 'B') RETURNING id")).rows[0]!.id;
    // Org A: one matched job and one job with no usage line. Org B: one job whose usage line disagrees.
    await db.query(
      "INSERT INTO cost_records (org_id, job_id, provider, period, amount_cents, kind) VALUES ($1, 'j1', 'p1', '2026-11', 100, 'finalized'), ($1, 'j2', 'p1', '2026-11', 50, 'finalized'), ($1, 'j3', 'p1', '2026-11', 20, 'estimate')",
      [orgA],
    );
    await db.query("INSERT INTO provider_usage_lines (org_id, job_id, provider, period, amount_cents) VALUES ($1, 'j1', 'p1', '2026-11', 100)", [orgA]);
    await db.query("INSERT INTO cost_records (org_id, job_id, provider, period, amount_cents, kind) VALUES ($1, 'j4', 'p2', '2026-11', 70, 'finalized')", [orgB]);
    await db.query("INSERT INTO provider_usage_lines (org_id, job_id, provider, period, amount_cents) VALUES ($1, 'j4', 'p2', '2026-11', 65)", [orgB]);
    await db.query(
      "INSERT INTO failure_settlements (org_id, job_id, failure_class, provider, model, content_type, reserved_credits, actual_credits, charged_credits, released_credits, unrecovered_credits, at) VALUES ($1, 'f1', 'customer_requested', 'p1', 'm1', 'video', 40, 30, 30, 10, 0, '2026-11-05'), ($1, 'f2', 'customer_requested', 'p1', 'm1', 'video', 40, 60, 40, 0, 20, '2026-11-09')",
      [orgA],
    );
    ownerToken = await platformSession('finance-owner@episode.test', 'platform_owner');
    supportToken = await platformSession('finance-support@episode.test', 'platform_support');
  });

  it('gives a platform owner the totals across organizations, with the unmatched records and export lines', async () => {
    const totals = await db.query<{ finalized_cents: number; unmatched_records: number; unmatched_export_lines: number }>(
      'SELECT finalized_cents::int, unmatched_records::int, unmatched_export_lines::int FROM platform_finance_totals($1, $2)',
      [ownerToken, '2026-11'],
    );
    // Finalized: 100 + 50 + 70 = 220. Unmatched records: j2 (no usage line) and j4 (amount differs). Export lines with no record: none.
    expect(totals.rows[0]).toEqual({ finalized_cents: 220, unmatched_records: 2, unmatched_export_lines: 0 });
  });

  it('gives the unrecovered failure cost grouped by provider, model and content type, only for the period', async () => {
    const rows = await db.query<{ provider: string; model: string; content_type: string; unrecovered_credits: number }>(
      'SELECT provider, model, content_type, unrecovered_credits::int FROM platform_failure_costs($1, $2)',
      [ownerToken, '2026-11'],
    );
    expect(rows.rows).toEqual([{ provider: 'p1', model: 'm1', content_type: 'video', unrecovered_credits: 20 }]);
  });

  it('refuses platform support, and a period that is not YYYY-MM', async () => {
    await expect(db.query('SELECT * FROM platform_finance_totals($1, $2)', [supportToken, '2026-11'])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT * FROM platform_failure_costs($1, $2)', [supportToken, '2026-11'])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT * FROM platform_finance_totals($1, $2)', [ownerToken, '2026/11'])).rejects.toMatchObject({ code: '22023' });
  });
});
