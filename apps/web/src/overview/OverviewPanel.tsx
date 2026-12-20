'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Card } from '../components/ui/Card';
import { createApiClient } from '../lib/api-client';
import { createOverviewClient, type OverviewClient } from './overview-client';
import { OVERVIEW_CAMPAIGN_STATUSES, type ExecutiveOverview } from './overview-types';
import { overviewErrorMessage } from './overview-state';

export const overviewClient: OverviewClient = createOverviewClient(createApiClient({ baseUrl: '/api', timeoutMs: 10_000 }));

export function OverviewPanel() {
  const [overview, setOverview] = useState<ExecutiveOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    overviewClient
      .listOrganizations()
      .then((orgs) => {
        const orgId = orgs[0]?.id;
        if (!orgId) return null;
        return overviewClient.getOverview(orgId);
      })
      .then((result) => {
        if (cancelled) return;
        setOverview(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(overviewErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section aria-labelledby="overview-heading">
      <h1 id="overview-heading">Overview</h1>

      {error && (
        <p role="alert" className="ep-error">
          {error}
        </p>
      )}
      {loading && <p>Loading overview…</p>}

      {!loading && !error && !overview && <p>No organization is linked to your account yet.</p>}

      {overview && (
        <div className="ep-overview-grid">
          <Card>
            <h2>Campaigns</h2>
            <ul>
              {OVERVIEW_CAMPAIGN_STATUSES.map((status) => (
                <li key={status}>
                  <Link href="/campaigns">
                    {status}: {overview.campaigns[status]}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <h2>Assets</h2>
            <ul>
              <li>Awaiting review: {overview.assets.awaitingReview}</li>
              <li>Needs revision: {overview.assets.needsRevision}</li>
              <li>Approved: {overview.assets.approved}</li>
            </ul>
          </Card>

          <Card>
            <h2>Notifications</h2>
            <p>Unread: {overview.unreadNotifications}</p>
          </Card>
        </div>
      )}
    </section>
  );
}
