import { FinancePanel } from '../../../../src/finance/FinancePanel';
import { buildFinanceView } from '../../../../src/finance/finance-view';
import { createFixtureFinanceSource } from '../../../../src/data/finance-source';

// Figures come from the data source. The fixture stands in until the platform finance route is live.
// Exceptions are not reviewed, so month-end is held.
export default async function FinancePage() {
  const source = createFixtureFinanceSource({
    finalizedTotalCents: 80_050,
    unmatchedRecords: 2,
    humanReviewed: false,
    failureCosts: [{ provider: 'provider-a', model: 'model-v2', contentType: 'short_form_video', unrecoveredCredits: 40 }],
  });
  const inputs = await source.load();
  return <FinancePanel view={buildFinanceView(inputs)} />;
}
