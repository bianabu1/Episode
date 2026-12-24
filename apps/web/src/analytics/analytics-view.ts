// Analytics Center view model (EP-0805). Shows each indicator with its formula and inputs, and each metric with its source and
// freshness. A metric the platform does not provide appears as absent with its explanation. Nothing is estimated silently.

export interface IndicatorView {
  name: string;
  formula: string;
  inputs: readonly string[];
  value: number | null;
}

export interface MetricView {
  metric: string;
  value: number | null;
  source: string | null;
  freshness: 'fresh' | 'stale' | null;
  explanation: string | null;
}

export interface AnalyticsView {
  indicators: Array<IndicatorView & { display: string }>;
  metrics: MetricView[];
}

export function buildAnalyticsView(indicators: readonly IndicatorView[], metrics: readonly MetricView[]): AnalyticsView {
  return {
    indicators: indicators.map((i) => ({ ...i, display: i.value === null ? 'Not available: an input is missing' : i.value.toFixed(2) })),
    metrics: [...metrics],
  };
}
