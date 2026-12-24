// Service scope and change requests (EP-0706, guide section 9, agency). An agency's approved scope is a list of items, each with a
// price. Work outside the approved scope cannot start. A change request adds or removes items and changes the budget, and it
// takes effect only when the client approves it. Unapproved change is never billed.

export interface ScopeItem {
  id: string;
  description: string;
  priceCents: number;
}

export interface ApprovedScope {
  items: readonly ScopeItem[];
  approvedVersion: number;
}

export interface ChangeRequest {
  id: string;
  add: readonly ScopeItem[];
  remove: readonly string[];
  clientApproved: boolean;
}

export function scopeTotalCents(scope: ApprovedScope): number {
  return scope.items.reduce((sum, item) => sum + item.priceCents, 0);
}

export function canStartWork(scope: ApprovedScope, workItemId: string): boolean {
  return scope.items.some((item) => item.id === workItemId);
}

// Applies only an approved change request. An unapproved one returns the scope unchanged, so its items are not billed.
export function applyChangeRequest(scope: ApprovedScope, request: ChangeRequest): { scope: ApprovedScope; applied: boolean } {
  if (!request.clientApproved) return { scope, applied: false };
  const kept = scope.items.filter((item) => !request.remove.includes(item.id));
  const existing = new Set(kept.map((item) => item.id));
  for (const item of request.add) {
    if (existing.has(item.id)) throw new Error(`scope item ${item.id} already exists`);
  }
  return {
    scope: { items: [...kept, ...request.add], approvedVersion: scope.approvedVersion + 1 },
    applied: true,
  };
}

export function billableCents(scope: ApprovedScope, workedItemIds: readonly string[]): number {
  return scope.items.filter((item) => workedItemIds.includes(item.id)).reduce((sum, item) => sum + item.priceCents, 0);
}
