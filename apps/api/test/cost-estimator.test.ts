import { describe, expect, it } from 'vitest';
import {
  createEstimateAccuracyLog,
  estimateCost,
  type EstimateRequest,
} from '../src/providers/cost-estimator.ts';

const FALLBACK = { retryRate: 0.2, failureRate: 0.1 };

function request(overrides: Partial<EstimateRequest> = {}): EstimateRequest {
  return {
    provider: 'llm-a',
    model: 'model-1',
    contentType: 'text',
    quantity: 1000,
    unitPriceMicros: 50,
    observed: null,
    ...overrides,
  };
}

describe('estimateCost', () => {
  it('uses fallback rates with zero confidence when there is no history', () => {
    const estimate = estimateCost(request(), FALLBACK);
    expect(estimate).toEqual({
      lowMicros: 50000,
      expectedMicros: 60000,
      highMicros: 65000,
      confidence: 0,
      basis: 'fallback',
    });
  });

  it('derives retry and failure rates from observed history', () => {
    const estimate = estimateCost(
      request({ observed: { attempts: 100, retries: 50, failures: 10 } }),
      FALLBACK,
    );
    expect(estimate.expectedMicros).toBe(75000);
    expect(estimate.highMicros).toBe(80000);
    expect(estimate.basis).toBe('history');
    expect(estimate.confidence).toBeCloseTo(100 / 120);
  });

  it('keeps zero-attempt history on the fallback basis', () => {
    const estimate = estimateCost(
      request({ observed: { attempts: 0, retries: 0, failures: 0 } }),
      FALLBACK,
    );
    expect(estimate.basis).toBe('fallback');
    expect(estimate.confidence).toBe(0);
  });

  it('rounds up fractional micro-USD so the estimate never undershoots', () => {
    const estimate = estimateCost(request({ quantity: 3, unitPriceMicros: 1 }), {
      retryRate: 0.5,
      failureRate: 0,
    });
    expect(estimate.lowMicros).toBe(3);
    expect(estimate.expectedMicros).toBe(5);
  });

  it.each([
    ['negative quantity', { quantity: -1 }],
    ['infinite unit price', { unitPriceMicros: Number.POSITIVE_INFINITY }],
    ['non-integer retry counts', { observed: { attempts: 10, retries: 1.5, failures: 0 } }],
    ['retries above attempts', { observed: { attempts: 2, retries: 3, failures: 0 } }],
  ])('rejects %s', (_label, overrides) => {
    expect(() => estimateCost(request(overrides), FALLBACK)).toThrow(RangeError);
  });

  it('rejects fallback rates outside 0 to 1', () => {
    expect(() => estimateCost(request(), { retryRate: 1.5, failureRate: 0 })).toThrow(RangeError);
  });

  it('throws when an amount would exceed the safe integer range', () => {
    expect(() =>
      estimateCost(request({ quantity: Number.MAX_SAFE_INTEGER, unitPriceMicros: 2 }), FALLBACK),
    ).toThrow(RangeError);
  });
});

describe('createEstimateAccuracyLog', () => {
  const key = { provider: 'llm-a', model: 'model-1', contentType: 'text' };

  it('reports no samples for an unseen key', () => {
    expect(createEstimateAccuracyLog().summarize(key)).toEqual({
      samples: 0,
      meanSignedErrorMicros: 0,
      meanAbsPctError: null,
    });
  });

  it('records signed and percentage error per provider, model and content type', () => {
    const log = createEstimateAccuracyLog();
    log.record(key, 1000, 1200);
    log.record(key, 1000, 800);
    const summary = log.summarize(key);
    expect(summary.samples).toBe(2);
    expect(summary.meanSignedErrorMicros).toBe(0);
    expect(summary.meanAbsPctError).toBeCloseTo(0.2);
  });

  it('keeps keys separate even when a field contains the separator character', () => {
    const log = createEstimateAccuracyLog();
    log.record({ provider: 'a|b', model: 'c', contentType: 'text' }, 100, 100);
    expect(log.summarize({ provider: 'a', model: 'b|c', contentType: 'text' }).samples).toBe(0);
  });

  it('leaves percentage error null when every estimate was zero', () => {
    const log = createEstimateAccuracyLog();
    log.record(key, 0, 500);
    expect(log.summarize(key).meanAbsPctError).toBeNull();
  });

  it('does not count a rejected sample on an existing key', () => {
    const log = createEstimateAccuracyLog();
    log.record(key, 1000, 1200);
    expect(() => log.record(key, 1000, 1000.5)).toThrow(RangeError);
    const summary = log.summarize(key);
    expect(summary.samples).toBe(1);
    expect(summary.meanSignedErrorMicros).toBe(200);
    expect(summary.meanAbsPctError).toBeCloseTo(0.2);
  });
});
