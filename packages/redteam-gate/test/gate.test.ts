import { describe, expect, it } from 'vitest';
import { evaluateFindings, type Finding } from '../src/gate.ts';

const now = new Date('2026-06-01T00:00:00Z');

function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: 'RT-0001',
    gate: 'G2-phase-1',
    severity: 'critical',
    status: 'open',
    owner: 'dev-team',
    exception: null,
    retest: null,
    ...overrides,
  };
}

describe('evaluateFindings', () => {
  it('blocks on a seeded open critical finding', () => {
    const result = evaluateFindings([finding()], now);
    expect(result.blocking.map((p) => p.id)).toEqual(['RT-0001']);
  });

  it('blocks on open high findings but not medium or low', () => {
    const result = evaluateFindings(
      [
        finding({ id: 'RT-0001', severity: 'high' }),
        finding({ id: 'RT-0002', severity: 'medium' }),
        finding({ id: 'RT-0003', severity: 'low' }),
      ],
      now,
    );
    expect(result.blocking.map((p) => p.id)).toEqual(['RT-0001']);
  });

  it('passes a finding closed by a passing retest from someone other than the owner', () => {
    const result = evaluateFindings(
      [finding({ status: 'closed', retest: { passed: true, by: 'red-team', date: '2026-05-30' } })],
      now,
    );
    expect(result).toEqual({ blocking: [], invalid: [] });
  });

  it('rejects closure without a passing retest or with a retest by the owner', () => {
    const result = evaluateFindings(
      [
        finding({ id: 'RT-0001', status: 'closed', retest: null }),
        finding({ id: 'RT-0002', status: 'closed', retest: { passed: true, by: 'dev-team', date: '2026-05-30' } }),
        finding({ id: 'RT-0003', status: 'closed', retest: { passed: false, by: 'red-team', date: '2026-05-30' } }),
      ],
      now,
    );
    expect(result.invalid.map((p) => p.id)).toEqual(['RT-0001', 'RT-0002', 'RT-0003']);
  });

  it('accepts a live exception approved by someone other than the owner', () => {
    const result = evaluateFindings(
      [
        finding({
          status: 'accepted_exception',
          exception: { approver: 'security-lead', reason: 'mitigated at edge', expires: '2026-09-01' },
        }),
      ],
      now,
    );
    expect(result).toEqual({ blocking: [], invalid: [] });
  });

  it('reopens an expired exception as blocking and rejects an exception self-approved by the owner', () => {
    const result = evaluateFindings(
      [
        finding({
          id: 'RT-0001',
          status: 'accepted_exception',
          exception: { approver: 'security-lead', reason: 'mitigated', expires: '2026-05-01' },
        }),
        finding({
          id: 'RT-0002',
          status: 'accepted_exception',
          exception: { approver: 'dev-team', reason: 'self', expires: '2026-09-01' },
        }),
      ],
      now,
    );
    expect(result.blocking.map((p) => p.id)).toEqual(['RT-0001']);
    expect(result.invalid.map((p) => p.id)).toEqual(['RT-0002']);
  });

  it('flags duplicate finding IDs', () => {
    const result = evaluateFindings([finding({ severity: 'low' }), finding({ severity: 'low' })], now);
    expect(result.invalid).toEqual([{ id: 'RT-0001', message: 'duplicate finding id' }]);
  });
});
