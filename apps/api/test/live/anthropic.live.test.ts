import { describe, expect, it } from 'vitest';
import { createAnthropicAdapter } from '../../src/providers/anthropic-adapter.ts';

// EP-0408 live check. Runs only when ANTHROPIC_API_KEY, EPISODE_ANTHROPIC_MODEL and
// EPISODE_ANTHROPIC_PRICE_CENTS_PER_OUTPUT_TOKEN are set, and is skipped otherwise. A skipped run is
// NOT verification. EP-0408 closes only when this test passes with a real key, and the usage and cost
// it records are kept as evidence.

const apiKey = process.env.ANTHROPIC_API_KEY;
const model = process.env.EPISODE_ANTHROPIC_MODEL;
const priceCentsPerOutputToken = Number(process.env.EPISODE_ANTHROPIC_PRICE_CENTS_PER_OUTPUT_TOKEN);

const liveEnabled = Boolean(apiKey && model && Number.isFinite(priceCentsPerOutputToken));

describe.skipIf(!liveEnabled)('Anthropic live sandbox run (EP-0408)', () => {
  it('completes one real call and reports usage and cost', async () => {
    const adapter = createAnthropicAdapter({
      apiKey: apiKey!,
      model: model!,
      maxTokens: 32,
      priceCentsPerOutputToken,
      timeoutMs: 60_000,
    });
    const { jobId } = await adapter.submit({ idempotencyKey: `ep-0408-${Date.now()}`, prompt: 'Reply with the word OK.' });
    expect((await adapter.result(jobId)).toString('utf8').trim().length).toBeGreaterThan(0);
    const usage = await adapter.usage(jobId);
    expect(usage.units).toBeGreaterThan(0);
    expect(usage.costUsdCents).toBeGreaterThanOrEqual(0);
  }, 90_000);
});
