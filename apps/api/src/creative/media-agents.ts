import { checkRoutable, type ProviderVerificationRecord } from '../providers/verification-record.ts';

// Media production agents (EP-0604). Each agent maps to one media capability. An agent is enabled only when a provider that offers
// the capability has a routable verification record (EP-0412). Otherwise it shows "configuration required" and cannot submit work:
// no provider is called. The check runs on every request, so a record that stops being routable disables the agent again.

export const MEDIA_AGENTS = {
  image: 'image_generation',
  video: 'video_generation',
  voice: 'speech',
  avatar: 'avatar',
  audio: 'audio',
  editing: 'editing',
  rendering: 'rendering',
  localization: 'translation',
} as const;
export type MediaAgentKind = keyof typeof MEDIA_AGENTS;
export type MediaCapability = (typeof MEDIA_AGENTS)[MediaAgentKind];

export interface VerifiedProvider {
  providerId: string;
  capabilities: readonly MediaCapability[];
  record: ProviderVerificationRecord;
}

export type AgentState =
  | { state: 'enabled'; providerId: string }
  | { state: 'configuration_required'; reason: 'no_verified_provider' };

export function resolveMediaAgent(kind: MediaAgentKind, providers: readonly VerifiedProvider[]): AgentState {
  const capability = MEDIA_AGENTS[kind];
  const provider = providers.find((p) => p.capabilities.includes(capability) && checkRoutable(p.record).routable);
  return provider ? { state: 'enabled', providerId: provider.providerId } : { state: 'configuration_required', reason: 'no_verified_provider' };
}

export interface MediaSubmitPort {
  submit(providerId: string, kind: MediaAgentKind, payload: Readonly<Record<string, unknown>>): Promise<{ jobId: string }>;
}

export type MediaRunResult =
  | { ok: true; providerId: string; jobId: string }
  | { ok: false; reason: 'configuration_required' };

// Submits work only through an enabled agent. A disabled agent returns before the port is touched.
export async function runMediaAgent(
  kind: MediaAgentKind,
  payload: Readonly<Record<string, unknown>>,
  providers: readonly VerifiedProvider[],
  port: MediaSubmitPort,
): Promise<MediaRunResult> {
  const agent = resolveMediaAgent(kind, providers);
  if (agent.state !== 'enabled') return { ok: false, reason: 'configuration_required' };
  const { jobId } = await port.submit(agent.providerId, kind, payload);
  return { ok: true, providerId: agent.providerId, jobId };
}
