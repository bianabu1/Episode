// Customer-visible correction (EP-1003, guide section 10). When an insight or a figure is wrong, the original is never overwritten.
// A correction is appended with its reason and the figure it replaces, and the customer sees the corrected value together with a
// note that it was corrected. Both the original and the correction stay in the record.

export interface CorrectableFigure {
  id: string;
  current: number;
  history: readonly Correction[];
}

export interface Correction {
  at: string;
  from: number;
  to: number;
  reason: string;
  by: string;
}

export function correctFigure(figure: CorrectableFigure, to: number, reason: string, by: string, at: string): CorrectableFigure {
  if (reason.trim() === '') throw new Error('a correction needs a reason');
  if (!Number.isFinite(to)) throw new Error('a correction needs a finite value');
  if (to === figure.current) throw new Error('the correction does not change the value');
  return { ...figure, current: to, history: [...figure.history, { at, from: figure.current, to, reason, by }] };
}

export function customerView(figure: CorrectableFigure): { value: number; correctedNote: string | null } {
  if (figure.history.length === 0) return { value: figure.current, correctedNote: null };
  const last = figure.history[figure.history.length - 1]!;
  return { value: figure.current, correctedNote: `Corrected on ${last.at.slice(0, 10)}: ${last.reason}` };
}
