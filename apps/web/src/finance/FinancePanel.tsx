import { Card } from '../components/ui/Card';
import { type FinanceView } from './finance-view';

export function FinancePanel({ view }: { view: FinanceView }) {
  return (
    <section aria-labelledby="finance-heading">
      <h1 id="finance-heading">Financial intelligence</h1>
      <Card>
        <p>Finalized total: {view.finalized}</p>
        <p>Reconciliation exceptions: {view.exceptions}</p>
        <p>Month-end: {view.monthEnd}</p>
      </Card>
      <Card>
        <h2>Cost of failures</h2>
        <ul>
          {view.failures.map((f) => (
            <li key={f.label}>
              {f.label}: {f.unrecoveredCredits} credits unrecovered
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
