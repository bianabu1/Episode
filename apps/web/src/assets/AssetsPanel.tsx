"use client";

import { useEffect, useState, type DragEvent } from "react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { createApiClient } from "../lib/api-client";
import { createAssetClient, type AssetClient } from "./asset-client";
import {
  assetErrorMessage,
  buildMetadata,
  fileProblem,
  sha256Hex,
  toBase64,
} from "./asset-state";
import type {
  AssetDuplicateMatch,
  AssetListItem,
  AssetType,
} from "./asset-types";

export const assetClient: AssetClient = createAssetClient(
  createApiClient({ baseUrl: "/api", timeoutMs: 30_000 }),
);

type QueueStatus = "hashing" | "ready" | "uploading" | "done" | "error";

interface QueueItem {
  id: string;
  file: File;
  title: string;
  assetType: string;
  values: Record<string, string>;
  sha256: string | null;
  duplicates: AssetDuplicateMatch[];
  status: QueueStatus;
  message: string | null;
}

let nextQueueId = 0;

export function AssetsPanel() {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [assetTypes, setAssetTypes] = useState<AssetType[]>([]);
  const [assets, setAssets] = useState<AssetListItem[]>([]);
  const [typeFilter, setTypeFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [search, setSearch] = useState("");
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    Promise.all([assetClient.listOrganizations(), assetClient.listAssetTypes()])
      .then(([orgs, types]) => {
        setOrgId(orgs[0]?.id ?? null);
        setAssetTypes(types);
      })
      .catch((err: unknown) => {
        setError(assetErrorMessage(err));
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!orgId) return;
    setLoading(true);
    assetClient
      .list(orgId, {
        assetType: typeFilter || undefined,
        tag: tagFilter.trim() || undefined,
        query: search.trim() || undefined,
      })
      .then((items) => {
        setAssets(items);
        setError(null);
      })
      .catch((err: unknown) => setError(assetErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [orgId, typeFilter, tagFilter, search, reloadKey]);

  function updateItem(id: string, patch: Partial<QueueItem>) {
    setQueue((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  async function addFiles(files: FileList | File[]) {
    if (!orgId) return;
    const defaultType = assetTypes[0]?.key ?? "other";
    const additions: QueueItem[] = Array.from(files).map((file) => {
      nextQueueId += 1;
      const problem = fileProblem(file);
      return {
        id: `q-${nextQueueId}`,
        file,
        title: file.name.slice(0, 200),
        assetType: defaultType,
        values: {},
        sha256: null,
        duplicates: [],
        status: problem ? "error" : "hashing",
        message: problem,
      };
    });
    setQueue((current) => [...current, ...additions]);

    for (const item of additions) {
      if (item.status === "error") continue;
      try {
        const sha256 = await sha256Hex(await item.file.arrayBuffer());
        const duplicates = await assetClient.duplicates(orgId, sha256);
        updateItem(item.id, { sha256, duplicates, status: "ready" });
      } catch (err: unknown) {
        updateItem(item.id, { status: "error", message: assetErrorMessage(err) });
      }
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length > 0) {
      void addFiles(event.dataTransfer.files);
    }
  }

  async function uploadItem(item: QueueItem) {
    if (!orgId) return;
    const type = assetTypes.find((t) => t.key === item.assetType);
    const built = buildMetadata(type?.fields ?? [], item.values);
    if ("error" in built) {
      updateItem(item.id, { status: "error", message: built.error });
      return;
    }
    const title = item.title.trim();
    if (title === "") {
      updateItem(item.id, { status: "error", message: "Give this asset a title." });
      return;
    }
    updateItem(item.id, { status: "uploading", message: null });
    try {
      const bytes = new Uint8Array(await item.file.arrayBuffer());
      await assetClient.create(orgId, {
        title,
        assetType: item.assetType,
        metadata: built.metadata,
        contentBase64: toBase64(bytes),
      });
      updateItem(item.id, { status: "done", message: "Uploaded." });
      setReloadKey((key) => key + 1);
    } catch (err: unknown) {
      updateItem(item.id, { status: "error", message: assetErrorMessage(err) });
    }
  }

  async function uploadAll() {
    const pending = queue.filter(
      (item) => item.status === "ready" || item.status === "error",
    );
    for (const item of pending) {
      if (item.status === "error" && !item.sha256) continue;
      await uploadItem(item);
    }
  }

  async function archive(assetId: string) {
    if (!orgId) return;
    try {
      await assetClient.archive(orgId, assetId);
      setReloadKey((key) => key + 1);
    } catch (err: unknown) {
      setError(assetErrorMessage(err));
    }
  }

  const hasUploadable = queue.some(
    (item) => item.status === "ready" || (item.status === "error" && item.sha256),
  );

  return (
    <section aria-labelledby="assets-heading">
      <h1 id="assets-heading">Asset Library</h1>

      <div
        className={dragging ? "ep-asset-dropzone is-dragging" : "ep-asset-dropzone"}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <p>Drop files here, or choose files to upload.</p>
        <label>
          Choose files
          <input
            type="file"
            multiple
            disabled={!orgId}
            onChange={(e) => {
              if (e.target.files) void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {queue.length > 0 ? (
        <ul className="ep-asset-queue" aria-label="Upload queue">
          {queue.map((item) => (
            <li key={item.id}>
              <Card>
                <p>
                  <strong>{item.file.name}</strong> ({formatBytes(item.file.size)})
                </p>
                <label>
                  Title
                  <Input
                    value={item.title}
                    maxLength={200}
                    onChange={(e) => updateItem(item.id, { title: e.target.value })}
                  />
                </label>
                <label>
                  Type
                  <select
                    value={item.assetType}
                    onChange={(e) =>
                      updateItem(item.id, { assetType: e.target.value, values: {} })
                    }
                  >
                    {assetTypes.map((type) => (
                      <option key={type.key} value={type.key}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </label>
                {(assetTypes.find((t) => t.key === item.assetType)?.fields ?? []).map(
                  (field) => (
                    <label key={field.key}>
                      {field.label}
                      {field.required ? " (required)" : ""}
                      {field.type === "select" ? (
                        <select
                          value={item.values[field.key] ?? ""}
                          onChange={(e) =>
                            updateItem(item.id, {
                              values: { ...item.values, [field.key]: e.target.value },
                            })
                          }
                        >
                          <option value="">Choose</option>
                          {(field.options ?? []).map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      ) : field.type === "boolean" ? (
                        <select
                          value={item.values[field.key] ?? ""}
                          onChange={(e) =>
                            updateItem(item.id, {
                              values: { ...item.values, [field.key]: e.target.value },
                            })
                          }
                        >
                          <option value="">Not set</option>
                          <option value="true">Yes</option>
                          <option value="false">No</option>
                        </select>
                      ) : (
                        <Input
                          type={field.type === "number" ? "number" : "text"}
                          value={item.values[field.key] ?? ""}
                          maxLength={field.type === "text" ? field.maxLength : undefined}
                          onChange={(e) =>
                            updateItem(item.id, {
                              values: { ...item.values, [field.key]: e.target.value },
                            })
                          }
                        />
                      )}
                    </label>
                  ),
                )}
                {item.duplicates.length > 0 ? (
                  <p role="status">
                    This file looks like {item.duplicates.length} existing asset
                    {item.duplicates.length === 1 ? "" : "s"}:{" "}
                    {item.duplicates.map((d) => d.title).join(", ")}. You can still
                    upload it.
                  </p>
                ) : null}
                <p aria-live="polite">
                  {statusLabel(item.status)}
                  {item.message ? ` ${item.message}` : ""}
                </p>
                {item.status === "done" ? null : (
                  <Button
                    variant="secondary"
                    disabled={item.status === "hashing" || item.status === "uploading"}
                    onClick={() => void uploadItem(item)}
                  >
                    {item.status === "error" ? "Retry upload" : "Upload"}
                  </Button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      ) : null}

      {hasUploadable ? (
        <Button onClick={() => void uploadAll()}>Upload all ready files</Button>
      ) : null}

      <h2>Library</h2>
      <div className="ep-asset-filters">
        <label>
          Type
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All</option>
            {assetTypes.map((type) => (
              <option key={type.key} value={type.key}>
                {type.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tag
          <Input value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} />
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
      {loading ? <p>Loading assets…</p> : null}
      {!loading && !error && assets.length === 0 ? (
        <p>No assets match these filters.</p>
      ) : null}

      <ul className="ep-asset-list">
        {assets.map((asset) => (
          <li key={asset.assetId}>
            <Card>
              <strong>{asset.title}</strong>{" "}
              <span>
                ({asset.assetType}, {asset.kind}, version {asset.currentVersion},{" "}
                {asset.status})
              </span>
              {Object.keys(asset.metadata).length > 0 ? (
                <dl>
                  {Object.entries(asset.metadata).map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{String(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {asset.status === "active" ? (
                <Button variant="ghost" onClick={() => void archive(asset.assetId)}>
                  Archive {asset.title}
                </Button>
              ) : null}
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

function statusLabel(status: QueueStatus): string {
  switch (status) {
    case "hashing":
      return "Checking file…";
    case "ready":
      return "Ready to upload.";
    case "uploading":
      return "Uploading…";
    case "done":
      return "Uploaded.";
    case "error":
      return "Upload failed.";
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
