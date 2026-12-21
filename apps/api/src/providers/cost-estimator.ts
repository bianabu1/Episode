// Cost Estimator (EP-0410). Produces a low, expected and high cost range for a planned operation
// from its unit price and observed retry and failure rates. Money is integer micro-USD. Estimates
// are never written into actual totals; accuracy against the first run is tracked separately per
// provider, model and content type.

export interface ObservedRates {
  attempts: number;
  retries: number;
  failures: number;
}

export interface FallbackRates {
  retryRate: number;
  failureRate: number;
}

export interface EstimateRequest {
  provider: string;
  model: string;
  contentType: string;
  quantity: number;
  unitPriceMicros: number;
  observed: ObservedRates | null;
}

export interface CostEstimate {
  lowMicros: number;
  expectedMicros: number;
  highMicros: number;
  confidence: number;
  basis: 'history' | 'fallback';
}

export interface AccuracyKey {
  provider: string;
  model: string;
  contentType: string;
}

export interface AccuracySummary {
  samples: number;
  meanSignedErrorMicros: number;
  // Null until at least one sample has a non-zero estimate.
  meanAbsPctError: number | null;
}

export interface EstimateAccuracyLog {
  record(key: AccuracyKey, estimatedMicros: number, actualMicros: number): void;
  summarize(key: AccuracyKey): AccuracySummary;
}

// Sample count at which history confidence reaches 0.5.
const CONFIDENCE_HALF_SAMPLES = 20;

export function estimateCost(request: EstimateRequest, fallback: FallbackRates): CostEstimate {
  assertNonNegative('quantity', request.quantity);
  assertNonNegative('unitPriceMicros', request.unitPriceMicros);
  assertRate('fallback.retryRate', fallback.retryRate);
  assertRate('fallback.failureRate', fallback.failureRate);

  const observed = request.observed;
  let retryRate = fallback.retryRate;
  let failureRate = fallback.failureRate;
  let confidence = 0;
  let basis: CostEstimate['basis'] = 'fallback';

  if (observed !== null) {
    assertObserved(observed);
    if (observed.attempts > 0) {
      retryRate = observed.retries / observed.attempts;
      failureRate = observed.failures / observed.attempts;
      confidence = observed.attempts / (observed.attempts + CONFIDENCE_HALF_SAMPLES);
      basis = 'history';
    }
  }

  const baseMicros = toSafeMicros(Math.ceil(request.quantity * request.unitPriceMicros));
  return {
    lowMicros: baseMicros,
    expectedMicros: toSafeMicros(Math.ceil(baseMicros * (1 + retryRate))),
    highMicros: toSafeMicros(Math.ceil(baseMicros * (1 + retryRate + failureRate))),
    confidence,
    basis,
  };
}

export function createEstimateAccuracyLog(): EstimateAccuracyLog {
  const entries = new Map<string, MutableAccuracy>();

  return {
    record(key, estimatedMicros, actualMicros) {
      assertNonNegative('estimatedMicros', estimatedMicros);
      assertNonNegative('actualMicros', actualMicros);
      const id = accuracyKeyId(key);
      const current = entries.get(id) ?? { samples: 0, signedSum: 0, absPctSum: 0, pctSamples: 0 };
      const signed = actualMicros - estimatedMicros;
      // Compute every next value before writing, so a failed check leaves the entry unchanged.
      const next: MutableAccuracy = {
        samples: current.samples + 1,
        signedSum: toSafeMicros(current.signedSum + signed),
        absPctSum: current.absPctSum,
        pctSamples: current.pctSamples,
      };
      if (estimatedMicros > 0) {
        next.absPctSum += Math.abs(signed) / estimatedMicros;
        next.pctSamples += 1;
      }
      entries.set(id, next);
    },
    summarize(key) {
      const entry = entries.get(accuracyKeyId(key));
      if (!entry) {
        return { samples: 0, meanSignedErrorMicros: 0, meanAbsPctError: null };
      }
      return {
        samples: entry.samples,
        meanSignedErrorMicros: entry.signedSum / entry.samples,
        meanAbsPctError: entry.pctSamples === 0 ? null : entry.absPctSum / entry.pctSamples,
      };
    },
  };
}

interface MutableAccuracy {
  samples: number;
  signedSum: number;
  absPctSum: number;
  pctSamples: number;
}

// JSON encoding keeps keys distinct even when a field contains the separator character.
function accuracyKeyId(key: AccuracyKey): string {
  return JSON.stringify([key.provider, key.model, key.contentType]);
}

function assertNonNegative(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
}

function assertRate(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`${name} must be between 0 and 1`);
  }
}

function assertObserved(observed: ObservedRates): void {
  const counts = [observed.attempts, observed.retries, observed.failures];
  if (!counts.every((count) => Number.isSafeInteger(count) && count >= 0)) {
    throw new RangeError('observed counts must be non-negative safe integers');
  }
  if (observed.retries > observed.attempts || observed.failures > observed.attempts) {
    throw new RangeError('observed retries and failures cannot exceed attempts');
  }
}

function toSafeMicros(value: number): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('estimated amount is not a safe integer number of micro-USD');
  }
  return value;
}
