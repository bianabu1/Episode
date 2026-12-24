// Onboarding analytics view model (EP-1114). A funnel of steps with the count reaching each step and the drop from the step before.
// A step with no prior count shows no drop rather than a misleading figure.

export interface FunnelStep {
  name: string;
  reached: number | null;
}

export interface FunnelRow {
  name: string;
  reached: string;
  dropFromPrevious: string;
}

export function buildFunnelView(steps: readonly FunnelStep[]): FunnelRow[] {
  return steps.map((step, index) => {
    const previous = index === 0 ? null : steps[index - 1]!.reached;
    let drop = 'n/a';
    if (index > 0 && previous !== null && previous > 0 && step.reached !== null) {
      drop = `${Math.round(((previous - step.reached) / previous) * 100)}%`;
    }
    return {
      name: step.name,
      reached: step.reached === null ? 'No data yet' : String(step.reached),
      dropFromPrevious: drop,
    };
  });
}
