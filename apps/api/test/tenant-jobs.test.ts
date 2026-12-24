import { describe, expect, it } from 'vitest';
import { IllegalJobTransitionError } from '../src/providers/job-lifecycle.ts';
import { TenantJobStore } from '../src/providers/tenant-jobs.ts';

// EP-0204 (jobs): a generation job is visible only to the organization that created it, and its transitions follow the job state machine.
describe('tenant-scoped generation jobs (EP-0204)', () => {
  it('hides another organization\u2019s job, even when the caller guesses its id', () => {
    const store = new TenantJobStore();
    store.create('org-a', 'job-1');
    expect(store.get('org-a', 'job-1')).toEqual({ id: 'job-1', state: 'validated' });
    expect(store.get('org-b', 'job-1')).toBeNull();
    expect(store.list('org-b')).toEqual([]);
  });

  it('refuses to advance another organization\u2019s job', () => {
    const store = new TenantJobStore();
    store.create('org-a', 'job-1');
    expect(() => store.advance('org-b', 'job-1', 'reserved')).toThrow('job not found');
    expect(store.get('org-a', 'job-1')?.state).toBe('validated');
  });

  it('follows the job state machine and refuses an illegal step', () => {
    const store = new TenantJobStore();
    store.create('org-a', 'job-1');
    store.advance('org-a', 'job-1', 'reserved');
    expect(() => store.advance('org-a', 'job-1', 'finalized')).toThrow(IllegalJobTransitionError);
  });

  it('refuses an organization-less read or write', () => {
    const store = new TenantJobStore();
    expect(() => store.create('', 'job-1')).toThrow(/organization is required/);
    expect(() => store.list('')).toThrow(/organization is required/);
  });
});
