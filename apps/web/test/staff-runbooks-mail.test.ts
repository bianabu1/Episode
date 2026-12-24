import { describe, expect, it } from 'vitest';
import { MAIL_RETENTION_DAYS } from '../../api/src/notifications/mail-retention';
import { buildMailCenterView } from '../src/mail-center/mail-center-view';
import { buildRunbookIndex, type RunbookArticle } from '../src/staff-guide/staff-guide-view';

describe('mail center and staff runbooks (EP-1115, EP-1112)', () => {
  it('shows the same retention period for each category as the mail sender uses', () => {
    for (const row of buildMailCenterView()) {
      expect(row.retentionDays).toBe(MAIL_RETENTION_DAYS[row.category]);
    }
  });

  const runbooks: RunbookArticle[] = [
    { id: 'refund-rule', title: 'Two-person refund rule', audiences: ['staff'] },
    { id: 'how-to-publish', title: 'Publishing a post', audiences: ['customer'] },
  ];

  it('lists staff runbooks for platform staff only', () => {
    expect(buildRunbookIndex(runbooks, { audience: 'staff', workspace: 'platform' }).map((r) => r.id)).toEqual(['refund-rule']);
  });

  it('shows a customer no runbooks at all', () => {
    expect(buildRunbookIndex(runbooks, { audience: 'customer', workspace: 'agency' })).toEqual([]);
  });
});
