// Usage and cost records (EP-0405, extended by EP-0409). Every billable provider call writes a
// record before it runs and settles it afterwards. Money is integer micro-USD. Estimates and
// provider-reported actuals are stored in separate fields so a reader can always tell them apart.
// Each record links to the credit hold that covers it. Only the in-memory port lives here; the
// durable table and RLS policies arrive with the persistence work.

export type UsageOutcome = 'pending' | 'succeeded' | 'failed' | 'unknown';
export type AmountKind = 'estimate' | 'actual';
export type AttributionMethod = 'estimated' | 'provider_reported';

export interface UsageRequest {
  orgId: string;
  taskId: string;
  jobId: string;
  attempt: number;
  provider: string;
  model: string;
  quantity: number;
  unit: string;
  priceVersion: string;
  estimatedMicros: number;
  creditHoldId: string;
  // Null for USD records. Set only when a non-USD amount is converted, as YYYY-MM-DD.
  exchangeRateDate?: string | null;
}

export interface UsageSettlement {
  outcome: Exclude<UsageOutcome, 'pending'>;
  actualMicros?: number;
  adjustmentMicros?: number;
  creditsCharged?: number;
}

export interface UsageRecord extends UsageRequest {
  id: string;
  currency: 'USD';
  exchangeRateDate: string | null;
  outcome: UsageOutcome;
  amountKind: AmountKind;
  attributionMethod: AttributionMethod;
  actualMicros: number | null;
  adjustmentMicros: number;
  creditsCharged: number;
}

export interface UsagePort {
  record(request: UsageRequest): string;
  settle(usageId: string, settlement: UsageSettlement): void;
  listForJob(jobId: string): readonly UsageRecord[];
}

// Thrown by a billable operation when the provider may or may not have charged (for example a
// timeout after submission). The record is then settled as 'unknown' rather than 'failed'.
export class UnknownProviderOutcomeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnknownProviderOutcomeError';
  }
}

export interface UsageSummary {
  recordCount: number;
  unsettledCount: number;
  estimatedMicros: number;
  actualMicros: number;
  retryMicros: number;
  creditsCharged: number;
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isNonNegativeSafeInteger = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function validateRequest(request: UsageRequest): void {
  for (const field of [
    'orgId',
    'taskId',
    'jobId',
    'provider',
    'model',
    'unit',
    'priceVersion',
    'creditHoldId',
  ] as const) {
    if (!isNonEmptyString(request[field])) throw new RangeError(`usage ${field} is required`);
  }
  const { exchangeRateDate } = request;
  if (exchangeRateDate !== undefined && exchangeRateDate !== null && !ISO_DATE.test(exchangeRateDate)) {
    throw new RangeError('exchange rate date must be YYYY-MM-DD');
  }
  if (!Number.isSafeInteger(request.attempt) || request.attempt < 1) {
    throw new RangeError('usage attempt must be a positive integer');
  }
  if (!Number.isFinite(request.quantity) || request.quantity < 0) {
    throw new RangeError('usage quantity must be a non-negative finite number');
  }
  if (!isNonNegativeSafeInteger(request.estimatedMicros)) {
    throw new RangeError('estimated cost must be a non-negative integer number of micro-USD');
  }
}

function validateSettlement(settlement: UsageSettlement): void {
  const { actualMicros, adjustmentMicros = 0, creditsCharged = 0 } = settlement;
  if (actualMicros !== undefined && !isNonNegativeSafeInteger(actualMicros)) {
    throw new RangeError('actual cost must be a non-negative integer number of micro-USD');
  }
  if (!Number.isSafeInteger(adjustmentMicros)) {
    throw new RangeError('adjustment must be an integer number of micro-USD');
  }
  if (!isNonNegativeSafeInteger(creditsCharged)) {
    throw new RangeError('credits charged must be a non-negative integer');
  }
  if (actualMicros !== undefined && actualMicros + adjustmentMicros < 0) {
    throw new RangeError('adjustments cannot make the net actual cost negative');
  }
}

export function createInMemoryUsageRecords(): UsagePort {
  const records = new Map<string, UsageRecord>();
  let sequence = 0;

  return {
    record(request) {
      validateRequest(request);
      sequence += 1;
      const id = `usage-${sequence}`;
      records.set(id, {
        ...request,
        id,
        currency: 'USD',
        exchangeRateDate: request.exchangeRateDate ?? null,
        outcome: 'pending',
        amountKind: 'estimate',
        attributionMethod: 'estimated',
        actualMicros: null,
        adjustmentMicros: 0,
        creditsCharged: 0,
      });
      return id;
    },
    settle(usageId, settlement) {
      const record = records.get(usageId);
      if (!record) throw new Error(`unknown usage record ${usageId}`);
      if (record.outcome !== 'pending') throw new Error(`usage record ${usageId} is already ${record.outcome}`);
      validateSettlement(settlement);
      const hasActual = settlement.actualMicros !== undefined;
      record.outcome = settlement.outcome;
      record.amountKind = hasActual ? 'actual' : 'estimate';
      record.attributionMethod = hasActual ? 'provider_reported' : 'estimated';
      record.actualMicros = settlement.actualMicros ?? null;
      record.adjustmentMicros = settlement.adjustmentMicros ?? 0;
      record.creditsCharged = settlement.creditsCharged ?? 0;
    },
    listForJob(jobId) {
      return [...records.values()].filter((record) => record.jobId === jobId);
    },
  };
}

// Runs a billable operation under a usage record. The record is written before the operation
// starts, so a billable call cannot happen without one.
export async function runBillable<T>(
  port: UsagePort,
  request: UsageRequest,
  operation: () => Promise<{ value: T; actualMicros?: number; adjustmentMicros?: number; creditsCharged?: number }>,
): Promise<T> {
  const usageId = port.record(request);
  let result: Awaited<ReturnType<typeof operation>>;
  try {
    result = await operation();
  } catch (error) {
    port.settle(usageId, {
      outcome: error instanceof UnknownProviderOutcomeError ? 'unknown' : 'failed',
    });
    throw error;
  }
  try {
    port.settle(usageId, {
      outcome: 'succeeded',
      actualMicros: result.actualMicros,
      adjustmentMicros: result.adjustmentMicros,
      creditsCharged: result.creditsCharged,
    });
  } catch (error) {
    // The provider already ran the call, so the cost is unknown rather than failed.
    port.settle(usageId, { outcome: 'unknown' });
    throw error;
  }
  return result.value;
}

// Estimates and actuals are summed separately. A record's best-known cost is its actual when it
// has one, otherwise its estimate. Retry cost covers every attempt after the first.
export function summarizeUsage(records: readonly UsageRecord[]): UsageSummary {
  const summary: UsageSummary = {
    recordCount: records.length,
    unsettledCount: 0,
    estimatedMicros: 0,
    actualMicros: 0,
    retryMicros: 0,
    creditsCharged: 0,
  };
  for (const record of records) {
    if (record.outcome === 'pending') summary.unsettledCount += 1;
    summary.estimatedMicros += record.estimatedMicros;
    summary.creditsCharged += record.creditsCharged;
    if (record.actualMicros !== null) {
      const net = record.actualMicros + record.adjustmentMicros;
      summary.actualMicros += net;
    }
    if (record.attempt > 1) {
      const bestKnown = record.actualMicros !== null ? record.actualMicros + record.adjustmentMicros : record.estimatedMicros;
      summary.retryMicros += bestKnown;
    }
  }
  return summary;
}
