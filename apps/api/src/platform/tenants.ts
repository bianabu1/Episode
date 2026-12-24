// SaaS tenant management (EP-1102, guide section 11). A tenant moves through a fixed lifecycle: active, suspended, closing and
// deleted. A suspended tenant can be read but cannot write. Deletion is a two-person action (EP-1111), and it is refused while
// the tenant is still active, so a deletion always follows a suspension and a closing period.

export const TENANT_STATES = ['active', 'suspended', 'closing', 'deleted'] as const;
export type TenantState = (typeof TENANT_STATES)[number];

const TRANSITIONS: Record<TenantState, readonly TenantState[]> = {
  active: ['suspended'],
  suspended: ['active', 'closing'],
  closing: ['deleted', 'active'],
  deleted: [],
};

export interface TenantRecord {
  id: string;
  state: TenantState;
  history: Array<{ from: TenantState; to: TenantState; reason: string; approvedBy: string[] }>;
}

export function transitionTenant(record: TenantRecord, to: TenantState, reason: string, approvers: readonly string[]): TenantRecord {
  if (!TRANSITIONS[record.state].includes(to)) throw new Error(`cannot move a tenant from ${record.state} to ${to}`);
  if (reason.trim() === '') throw new Error('a tenant transition needs a reason');
  if (to === 'deleted' && new Set(approvers).size < 2) throw new Error('deleting a tenant needs two different approvers');
  return {
    ...record,
    state: to,
    history: [...record.history, { from: record.state, to, reason, approvedBy: [...approvers] }],
  };
}

export function allowsWrites(state: TenantState): boolean {
  return state === 'active';
}

export function allowsReads(state: TenantState): boolean {
  return state === 'active' || state === 'suspended' || state === 'closing';
}
