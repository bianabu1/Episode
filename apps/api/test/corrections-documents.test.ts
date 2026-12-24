import { describe, expect, it } from 'vitest';
import { type CorrectableFigure, correctFigure, customerView } from '../src/insights/corrections.ts';
import { createDocumentRegister, creditNoteFor } from '../src/billing/documents.ts';

// EP-1003: a correction keeps the original, the customer sees the corrected figure with its note.
// EP-1110: issued documents are numbered in an unbroken series, never edited; a change is a credit note.

describe('customer-visible correction (EP-1003)', () => {
  const figure: CorrectableFigure = { id: 'videos-made', current: 12, history: [] };

  it('keeps the original value in the history when a figure is corrected', () => {
    const corrected = correctFigure(figure, 10, 'two duplicate jobs were counted', 'analyst-1', '2026-06-03T09:00:00Z');
    expect(corrected.current).toBe(10);
    expect(corrected.history).toEqual([{ at: '2026-06-03T09:00:00Z', from: 12, to: 10, reason: 'two duplicate jobs were counted', by: 'analyst-1' }]);
  });

  it('shows the customer the corrected value with a note saying why', () => {
    const corrected = correctFigure(figure, 10, 'duplicate jobs', 'analyst-1', '2026-06-03T09:00:00Z');
    expect(customerView(corrected)).toEqual({ value: 10, correctedNote: 'Corrected on 2026-06-03: duplicate jobs' });
    expect(customerView(figure)).toEqual({ value: 12, correctedNote: null });
  });

  it('refuses a correction with no reason, or one that changes nothing', () => {
    expect(() => correctFigure(figure, 10, ' ', 'a', '2026-06-03T09:00:00Z')).toThrow(/needs a reason/);
    expect(() => correctFigure(figure, 12, 'same', 'a', '2026-06-03T09:00:00Z')).toThrow(/does not change/);
  });
});

describe('communication and financial-document controls (EP-1110)', () => {
  it('numbers issued documents in an unbroken sequence per series', () => {
    const register = createDocumentRegister();
    expect(register.issue('INV', 'invoice', 10_000, '2026-06-01').number).toBe(1);
    expect(register.issue('INV', 'invoice', 2_500, '2026-06-02').number).toBe(2);
    expect(register.issue('CRN', 'credit_note', 100, '2026-06-02').number).toBe(1);
  });

  it('never edits an issued document, and corrects it with a credit note instead', () => {
    const register = createDocumentRegister();
    const invoice = register.issue('INV', 'invoice', 10_000, '2026-06-01');
    expect(() => register.edit('INV', invoice.number)).toThrow(/cannot be edited; issue a credit note/);
    const note = creditNoteFor(invoice, 2_000, register, '2026-06-05');
    expect(note).toMatchObject({ kind: 'credit_note', totalCents: 2_000, series: 'INV' });
    expect(register.documents('INV')).toHaveLength(2);
  });

  it('refuses a credit note larger than the invoice, or one for a credit note', () => {
    const register = createDocumentRegister();
    const invoice = register.issue('INV', 'invoice', 10_000, '2026-06-01');
    expect(() => creditNoteFor(invoice, 10_001, register, '2026-06-05')).toThrow(/no larger than the invoice/);
    const note = creditNoteFor(invoice, 1_000, register, '2026-06-05');
    expect(() => creditNoteFor(note, 500, register, '2026-06-06')).toThrow(/only correct an invoice/);
  });
});
