// Customer-facing production view (EP-0615, guide section 17 and blueprint transparency rules). The view is built
// from an explicit allow-list of fields. Provider credentials, internal costs, routing weights and internal failure
// codes never reach the customer. Provider names appear only when the owner enables them. An ETA is shown only when
// recent history is stable enough to support it; otherwise the customer sees that no estimate is available.

export type InternalSceneStatus = 'queued' | 'generating' | 'quality_check' | 'human_review' | 'ready' | 'failed';
export type InternalRegenerationOption = 'regenerate' | 'regenerate_with_alternative_provider';

export interface InternalScene {
  id: string;
  name: string;
  status: InternalSceneStatus;
  progress: number; // 0 to 1
  providerId: string;
  costUsdCents: number;
  creditsConsumed: number;
  routingWeight: number;
  recentDurationsSeconds: readonly number[];
  failureCode: string | null;
  regenerationOptions: readonly InternalRegenerationOption[];
}

export type CustomerEta = { available: true; seconds: number } | { available: false };

export interface CustomerScene {
  id: string;
  name: string;
  status: string;
  progressPercent: number;
  eta: CustomerEta;
  creditsConsumed: number;
  notice: string | null;
  regenerationOptions: readonly string[];
  providerName?: string;
}

export const MIN_ETA_SAMPLES = 5;
export const MAX_ETA_SPREAD = 1.5; // slowest recent run over fastest recent run

const CUSTOMER_STATUS: Record<InternalSceneStatus, string> = {
  queued: 'Waiting',
  generating: 'Generating',
  quality_check: 'Checking quality',
  human_review: 'Awaiting review',
  ready: 'Ready',
  failed: 'Needs attention',
};

const FAILURE_NOTICES: Record<string, string> = {
  rate_limited: 'Our generation service is busy. We will retry automatically.',
  unavailable: 'Our generation service is temporarily unavailable. We will retry automatically.',
  quality_rejected: 'This version did not meet our quality standards.',
};
const DEFAULT_FAILURE_NOTICE = 'This scene could not be completed.';

const REGENERATION_LABELS: Record<InternalRegenerationOption, string> = {
  regenerate: 'Regenerate this scene',
  regenerate_with_alternative_provider: 'Regenerate with another option',
};

// An ETA is reliable only when the history has enough runs and the runs are close in duration. The estimate is the
// mean remaining time, so it never claims precision the data does not support.
export function reliableEta(recentDurationsSeconds: readonly number[], progress: number): CustomerEta {
  if (recentDurationsSeconds.length < MIN_ETA_SAMPLES) return { available: false };
  const fastest = Math.min(...recentDurationsSeconds);
  const slowest = Math.max(...recentDurationsSeconds);
  if (fastest <= 0 || slowest / fastest > MAX_ETA_SPREAD) return { available: false };
  const mean = recentDurationsSeconds.reduce((sum, s) => sum + s, 0) / recentDurationsSeconds.length;
  return { available: true, seconds: Math.ceil(mean * (1 - progress)) };
}

export function toCustomerScene(scene: InternalScene, options: { showProviderNames: boolean }): CustomerScene {
  const eta: CustomerEta =
    scene.status === 'ready'
      ? { available: true, seconds: 0 }
      : scene.status === 'queued' || scene.status === 'generating' || scene.status === 'quality_check'
        ? reliableEta(scene.recentDurationsSeconds, scene.progress)
        : { available: false };
  const view: CustomerScene = {
    id: scene.id,
    name: scene.name,
    status: CUSTOMER_STATUS[scene.status],
    progressPercent: Math.round(Math.min(1, Math.max(0, scene.progress)) * 100),
    eta,
    creditsConsumed: scene.creditsConsumed,
    notice: scene.status === 'failed' ? (FAILURE_NOTICES[scene.failureCode ?? ''] ?? DEFAULT_FAILURE_NOTICE) : null,
    regenerationOptions: scene.status === 'failed' ? scene.regenerationOptions.map((o) => REGENERATION_LABELS[o]) : [],
  };
  if (options.showProviderNames) view.providerName = scene.providerId;
  return view;
}
