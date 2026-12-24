// Performance budgets (EP-1304, guide section 13). Each performance target is a budget with a limit. A measured value above the
// limit fails the budget. A budget with no measurement fails too, because an unmeasured budget is not a passed one.

export interface PerformanceBudget {
  name: string;
  limit: number;
  unit: 'ms' | 'bytes' | 'requests_per_second';
  direction: 'max' | 'min';
}

export interface BudgetResult {
  name: string;
  passed: boolean;
  measured: number | null;
  limit: number;
  reason: string;
}

export function evaluateBudgets(budgets: readonly PerformanceBudget[], measured: Readonly<Record<string, number>>): BudgetResult[] {
  return budgets.map((budget) => {
    const value = measured[budget.name];
    if (value === undefined) return { name: budget.name, passed: false, measured: null, limit: budget.limit, reason: 'not measured' };
    const passed = budget.direction === 'max' ? value <= budget.limit : value >= budget.limit;
    return {
      name: budget.name,
      passed,
      measured: value,
      limit: budget.limit,
      reason: passed ? 'within budget' : `${value} ${budget.unit} is outside the ${budget.direction === 'max' ? 'maximum' : 'minimum'} of ${budget.limit}`,
    };
  });
}
