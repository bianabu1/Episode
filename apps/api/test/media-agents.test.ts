import { describe, expect, it } from 'vitest';
import { MEDIA_AGENTS, resolveMediaAgent, runMediaAgent, type MediaSubmitPort, type VerifiedProvider } from '../src/creative/media-agents.ts';
import { REQUIRED_FOR_ROUTING, type ProviderVerificationRecord } from '../src/providers/verification-record.ts';

const confirmed = { status: 'confirmed' as const, source: 'https://example.test/pricing', readOn: '2026-12-23' };
const routableRecord: ProviderVerificationRecord = {
  providerId: 'video-x',
  items: Object.fromEntries(REQUIRED_FOR_ROUTING.map((i) => [i, confirmed])),
  dataTermsVerified: true,
};
const unverifiedRecord: ProviderVerificationRecord = { providerId: 'video-y', items: {}, dataTermsVerified: false };

const recordingPort = (): MediaSubmitPort & { calls: string[] } => {
  const calls: string[] = [];
  return {
    calls,
    submit: async (providerId, kind) => {
      calls.push(`${providerId}:${kind}`);
      return { jobId: 'job-1' };
    },
  };
};

// EP-0604: a media agent runs only through a verified provider. With none verified every agent shows configuration required and
// no provider is called.
describe('media production agents (EP-0604)', () => {
  it('shows every agent as configuration required when no provider is verified', () => {
    for (const kind of Object.keys(MEDIA_AGENTS) as Array<keyof typeof MEDIA_AGENTS>) {
      expect(resolveMediaAgent(kind, [])).toEqual({ state: 'configuration_required', reason: 'no_verified_provider' });
    }
  });

  it('does not enable an agent from a provider whose record is not routable', () => {
    const providers: VerifiedProvider[] = [{ providerId: 'video-y', capabilities: [MEDIA_AGENTS.video], record: unverifiedRecord }];
    expect(resolveMediaAgent('video', providers).state).toBe('configuration_required');
  });

  it('enables an agent through a routable provider that offers its capability, and submits through that provider', async () => {
    const providers: VerifiedProvider[] = [{ providerId: 'video-x', capabilities: [MEDIA_AGENTS.video], record: routableRecord }];
    const port = recordingPort();
    expect(await runMediaAgent('video', { prompt: 'a bird' }, providers, port)).toEqual({ ok: true, providerId: 'video-x', jobId: 'job-1' });
    expect(port.calls).toEqual(['video-x:video']);
  });

  it('never touches the provider port for a disabled agent', async () => {
    const port = recordingPort();
    expect(await runMediaAgent('avatar', {}, [], port)).toEqual({ ok: false, reason: 'configuration_required' });
    expect(port.calls).toEqual([]);
  });
});
