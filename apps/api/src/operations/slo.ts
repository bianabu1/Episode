// Observability and on-call (EP-1206, guide section 12). Service level objectives are measured by error budget burn. The burn rate
// is how fast the budget is being used compared with the rate that would exhaust it exactly at the end of the window. A fast burn
// pages on-call. A slow burn opens a ticket. Burn is computed from counted good and bad events, never from averages.

export interface SloWindow {
  good: number;
  bad: number;
}

export function burnRate(window: SloWindow, objective: number): number | null {
  const total = window.good + window.bad;
  if (total === 0) return null;
  if (objective <= 0 || objective >= 1) throw new RangeError('objective must be between 0 and 1 exclusive');
  const errorRate = window.bad / total;
  const allowedErrorRate = 1 - objective;
  return errorRate / allowedErrorRate;
}

export type Alert = 'none' | 'ticket' | 'page';

// Multi-window rule: page only when both the short and the long window burn fast, which filters brief spikes. A sustained slow
// burn in the long window opens a ticket.
export function sloAlert(input: { short: SloWindow; long: SloWindow; objective: number }): { alert: Alert; shortBurn: number | null; longBurn: number | null } {
  const shortBurn = burnRate(input.short, input.objective);
  const longBurn = burnRate(input.long, input.objective);
  if (shortBurn !== null && longBurn !== null && shortBurn >= 14.4 && longBurn >= 14.4) return { alert: 'page', shortBurn, longBurn };
  if (longBurn !== null && longBurn >= 3) return { alert: 'ticket', shortBurn, longBurn };
  return { alert: 'none', shortBurn, longBurn };
}
