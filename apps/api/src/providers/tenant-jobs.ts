import { type JobState, transition } from './job-lifecycle.ts';

// Tenant-scoped generation job store (EP-0204). Each job is stored under the organization that created it, every read and write
// names that organization, and a state change follows the job state machine in job-lifecycle.ts.

export interface GenerationJob {
  id: string;
  state: JobState;
}

export class TenantJobStore {
  private readonly jobs = new Map<string, Map<string, GenerationJob>>();

  create(orgId: string, id: string): GenerationJob {
    requireOrg(orgId);
    const perOrg = this.jobs.get(orgId) ?? new Map<string, GenerationJob>();
    if (perOrg.has(id)) throw new Error(`job ${id} already exists`);
    const job: GenerationJob = { id, state: 'validated' };
    perOrg.set(id, job);
    this.jobs.set(orgId, perOrg);
    return { ...job };
  }

  // Returns null for a job in another organization, so a guessed id reveals nothing.
  get(orgId: string, id: string): GenerationJob | null {
    requireOrg(orgId);
    const job = this.jobs.get(orgId)?.get(id);
    return job ? { ...job } : null;
  }

  advance(orgId: string, id: string, to: JobState): GenerationJob {
    requireOrg(orgId);
    const job = this.jobs.get(orgId)?.get(id);
    if (!job) throw new Error('job not found');
    job.state = transition(job.state, to);
    return { ...job };
  }

  list(orgId: string): GenerationJob[] {
    requireOrg(orgId);
    return [...(this.jobs.get(orgId)?.values() ?? [])].map((j) => ({ ...j }));
  }
}

function requireOrg(orgId: string): void {
  if (!orgId) throw new Error('an organization is required');
}
