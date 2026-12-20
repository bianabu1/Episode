"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Card } from "../components/ui/Card";
import { createApiClient } from "../lib/api-client";
import { createSettingsClient, type SettingsClient } from "./settings-client";
import {
  DATA_REQUEST_KIND_OPTIONS,
  DATE_FORMAT_OPTIONS,
  type DataRequest,
  type DataRequestKind,
  type OrganizationSettings,
} from "./settings-types";
import { settingsErrorMessage } from "./settings-state";
import { createOverviewClient } from "../overview/overview-client";

export const settingsClient: SettingsClient = createSettingsClient(
  createApiClient({ baseUrl: "/api", timeoutMs: 10_000 }),
);
const orgClient = createOverviewClient(
  createApiClient({ baseUrl: "/api", timeoutMs: 10_000 }),
);

const EMPTY_SETTINGS: OrganizationSettings = {
  timeZone: "UTC",
  dateFormat: "YYYY-MM-DD",
  contentLanguage: "en",
};

export function SettingsPanel() {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [settings, setSettings] =
    useState<OrganizationSettings>(EMPTY_SETTINGS);
  const [requests, setRequests] = useState<DataRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [memberId, setMemberId] = useState("");

  useEffect(() => {
    let cancelled = false;
    orgClient
      .listOrganizations()
      .then(async (orgs) => {
        const id = orgs[0]?.id ?? null;
        if (!id) return null;
        const [loaded, loadedRequests] = await Promise.all([
          settingsClient.getSettings(id),
          settingsClient.listDataRequests(id),
        ]);
        return { id, loaded, loadedRequests };
      })
      .then((result) => {
        if (cancelled || !result) return;
        setOrgId(result.id);
        setSettings(result.loaded);
        setRequests(result.loadedRequests);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(settingsErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function run(action: () => Promise<void>, success: string) {
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
    } catch (err) {
      setError(settingsErrorMessage(err));
    }
  }

  function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orgId) return;
    void run(
      () => settingsClient.saveSettings(orgId, settings),
      "Settings saved.",
    );
  }

  function onRequest(kind: DataRequestKind) {
    if (!orgId) return;
    void run(async () => {
      await settingsClient.createDataRequest(orgId, kind);
      setRequests(await settingsClient.listDataRequests(orgId));
    }, "Request recorded. It has not been executed yet.");
  }

  function onRevoke(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orgId || !memberId.trim()) return;
    const userId = memberId.trim();
    setError(null);
    setNotice(null);
    settingsClient
      .revokeMemberSessions(orgId, userId)
      .then((revoked) =>
        setNotice(`Revoked ${revoked} session${revoked === 1 ? "" : "s"}.`),
      )
      .catch((err: unknown) => setError(settingsErrorMessage(err)));
  }

  return (
    <section aria-labelledby="settings-heading">
      <h1 id="settings-heading">Settings</h1>

      {error && (
        <p role="alert" className="ep-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {loading && <p>Loading settings…</p>}
      {!loading && !orgId && !error && (
        <p>No organization is linked to your account yet.</p>
      )}

      {orgId && (
        <div className="ep-overview-grid">
          <Card>
            <h2>Organization</h2>
            <form onSubmit={onSave}>
              <label>
                Time zone
                <input
                  name="timeZone"
                  data-guide-id="settings.timeZone"
                  value={settings.timeZone}
                  maxLength={64}
                  onChange={(e) =>
                    setSettings({ ...settings, timeZone: e.target.value })
                  }
                />
              </label>
              <label>
                Date format
                <select
                  name="dateFormat"
                  data-guide-id="settings.dateFormat"
                  value={settings.dateFormat}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      dateFormat: e.target
                        .value as OrganizationSettings["dateFormat"],
                    })
                  }
                >
                  {DATE_FORMAT_OPTIONS.map((format) => (
                    <option key={format} value={format}>
                      {format}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Default content language
                <input
                  name="contentLanguage"
                  value={settings.contentLanguage}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      contentLanguage: e.target.value,
                    })
                  }
                />
              </label>
              <button type="submit" data-guide-id="settings.save">
                Save settings
              </button>
            </form>
          </Card>

          <Card>
            <h2>Revoke member sessions</h2>
            <p>Signs the member out everywhere. Takes effect immediately.</p>
            <form onSubmit={onRevoke}>
              <label>
                Member user ID
                <input
                  name="memberId"
                  data-guide-id="settings.revoke.memberId"
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                />
              </label>
              <button type="submit" data-guide-id="settings.revoke.submit">
                Revoke sessions
              </button>
            </form>
          </Card>

          <Card>
            <h2>Data requests</h2>
            <p>
              Requests are recorded for review. Nothing is exported or deleted
              automatically.
            </p>
            <div>
              {DATA_REQUEST_KIND_OPTIONS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => onRequest(kind)}
                >
                  Request {kind}
                </button>
              ))}
            </div>
            <ul>
              {requests.map((request) => (
                <li key={request.requestId}>
                  {request.kind} · {request.status} · {request.createdAt}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </section>
  );
}
