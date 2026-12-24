import { describe, expect, it } from 'vitest';
import { type ProvenanceRecord, createProvenanceStore, provenanceProblems } from '../src/creative/provenance.ts';

// EP-0607: an asset traces back to its task and run; records are complete and cannot be changed.

const record = (overrides: Partial<ProvenanceRecord> = {}): ProvenanceRecord => ({
  assetId: 'asset-1',
  taskId: 'task-1',
  runId: 'run-1',
  provider: 'provider-a',
  model: 'model-v2',
  promptRef: 'prompt:p-42',
  parameters: { durationSeconds: 8, seed: 7 },
  costUsdCents: 120,
  rights: { licence: 'commercial', expiresAt: null, consentIds: [] },
  ...overrides,
});

describe('provenance and rights (EP-0607)', () => {
  it('traces an asset to the task and run that created it', () => {
    const store = createProvenanceStore();
    store.record(record());
    store.record(record({ assetId: 'asset-2', runId: 'run-2' }));
    expect(store.traceAsset('asset-2')).toEqual({ taskId: 'task-1', runId: 'run-2' });
    expect(store.traceAsset('missing')).toBeNull();
    expect(store.assetsForTask('task-1')).toEqual(['asset-1', 'asset-2']);
  });

  it('refuses an incomplete record, and a prompt reference that is really prompt text', () => {
    expect(provenanceProblems(record({ provider: ' ', costUsdCents: -1 }))).toEqual(
      expect.arrayContaining(['provider is required', 'cost must be a non-negative integer number of cents']),
    );
    expect(provenanceProblems(record({ promptRef: 'make a video of a cat' }))).toEqual(['promptRef must reference a stored prompt']);
    expect(() => createProvenanceStore().record(record({ rights: { licence: '', expiresAt: null, consentIds: [] } }))).toThrow(/licence is required/);
  });

  it('never overwrites a recorded asset', () => {
    const store = createProvenanceStore();
    store.record(record());
    expect(() => store.record(record({ runId: 'run-9' }))).toThrow(/cannot change/);
    expect(store.traceAsset('asset-1')).toEqual({ taskId: 'task-1', runId: 'run-1' });
  });
});
