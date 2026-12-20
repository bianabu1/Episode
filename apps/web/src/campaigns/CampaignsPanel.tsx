"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { createApiClient } from "../lib/api-client";
import { createCampaignClient, type CampaignClient } from "./campaign-client";
import {
  CAMPAIGN_PLATFORMS,
  CAMPAIGN_STATUSES,
  type Campaign,
  type CampaignPlatform,
  type CampaignStatus,
} from "./campaign-types";
import { campaignErrorMessage } from "./campaign-state";

export const campaignClient: CampaignClient = createCampaignClient(
  createApiClient({ baseUrl: "/api", timeoutMs: 10_000 }),
);

export function CampaignsPanel() {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [status, setStatus] = useState<CampaignStatus | "">("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    campaignClient
      .listOrganizations()
      .then((orgs) => setOrgId(orgs[0]?.id ?? null))
      .catch((err: unknown) => {
        setError(campaignErrorMessage(err));
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!orgId) return;
    setLoading(true);
    campaignClient
      .list(orgId, {
        status: status || undefined,
        search: search.trim() || undefined,
      })
      .then((items) => {
        setCampaigns(items);
        setError(null);
      })
      .catch((err: unknown) => setError(campaignErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [orgId, status, search]);

  return (
    <section aria-labelledby="campaigns-heading">
      <h1 id="campaigns-heading">Campaigns</h1>

      <div className="ep-campaign-filters">
        <label>
          Status
          <select
            data-guide-id="campaigns.filter.status"
            value={status}
            onChange={(e) => setStatus(e.target.value as CampaignStatus | "")}
          >
            <option value="">All</option>
            {CAMPAIGN_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label>
          Search
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Title"
          />
        </label>
      </div>

      {error ? <p role="alert">{error}</p> : null}
      {loading ? <p>Loading campaigns…</p> : null}
      {!loading && !error && campaigns.length === 0 ? (
        <p>No campaigns match these filters.</p>
      ) : null}

      <ul className="ep-campaign-list">
        {campaigns.map((campaign) => (
          <li key={campaign.campaignId}>
            <Card>
              <Link href={`/campaigns/${campaign.campaignId}`}>
                {campaign.title}
              </Link>{" "}
              <span>({campaign.status})</span>
            </Card>
          </li>
        ))}
      </ul>

      {orgId ? <CreateCampaignForm orgId={orgId} /> : null}
    </section>
  );
}

function CreateCampaignForm({ orgId }: { orgId: string }) {
  const [title, setTitle] = useState("");
  const [accountId, setAccountId] = useState("");
  const [platforms, setPlatforms] = useState<CampaignPlatform[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function togglePlatform(value: CampaignPlatform) {
    setPlatforms((current) =>
      current.includes(value)
        ? current.filter((p) => p !== value)
        : [...current, value],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { campaignId } = await campaignClient.create(orgId, {
        accountId: accountId.trim(),
        title: title.trim(),
        objective: null,
        strategy: null,
        platforms,
        budgetCents: null,
        budgetCurrency: "USD",
        startsOn: null,
        endsOn: null,
        contentLanguage: "en",
      });
      window.location.assign(`/campaigns/${campaignId}`);
    } catch (err) {
      setError(campaignErrorMessage(err));
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Create campaign"
      data-guide-id="campaigns.create.form"
    >
      <h2>New campaign</h2>
      <label>
        Title
        <Input
          data-guide-id="campaigns.create.title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={200}
        />
      </label>
      <label>
        Client account ID
        <Input
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          required
          placeholder="UUID of a client account"
        />
      </label>
      <fieldset>
        <legend>Platforms</legend>
        {CAMPAIGN_PLATFORMS.map((value) => (
          <label key={value}>
            <input
              type="checkbox"
              checked={platforms.includes(value)}
              onChange={() => togglePlatform(value)}
            />{" "}
            {value}
          </label>
        ))}
      </fieldset>
      {error ? <p role="alert">{error}</p> : null}
      <Button
        type="submit"
        data-guide-id="campaigns.create.submit"
        disabled={saving || platforms.length === 0}
      >
        {saving ? "Creating…" : "Create campaign"}
      </Button>
    </form>
  );
}
