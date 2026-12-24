import { describe, expect, it } from 'vitest';
import { TenantAgentLog } from '../src/agents/agent-log.ts';

describe('tenant-scoped agent log (EP-0510)', () => {
  it('returns only the entries written for the requesting organization', () => {
    const log = new TenantAgentLog();
    log.append('org-a', { at: '2026-12-24T10:00:00Z', runId: 'r1', event: 'tool_call' });
    log.append('org-b', { at: '2026-12-24T10:01:00Z', runId: 'r2', event: 'output' });
    expect(log.read('org-a')).toEqual([{ at: '2026-12-24T10:00:00Z', runId: 'r1', event: 'tool_call' }]);
    expect(log.read('org-b').map((e) => e.runId)).toEqual(['r2']);
  });

  it('refuses a write or read without an organization', () => {
    const log = new TenantAgentLog();
    expect(() => log.append('', { at: 'x', runId: 'r', event: 'e' })).toThrow(/organization is required/);
    expect(() => log.read('')).toThrow(/organization is required/);
  });

  it('returns copies, so a caller cannot change the stored entries', () => {
    const log = new TenantAgentLog();
    log.append('org-a', { at: 't', runId: 'r1', event: 'tool_call' });
    log.read('org-a')[0]!.event = 'changed';
    expect(log.read('org-a')[0]!.event).toBe('tool_call');
  });
});
