// Agency delivery finance (EP-0909, guide section 9, agency). Agencies buy generation on behalf of clients. Each client is billed
// for what that client used, plus the agency's margin, and pass-through costs are shown separately from the agency's own fee.
// A client's invoice total must equal the sum of its lines, so nothing is hidden in rounding.

export interface DeliveryLine {
  clientId: string;
  description: string;
  passThroughCents: number; // cost of work done for the client
  marginBps: number; // agency margin in basis points, 1000 = 10 percent
}

export interface ClientInvoice {
  clientId: string;
  passThroughCents: number;
  agencyFeeCents: number;
  totalCents: number;
}

export function invoiceByClient(lines: readonly DeliveryLine[]): ClientInvoice[] {
  const byClient = new Map<string, ClientInvoice>();
  for (const line of lines) {
    if (!Number.isInteger(line.passThroughCents) || line.passThroughCents < 0) throw new RangeError('pass-through cost must be whole, non-negative cents');
    if (!Number.isInteger(line.marginBps) || line.marginBps < 0) throw new RangeError('margin must be a whole, non-negative number of basis points');
    const fee = Math.round((line.passThroughCents * line.marginBps) / 10_000);
    const current = byClient.get(line.clientId) ?? { clientId: line.clientId, passThroughCents: 0, agencyFeeCents: 0, totalCents: 0 };
    current.passThroughCents += line.passThroughCents;
    current.agencyFeeCents += fee;
    current.totalCents = current.passThroughCents + current.agencyFeeCents;
    byClient.set(line.clientId, current);
  }
  return [...byClient.values()].sort((a, b) => a.clientId.localeCompare(b.clientId));
}
