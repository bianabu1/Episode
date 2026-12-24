import { FinancePanel } from '../../../../src/finance/FinancePanel';
import { buildFinanceView } from '../../../../src/finance/finance-view';

// Stub figures until the reconciliation job feeds this screen. Exceptions are not reviewed, so month-end is held.
export default function FinancePage() {
  return (
    <FinancePanel
      view={buildFinanceView({
        finalizedTotalCents: 80_050,
        unmatchedRecords: 2,
        humanReviewed: false,
        failureCosts: [{ provider: 'provider-a', model: 'model-v2', contentType: 'short_form_video', unrecoveredCredits: 40 }],
      })}
    />
  );
}
