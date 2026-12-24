// Mail Center view model (EP-1115). Lists each mail category with its retention period and whether bodies are kept, so an operator
// sees the privacy posture before sending anything. The periods mirror MAIL_RETENTION_DAYS in apps/api/src/notifications/mail-retention.ts.

export type MailCategory = 'transactional' | 'support' | 'marketing' | 'staff';

const RETENTION_DAYS: Readonly<Record<MailCategory, number>> = {
  transactional: 90,
  support: 365,
  marketing: 30,
  staff: 365,
};

export interface MailCategoryRow {
  category: MailCategory;
  retentionDays: number;
  keepsBody: boolean;
}

export function buildMailCenterView(): MailCategoryRow[] {
  return (Object.keys(RETENTION_DAYS) as MailCategory[]).map((category) => ({
    category,
    retentionDays: RETENTION_DAYS[category],
    keepsBody: category === 'support',
  }));
}
