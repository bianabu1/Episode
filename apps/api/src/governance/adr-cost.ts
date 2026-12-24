// ADR and audit checks (EP-1108, guide sections 11 and 12). An architecture decision record must state its status, context, decision
// and consequences, so a reviewer can see what was decided and why. The check reports missing sections by name. The infrastructure
// cost view adds cost lines by component and reports the total, so nothing is hidden inside a single figure.

export const ADR_REQUIRED_SECTIONS = ['Status', 'Context', 'Decision', 'Consequences'] as const;

export function adrProblems(markdown: string): string[] {
  const headings = new Set([...markdown.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1]!.trim()));
  return ADR_REQUIRED_SECTIONS.filter((section) => !headings.has(section)).map((section) => `missing section: ${section}`);
}

export interface CostLine {
  component: string;
  monthlyCents: number;
}

export function infrastructureCostView(lines: readonly CostLine[]): { total: number; lines: CostLine[] } {
  if (lines.some((l) => !Number.isInteger(l.monthlyCents) || l.monthlyCents < 0)) {
    throw new RangeError('every cost line must be a whole, non-negative number of cents');
  }
  return {
    total: lines.reduce((sum, l) => sum + l.monthlyCents, 0),
    lines: [...lines].sort((a, b) => b.monthlyCents - a.monthlyCents || a.component.localeCompare(b.component)),
  };
}
