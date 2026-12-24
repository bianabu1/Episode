import { Card } from '../components/ui/Card';
import { type MailCategoryRow } from './mail-center-view';

export function MailCenterPanel({ rows }: { rows: readonly MailCategoryRow[] }) {
  return (
    <section aria-labelledby="mail-heading">
      <h1 id="mail-heading">Mail Center</h1>
      <Card>
        <ul>
          {rows.map((r) => (
            <li key={r.category}>
              {r.category}: kept {r.retentionDays} days · {r.keepsBody ? 'message body kept' : 'metadata only'}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
