'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { campaignClient } from './CampaignsPanel';
import { CAMPAIGN_PLATFORMS, type Campaign, type CampaignInput, type CampaignPlatform, type CampaignStatus } from './campaign-types';
import { NEXT_STATUSES, campaignErrorMessage, isCampaignDirty } from './campaign-state';

function toDraft(campaign: Campaign): CampaignInput {
  return {
    title: campaign.title,
    objective: campaign.objective,
    strategy: campaign.strategy,
    platforms: campaign.platforms,
    budgetCents: campaign.budgetCents,
    budgetCurrency: campaign.budgetCurrency,
    startsOn: campaign.startsOn,
    endsOn: campaign.endsOn,
    contentLanguage: campaign.contentLanguage,
  };
}

export function CampaignDetail({ campaignId }: { campaignId: string }) {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [saved, setSaved] = useState<Campaign | null>(null);
  const [draft, setDraft] = useState<CampaignInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load(org: string) {
    const campaign = await campaignClient.get(org, campaignId);
    setSaved(campaign);
    setDraft(toDraft(campaign));
  }

  useEffect(() => {
    campaignClient
      .listOrganizations()
      .then(async (orgs) => {
        const first = orgs[0]?.id ?? null;
        setOrgId(first);
        if (first) await load(first);
      })
      .catch((err: unknown) => setError(campaignErrorMessage(err)));
  }, [campaignId]);

  const dirty = saved !== null && draft !== null && isCampaignDirty(saved, draft);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!saved || !draft) {
    return <p role={error ? 'alert' : undefined}>{error ?? 'Loading campaign…'}</p>;
  }

  const current = draft;
  const org = orgId as string;

  function update<K extends keyof CampaignInput>(key: K, value: CampaignInput[K]) {
    setDraft({ ...current, [key]: value });
  }

  function togglePlatform(value: CampaignPlatform) {
    const platforms = current.platforms.includes(value)
      ? current.platforms.filter((p) => p !== value)
      : [...current.platforms, value];
    update('platforms', platforms);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await campaignClient.update(org, campaignId, { ...current, expectedVersion: saved!.version });
      await load(org);
      setNotice('Saved.');
    } catch (err) {
      setError(campaignErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleTransition(to: CampaignStatus) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await campaignClient.transition(org, campaignId, saved!.version, to);
      await load(org);
      setNotice(`Moved to ${to}.`);
    } catch (err) {
      setError(campaignErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const readOnly = saved.status === 'completed';

  return (
    <section aria-labelledby="campaign-heading">
      <p>
        <Link href="/campaigns">Back to campaigns</Link>
      </p>
      <h1 id="campaign-heading">{saved.title}</h1>
      <p>
        Status: <strong>{saved.status}</strong> · Version {saved.version}
        {dirty ? ' · Unsaved changes' : ''}
      </p>

      {error ? <p role="alert">{error}</p> : null}
      {notice ? <p role="status">{notice}</p> : null}

      <form onSubmit={handleSave} aria-label="Edit campaign">
        <label>
          Title
          <Input value={current.title} onChange={(e) => update('title', e.target.value)} disabled={readOnly} required maxLength={200} />
        </label>
        <label>
          Objective
          <Input value={current.objective ?? ''} onChange={(e) => update('objective', e.target.value || null)} disabled={readOnly} />
        </label>
        <label>
          Strategy
          <Input value={current.strategy ?? ''} onChange={(e) => update('strategy', e.target.value || null)} disabled={readOnly} />
        </label>
        <fieldset disabled={readOnly}>
          <legend>Platforms</legend>
          {CAMPAIGN_PLATFORMS.map((value) => (
            <label key={value}>
              <input type="checkbox" checked={current.platforms.includes(value)} onChange={() => togglePlatform(value)} /> {value}
            </label>
          ))}
        </fieldset>
        <Button type="submit" disabled={busy || !dirty || readOnly}>
          Save changes
        </Button>
      </form>

      <div aria-label="Status actions">
        {NEXT_STATUSES[saved.status].map((to) => (
          <Button key={to} variant="secondary" disabled={busy || dirty} onClick={() => handleTransition(to)}>
            Move to {to}
          </Button>
        ))}
        {dirty ? <p>Save or discard your changes before changing status.</p> : null}
      </div>
    </section>
  );
}
