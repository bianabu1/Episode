// Regeneration policy (EP-0614, guide section 17.5). A rejected output is regenerated at most maxAttempts times.
// Each retry records the reason (the findings that caused it) and suggests a provider that has not been tried
// yet, when one exists. When the cap is reached the task stops, so regeneration is never unbounded.

import type { Finding } from './quality-gate.ts';

export interface RegenerationInput {
  attemptsUsed: number;
  maxAttempts: number;
  providersTried: readonly string[];
  candidateProviders: readonly string[]; // providers that support this content type, in preference order
  findings: readonly Finding[];
}

export type RegenerationPlan =
  | { action: 'regenerate'; suggestedProvider: string | null; reason: string }
  | { action: 'stop'; reason: string };

export function planRegeneration(input: RegenerationInput): RegenerationPlan {
  if (input.attemptsUsed >= input.maxAttempts) {
    return { action: 'stop', reason: `regeneration cap of ${input.maxAttempts} reached` };
  }
  const checks = [...new Set(input.findings.map((f) => f.check))].sort();
  const reason = checks.length > 0 ? `regenerating after: ${checks.join(', ')}` : 'regenerating after a rejected output';
  const untried = input.candidateProviders.find((provider) => !input.providersTried.includes(provider));
  return { action: 'regenerate', suggestedProvider: untried ?? null, reason };
}
