import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FallbackRecord } from '../src/providers/fallback-chain.ts';
import { recordRoutingDecision, toRoutingRecord } from '../src/providers/routing-decisions.ts';
import type { RoutingDecision } from '../src/providers/routing.ts';

const chosen = { providerId: 'a', modelId: 'm', priceVersion: 'p1', score: 0.9 };
const selectedDecision: RoutingDecision = {
  chosen,
  candidates: [{ modelKey: 'b/m', eligible: false, reason: 'missing_capability' }],
  reason: 'highest score',
  policyVersion: 'routing-v1',
};

function fallbackRecord(overrides: Partial<FallbackRecord>): FallbackRecord {
  return {
    originalProvider: 'a/m',
    finalProvider: 'b/m',
    fallbackProvider: 'b/m',
    fallbackCount: 1,
    reason: 'unavailable',
    retryCount: 0,
    extraCostUsdCents: 10,
    skipped: [],
    result: { status: 'succeeded', jobId: 'j-1', providerId: 'b', modelId: 'm' },
    ...overrides,
  } as FallbackRecord;
}

describe('routing decision records', () => {
  it('refuses a decision with no policy version, so every record can be traced to a policy', () => {
    expect(() => toRoutingRecord({ ...selectedDecision, policyVersion: null })).toThrow(/policy version/);
  });

  it('records a no-eligible decision with its stop reason', () => {
    const record = toRoutingRecord({ ...selectedDecision, chosen: null });
    expect(record).toMatchObject({ outcome: 'no_eligible_provider', selectedModel: null, stop: 'no_eligible_provider' });
  });

  it('records a selection with no fallback as selected', () => {
    expect(toRoutingRecord(selectedDecision)).toMatchObject({
      outcome: 'selected',
      selectedModel: 'a/m',
      finalModel: 'a/m',
      fallbackCount: 0,
      stop: null,
    });
  });

  it('keeps the fallback count and the final provider after a successful fallback', () => {
    const record = toRoutingRecord(selectedDecision, fallbackRecord({ fallbackCount: 2 }));
    expect(record).toMatchObject({ outcome: 'succeeded', finalModel: 'b/m', fallbackCount: 2, stop: null });
  });

  it('records the stop reason when the chain fails', () => {
    const record = toRoutingRecord(
      selectedDecision,
      fallbackRecord({ result: { status: 'failed', stop: 'providers_exhausted' } }),
    );
    expect(record).toMatchObject({ outcome: 'failed', stop: 'providers_exhausted', finalModel: 'b/m' });
  });
});

describe('routing decision storage', () => {
  let db: PGlite;
  let ownerToken: string;
  let viewerToken: string;
  let orgId: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('org-r', 'R') RETURNING id")).rows[0]!.id;
    const owner = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('owner-r@example.com', 'x') RETURNING id")).rows[0]!.id;
    const viewer = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('viewer-r@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'client_viewer')",
      [orgId, owner, viewer],
    );
    ownerToken = await tokenFor(owner);
    viewerToken = await tokenFor(viewer);
  });

  it('stores the decision with its policy version, final model and fallback count', async () => {
    const id = await recordRoutingDecision(db, {
      tokenHash: ownerToken,
      orgId,
      jobKey: 'job-1',
      taskType: 'video',
      routing: selectedDecision,
      fallback: fallbackRecord({ fallbackCount: 2 }),
    });

    const { rows } = await db.query<{ policy_version: string; outcome: string; final_model: string; fallback_count: number; detail: { candidates: unknown[] } }>(
      'SELECT policy_version, outcome, final_model, fallback_count, detail FROM provider_routing_decisions WHERE id = $1',
      [id],
    );
    expect(rows[0]).toMatchObject({ policy_version: 'routing-v1', outcome: 'succeeded', final_model: 'b/m', fallback_count: 2 });
    expect(rows[0]!.detail.candidates).toHaveLength(1);
  });

  it('refuses a write from a role that cannot write campaigns', async () => {
    await expect(
      recordRoutingDecision(db, { tokenHash: viewerToken, orgId, jobKey: 'job-2', taskType: 'video', routing: selectedDecision }),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
