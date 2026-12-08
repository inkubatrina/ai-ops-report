import type { Metrics } from "./types";

/**
 * Компактная выжимка фактов для LLM.
 * Модель получает уже посчитанные числа и не должна считать сама.
 */
export function buildFactSheet(metrics: Metrics) {
  const round = (value: number) => Math.round(value);
  const round1 = (value: number) => Math.round(value * 10) / 10;

  return {
    instruction:
      "Все числа ниже уже посчитаны. Используй только их, не пересчитывай и не придумывай новые.",
    period: metrics.period,
    currency: metrics.currency,
    revenue: round(metrics.revenue),
    orders: metrics.orders,
    avgOrder: round(metrics.avgOrder),
    quantity: round(metrics.quantity),
    returns: {
      count: metrics.returns.count,
      amount: round(metrics.returns.amount),
    },
    momChangePct:
      metrics.momChange === null ? null : round1(metrics.momChange),
    months: metrics.byMonth.map((point) => ({
      label: point.label,
      revenue: round(point.value),
      sharePct: round1(point.share),
    })),
    categories: metrics.byCategory.map((point) => ({
      label: point.label,
      revenue: round(point.value),
      sharePct: round1(point.share),
    })),
    products: metrics.byProduct.map((point) => ({
      label: point.label,
      revenue: round(point.value),
      sharePct: round1(point.share),
    })),
    managers: metrics.byManager.map((point) => ({
      label: point.label,
      revenue: round(point.value),
      sharePct: round1(point.share),
    })),
    bestMonth: metrics.bestMonth
      ? { label: metrics.bestMonth.label, revenue: round(metrics.bestMonth.value) }
      : null,
    worstMonth: metrics.worstMonth
      ? { label: metrics.worstMonth.label, revenue: round(metrics.worstMonth.value) }
      : null,
    anomalies: metrics.anomalies.map((item) => ({
      label: item.label,
      revenue: round(item.value),
      median: round(item.expected),
      deviationPct: round1(item.deviationPct),
    })),
    dataQuality: metrics.quality.map((issue) => ({
      issue: issue.message,
      count: issue.count,
    })),
    coverage: {
      totalRows: metrics.rows,
      usedRows: metrics.usedRows,
      months: metrics.months,
      periodLabel:
        metrics.period !== null
          ? `${metrics.period.from} — ${metrics.period.to}`
          : "даты не указаны",
    },
  };
}

export type FactSheet = ReturnType<typeof buildFactSheet>;
