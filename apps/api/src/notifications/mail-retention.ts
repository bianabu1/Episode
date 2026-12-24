// Mail retention and privacy (EP-1116, guide section 11). Each mail category has its own retention period, and mail held past it
// is removed. Personal content in a mail record is minimised: the body is kept only for the categories that need it, and a
// subject's request to delete their mail removes it at once, regardless of the category period.

export type MailCategory = 'transactional' | 'support' | 'marketing' | 'staff';

export const MAIL_RETENTION_DAYS: Readonly<Record<MailCategory, number>> = {
  transactional: 90,
  support: 365,
  marketing: 30,
  staff: 365,
};

export interface MailRecord {
  id: string;
  category: MailCategory;
  recipientId: string;
  sentAt: Date;
  keepBody: boolean;
}

export function retainMail(records: readonly MailRecord[], now: Date, deletionRequests: ReadonlySet<string>): { kept: MailRecord[]; removed: Array<{ id: string; reason: 'expired' | 'subject_deleted' }> } {
  const kept: MailRecord[] = [];
  const removed: Array<{ id: string; reason: 'expired' | 'subject_deleted' }> = [];
  for (const record of records) {
    if (deletionRequests.has(record.recipientId)) {
      removed.push({ id: record.id, reason: 'subject_deleted' });
      continue;
    }
    const ageDays = (now.getTime() - record.sentAt.getTime()) / 86_400_000;
    if (ageDays > MAIL_RETENTION_DAYS[record.category]) {
      removed.push({ id: record.id, reason: 'expired' });
      continue;
    }
    kept.push(record);
  }
  return { kept, removed };
}

// Only the categories that need the body keep it; the rest keep metadata alone.
export function minimise(record: MailRecord): MailRecord {
  return record.keepBody && record.category === 'support' ? record : { ...record, keepBody: false };
}
