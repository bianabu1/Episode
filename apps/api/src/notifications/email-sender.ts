// Provider boundary for outbound email (EP-0310, ADR 0036). The real provider adapter
// is chosen later (EP-0009). Callers must not put provider output into stored state.

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

// In-memory double for tests and local runs. `failFor` simulates provider rejection
// for specific recipients.
export function createMemoryEmailSender(options: { failFor?: string[] } = {}) {
  const failing = new Set(options.failFor ?? []);
  const sent: EmailMessage[] = [];
  const sender: EmailSender & { sent: EmailMessage[] } = {
    sent,
    async send(message) {
      if (failing.has(message.to)) {
        throw new Error('simulated provider rejection');
      }
      sent.push(message);
    },
  };
  return sender;
}
