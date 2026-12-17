// One owner component per concept (blueprint 30.7). `planned` means the owner is not built yet.
export const CONCEPTS = [
  { concept: 'status-badge', owner: 'Badge', state: 'built' },
  { concept: 'approval-panel', owner: 'ApprovalPanel', state: 'planned' },
  { concept: 'cost-estimate', owner: 'CostEstimate', state: 'planned' },
  { concept: 'job-card', owner: 'JobCard', state: 'planned' },
  { concept: 'media-preview', owner: 'MediaPreview', state: 'planned' },
  { concept: 'state-template', owner: 'StateTemplate', state: 'planned' },
  { concept: 'destructive-confirm', owner: 'DestructiveConfirm', state: 'planned' },
  { concept: 'agent-identity', owner: 'AgentIdentityCard', state: 'planned' },
  { concept: 'freshness-label', owner: 'FreshnessLabel', state: 'planned' },
  { concept: 'comment-rail', owner: 'CommentRail', state: 'planned' },
] as const;
