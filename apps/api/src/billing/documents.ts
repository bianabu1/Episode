// Communication and financial-document controls (EP-1110, guide section 11). Invoices and credit notes are numbered in one unbroken
// sequence per series. An issued document is never edited or deleted; a change is made by issuing a credit note and a replacement.
// Customer communication that quotes a figure must quote the figure the document holds.

export interface IssuedDocument {
  series: string;
  number: number;
  kind: 'invoice' | 'credit_note';
  totalCents: number;
  issuedAt: string;
}

export interface DocumentRegister {
  issue(series: string, kind: IssuedDocument['kind'], totalCents: number, at: string): IssuedDocument;
  documents(series: string): readonly IssuedDocument[];
  edit(series: string, number: number): never;
}

export function createDocumentRegister(): DocumentRegister {
  const bySeries = new Map<string, IssuedDocument[]>();
  return {
    issue(series, kind, totalCents, at) {
      if (!Number.isInteger(totalCents)) throw new Error('a document total must be whole cents');
      const list = bySeries.get(series) ?? [];
      const doc: IssuedDocument = { series, number: list.length + 1, kind, totalCents, issuedAt: at };
      bySeries.set(series, [...list, doc]);
      return doc;
    },
    documents(series) {
      return [...(bySeries.get(series) ?? [])];
    },
    edit(series, number) {
      throw new Error(`document ${series}-${number} is issued and cannot be edited; issue a credit note instead`);
    },
  };
}

// A credit note reduces an invoice by exactly its amount. A credit above the invoice total is refused.
export function creditNoteFor(invoice: IssuedDocument, amountCents: number, register: DocumentRegister, at: string): IssuedDocument {
  if (invoice.kind !== 'invoice') throw new Error('a credit note can only correct an invoice');
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > invoice.totalCents) {
    throw new Error('a credit note must be a positive amount no larger than the invoice');
  }
  return register.issue(invoice.series, 'credit_note', amountCents, at);
}
