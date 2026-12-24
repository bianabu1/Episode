// Versioned series documents with approval history (EP-0602). Scripts, storyboards and episodes are versioned. An
// approval records the exact version of the document and of every document it depends on. When a dependency changes,
// the approval no longer matches the current versions, so it is invalid until someone approves again. Nothing is
// deleted: earlier versions and approvals stay in the history.

export interface DocumentVersion {
  docId: string;
  version: number;
  content: string;
  createdAt: string; // ISO timestamp
}

export interface Approval {
  docId: string;
  approvedVersion: number;
  dependencyVersions: Readonly<Record<string, number>>;
  approver: string;
  approvedAt: string;
}

export interface VersionedDocumentStore {
  create(docId: string, content: string, at: string, dependsOn?: readonly string[]): DocumentVersion;
  edit(docId: string, content: string, at: string): DocumentVersion;
  approve(docId: string, approver: string, at: string): Approval;
  currentVersion(docId: string): number;
  isApprovalValid(docId: string): boolean;
  history(docId: string): readonly DocumentVersion[];
  approvalHistory(docId: string): readonly Approval[];
  children(parentId: string): string[];
}

export function createVersionedDocumentStore(): VersionedDocumentStore {
  const versions = new Map<string, DocumentVersion[]>();
  const dependencies = new Map<string, readonly string[]>();
  const approvals = new Map<string, Approval[]>();

  const current = (docId: string): number => {
    const list = versions.get(docId);
    if (!list) throw new Error(`unknown document ${docId}`);
    return list[list.length - 1]!.version;
  };

  // The dependency snapshot an approval would record: the current version of this document and of each dependency.
  const snapshot = (docId: string): Record<string, number> => {
    const result: Record<string, number> = {};
    for (const dep of dependencies.get(docId) ?? []) result[dep] = current(dep);
    return result;
  };

  return {
    create(docId, content, at, dependsOn = []) {
      if (versions.has(docId)) throw new Error(`document ${docId} already exists`);
      for (const dep of dependsOn) current(dep); // throws for an unknown dependency
      dependencies.set(docId, [...dependsOn]);
      const first: DocumentVersion = { docId, version: 1, content, createdAt: at };
      versions.set(docId, [first]);
      return first;
    },
    edit(docId, content, at) {
      const list = versions.get(docId);
      if (!list) throw new Error(`unknown document ${docId}`);
      const next: DocumentVersion = { docId, version: list[list.length - 1]!.version + 1, content, createdAt: at };
      list.push(next);
      return next;
    },
    approve(docId, approver, at) {
      const approval: Approval = {
        docId,
        approvedVersion: current(docId),
        dependencyVersions: snapshot(docId),
        approver,
        approvedAt: at,
      };
      approvals.set(docId, [...(approvals.get(docId) ?? []), approval]);
      return approval;
    },
    currentVersion: current,
    isApprovalValid(docId) {
      const latest = (approvals.get(docId) ?? []).at(-1);
      if (!latest) return false;
      if (latest.approvedVersion !== current(docId)) return false;
      return Object.entries(latest.dependencyVersions).every(([dep, version]) => current(dep) === version);
    },
    history(docId) {
      return [...(versions.get(docId) ?? [])];
    },
    approvalHistory(docId) {
      return [...(approvals.get(docId) ?? [])];
    },
    children(parentId) {
      return [...dependencies.entries()].filter(([, deps]) => deps.includes(parentId)).map(([id]) => id);
    },
  };
}
