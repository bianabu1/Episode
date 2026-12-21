import { describe, expect, it } from 'vitest';
import {
  UnknownProviderOutcomeError,
  createInMemoryUsageRecords,
  runBillable,
  summarizeUsage,
  type UsageRequest,
} from '../src/providers/usage-records.ts';

const request = (overrides: Partial<UsageRequest> = {}): UsageRequest => ({
  orgId: 'org-1',
  taskId: 'task-1',
  jobId: 'job-1',
  attempt: 1,
  provider: 'fake',
  model: 'fake-text',
  quantity: 1200,
  unit: 'token',
  priceVersion: '2025-01',
  estimatedMicros: 5000,
  creditHoldId: 'hold-1',
  ...overrides,
});

describe('runBillable', () => {
  it('writes a pending estimate record before the billable call starts', async () => {
    const port = createInMemoryUsageRecords();
    let seenDuringCall: string | undefined;

    await runBillable(port, request(), async () => {
      seenDuringCall = port.listForJob('job-1')[0]?.outcome;
      return { value: 'ok' };
    });

    expect(seenDuringCall).toBe('pending');
  });

  it('settles with the provider actual and marks the record as actual', async () => {
    const port = createInMemoryUsageRecords();
    await runBillable(port, request(), async () => ({ value: 'ok', actualMicros: 4200, creditsCharged: 3 }));

    const [record] = port.listForJob('job-1');
    expect(record).toMatchObject({ outcome: 'succeeded', amountKind: 'actual', actualMicros: 4200, creditsCharged: 3 });
    expect(record?.estimatedMicros).toBe(5000);
  });

  it('keeps the record as an estimate when the provider reports no actual', async () => {
    const port = createInMemoryUsageRecords();
    await runBillable(port, request(), async () => ({ value: 'ok' }));

    expect(port.listForJob('job-1')[0]).toMatchObject({ outcome: 'succeeded', amountKind: 'estimate', actualMicros: null });
  });

  it('does not settle a successful call as failed when its actual cost is invalid', async () => {
    const port = createInMemoryUsageRecords();

    await expect(
      runBillable(port, request(), async () => ({ value: 'ok', actualMicros: 1.5 })),
    ).rejects.toThrow(RangeError);
    expect(port.listForJob('job-1')[0]?.outcome).toBe('unknown');
  });

  it('settles a plain failure as failed and rethrows the original error', async () => {
    const port = createInMemoryUsageRecords();
    const boom = new Error('provider rejected request');

    await expect(runBillable(port, request(), async () => Promise.reject(boom))).rejects.toBe(boom);
    expect(port.listForJob('job-1')[0]?.outcome).toBe('failed');
  });

  it('settles a timeout after submission as unknown, not failed', async () => {
    const port = createInMemoryUsageRecords();
    await expect(
      runBillable(port, request(), async () => Promise.reject(new UnknownProviderOutcomeError('timeout after submit'))),
    ).rejects.toThrow('timeout after submit');

    expect(port.listForJob('job-1')[0]?.outcome).toBe('unknown');
  });
});

describe('usage port validation', () => {
  it('rejects a second settlement of the same record', () => {
    const port = createInMemoryUsageRecords();
    const id = port.record(request());
    port.settle(id, { outcome: 'succeeded' });

    expect(() => port.settle(id, { outcome: 'failed' })).toThrow('already succeeded');
  });

  it.each([
    ['negative estimate', { estimatedMicros: -1 }],
    ['fractional estimate', { estimatedMicros: 1.5 }],
    ['zero attempt', { attempt: 0 }],
    ['missing provider', { provider: ' ' }],
    ['NaN quantity', { quantity: Number.NaN }],
  ])('rejects a record with %s', (_label, overrides) => {
    expect(() => createInMemoryUsageRecords().record(request(overrides))).toThrow(RangeError);
  });

  it('rejects an adjustment that would make the net actual negative', () => {
    const port = createInMemoryUsageRecords();
    const id = port.record(request());

    expect(() => port.settle(id, { outcome: 'succeeded', actualMicros: 100, adjustmentMicros: -101 })).toThrow(RangeError);
  });
});

describe('summarizeUsage', () => {
  it('keeps estimates and actuals apart and counts retry cost and unsettled records', () => {
    const port = createInMemoryUsageRecords();
    const first = port.record(request({ attempt: 1, estimatedMicros: 1000 }));
    port.settle(first, { outcome: 'failed', actualMicros: 800 });
    const retry = port.record(request({ attempt: 2, estimatedMicros: 1000 }));
    port.settle(retry, { outcome: 'succeeded', actualMicros: 600, adjustmentMicros: -100, creditsCharged: 2 });
    port.record(request({ attempt: 3, estimatedMicros: 1000 }));

    const summary = summarizeUsage(port.listForJob('job-1'));

    expect(summary).toEqual({
      recordCount: 3,
      unsettledCount: 1,
      estimatedMicros: 3000,
      actualMicros: 1300,
      retryMicros: 500 + 1000,
      creditsCharged: 2,
    });
  });
});

describe('cost event fields (EP-0409)', () => {
  it('rejects a request without a credit hold link', async () => {
    const port = createInMemoryUsageRecords();
    const { creditHoldId: _omit, ...withoutHold } = request();

    expect(() => port.record(withoutHold as UsageRequest)).toThrow(RangeError);
  });

  it.each(['2025/01/01', '2025-02-31', '2025-13-01'])('rejects a malformed or impossible exchange-rate date %s', (date) => {
    const port = createInMemoryUsageRecords();

    expect(() => port.record(request({ exchangeRateDate: date }))).toThrow(RangeError);
  });

  it('rejects a summary whose total is not a safe integer', () => {
    const port = createInMemoryUsageRecords();
    port.record(request({ estimatedMicros: Number.MAX_SAFE_INTEGER }));
    port.record(request({ attempt: 2, estimatedMicros: 10 }));

    expect(() => summarizeUsage(port.listForJob('job-1'))).toThrow(RangeError);
  });

  it('defaults attribution to estimated and switches to provider_reported on actual settle', async () => {
    const port = createInMemoryUsageRecords();
    const id = port.record(request({ exchangeRateDate: '2025-01-01' }));
    expect(port.listForJob('job-1')[0]).toMatchObject({
      attributionMethod: 'estimated',
      exchangeRateDate: '2025-01-01',
    });

    await port.settle(id, { outcome: 'succeeded', actualMicros: 4200 });
    expect(port.listForJob('job-1')[0]).toMatchObject({ attributionMethod: 'provider_reported' });
  });
});
