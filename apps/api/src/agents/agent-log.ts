// Tenant-scoped agent event log (EP-0510). Each entry is stored under the organization that produced it, and every read names the
// organization it is for. Entries are never returned across organizations, and an entry cannot be written without one.

export interface AgentLogEntry {
  at: string;
  runId: string;
  event: string;
}

export class TenantAgentLog {
  private readonly entries = new Map<string, AgentLogEntry[]>();

  append(orgId: string, entry: AgentLogEntry): void {
    if (!orgId) throw new Error('an organization is required');
    const list = this.entries.get(orgId) ?? [];
    list.push({ ...entry });
    this.entries.set(orgId, list);
  }

  read(orgId: string): AgentLogEntry[] {
    if (!orgId) throw new Error('an organization is required');
    return (this.entries.get(orgId) ?? []).map((e) => ({ ...e }));
  }
}
