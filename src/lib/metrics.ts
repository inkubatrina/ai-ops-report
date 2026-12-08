import { parseAmount, parseDate, monthKey, isoDate } from "./parse";
import { fmtDate, fmtMonth, fmtMoney } from "./format";
import type {
  Anomaly,
  Mapping,
  Metrics,
  QualityIssue,
  SeriesPoint,
} from "./types";

export class AnalysisError extends Error {}

export interface BuildMetricsInput {
  headers: string[];
  rows: Array<Record<string, string>>;
  mapping: Mapping;
}

function detectCurrency(rows: Array<Record<string, string>>, column: string | null): string {
  if (!column) return "₽";
  for (const row of rows) {
    const value = row[column] ?? "";
    if (value.includes("$")) return "$";
    if (value.includes("€")) return "€";
  }
  return "₽";
}

function groupTop(
  rows: Array<{ label: string; value: number }>,
  total: number,
  limit = 6,
): SeriesPoint[] {
  const groups = new Map<string, number>();
  for (const row of rows) {
    const label = row.label.trim();
    if (!label) continue;
    groups.set(label, (groups.get(label) ?? 0) + row.value);
  }
  return [...groups.entries()]
    .map(([label, value]) => ({
      label,
      value,
      share: total > 0 ? (value / total) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function buildMetrics(input: BuildMetricsInput): Metrics {
  const { rows, mapping } = input;

  if (rows.length === 0) {
    throw new AnalysisError("В файле нет строк с данными.");
  }
  if (!mapping.amount) {
    throw new AnalysisError(
      "Не нашёл колонку с суммой. Нужна колонка вроде «Сумма», «Выручка» или «Amount».",
    );
  }

  const currency = detectCurrency(rows, mapping.amount);

  let revenue = 0;
  let orders = 0;
  let quantity = 0;
  let missingAmount = 0;
  let badAmount = 0;
  let badDate = 0;
  let returnCount = 0;
  let returnAmount = 0;

  const seen = new Set<string>();
  let duplicates = 0;

  const monthGroups = new Map<string, number>();
  const categoryRows: Array<{ label: string; value: number }> = [];
  const productRows: Array<{ label: string; value: number }> = [];
  const managerRows: Array<{ label: string; value: number }> = [];
  const dates: Date[] = [];

  for (const row of rows) {
    const signature = Object.keys(row)
      .map((key) => row[key])
      .join("\u0001");
    if (seen.has(signature)) duplicates += 1;
    else seen.add(signature);

    const rawAmount = row[mapping.amount] ?? "";
    const amount = parseAmount(rawAmount);
    if (rawAmount.trim() === "") missingAmount += 1;
    else if (amount === null) badAmount += 1;

    let date: Date | null = null;
    if (mapping.date) {
      const rawDate = row[mapping.date] ?? "";
      date = parseDate(rawDate);
      if (rawDate.trim() !== "" && !date) badDate += 1;
      if (date) dates.push(date);
    }

    if (mapping.quantity) {
      const amountQuantity = parseAmount(row[mapping.quantity] ?? "");
      if (amountQuantity !== null && amountQuantity > 0) {
        quantity += amountQuantity;
      }
    }

    if (amount === null) continue;
    if (amount < 0) {
      returnCount += 1;
      returnAmount += Math.abs(amount);
      continue;
    }
    if (amount === 0) continue;

    revenue += amount;
    orders += 1;

    if (date) {
      const key = monthKey(date);
      monthGroups.set(key, (monthGroups.get(key) ?? 0) + amount);
    }
    if (mapping.category) {
      categoryRows.push({ label: row[mapping.category] ?? "", value: amount });
    }
    if (mapping.product) {
      productRows.push({ label: row[mapping.product] ?? "", value: amount });
    }
    if (mapping.manager) {
      managerRows.push({ label: row[mapping.manager] ?? "", value: amount });
    }
  }

  if (revenue <= 0 || orders === 0) {
    throw new AnalysisError(
      "Не удалось найти ни одной строки с положительной суммой. Проверьте колонку с суммой.",
    );
  }

  const byMonth: SeriesPoint[] = [...monthGroups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({
      label: fmtMonth(key),
      value,
      share: (value / revenue) * 100,
    }));

  const byCategory = groupTop(categoryRows, revenue);
  const byProduct = groupTop(productRows, revenue);
  const byManager = groupTop(managerRows, revenue, 4);

  const months = byMonth.length;
  const bestMonth =
    byMonth.length > 0
      ? byMonth.reduce((a, b) => (b.value > a.value ? b : a))
      : null;
  const worstMonth =
    byMonth.length > 1
      ? byMonth.reduce((a, b) => (b.value < a.value ? b : a))
      : null;

  let momChange: number | null = null;
  if (byMonth.length >= 2) {
    const previous = byMonth[byMonth.length - 2].value;
    const last = byMonth[byMonth.length - 1].value;
    if (previous > 0) momChange = ((last - previous) / previous) * 100;
  }

  const anomalies: Anomaly[] = [];
  if (byMonth.length >= 3) {
    const values = byMonth.map((point) => point.value);
    const med = median(values);
    if (med > 0) {
      const deviations = byMonth
        .map((point) => ({
          point,
          delta: (point.value - med) / med,
        }))
        .filter((item) => Math.abs(item.delta) >= 0.3)
        .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
        .slice(0, 2);
      for (const { point, delta } of deviations) {
        anomalies.push({
          label: point.label,
          value: point.value,
          expected: Math.round(med),
          deviationPct: delta * 100,
          direction: delta > 0 ? "up" : "down",
        });
      }
    }
  }

  const quality: QualityIssue[] = [];
  if (missingAmount > 0) {
    quality.push({
      kind: "missing-amount",
      message: `Строк без суммы: ${missingAmount}. Они не вошли в расчёт.`,
      count: missingAmount,
    });
  }
  if (badAmount > 0) {
    quality.push({
      kind: "bad-amount",
      message: `Не удалось разобрать сумму в строках: ${badAmount}.`,
      count: badAmount,
    });
  }
  if (returnCount > 0) {
    quality.push({
      kind: "negative-amount",
      message: `Возвратов: ${returnCount} на ${fmtMoney(returnAmount, currency)}. В выручку не включены.`,
      count: returnCount,
    });
  }
  if (duplicates > 0) {
    quality.push({
      kind: "duplicates",
      message: `Полных дублей в выгрузке: ${duplicates}. Проверьте, не задвоены ли заказы.`,
      count: duplicates,
    });
  }
  if (mapping.date && badDate > 0) {
    quality.push({
      kind: "bad-date",
      message: `Не удалось разобрать дату в строках: ${badDate}.`,
      count: badDate,
    });
  }
  if (!mapping.date) {
    quality.push({
      kind: "no-date",
      message: "Нет колонки с датой — динамика по месяцам недоступна.",
      count: 0,
    });
  }
  if (rows.length < 10) {
    quality.push({
      kind: "few-rows",
      message: `Строк меньше 10 — выводы могут быть ненадёжны.`,
      count: rows.length,
    });
  }

  const sortedDates = dates.sort((a, b) => a.getTime() - b.getTime());
  const period =
    sortedDates.length > 0
      ? {
          from: fmtDate(isoDate(sortedDates[0])),
          to: fmtDate(isoDate(sortedDates[sortedDates.length - 1])),
        }
      : null;

  return {
    rows: rows.length,
    usedRows: orders,
    months,
    revenue,
    orders,
    avgOrder: revenue / orders,
    quantity,
    returns: { count: returnCount, amount: returnAmount },
    period,
    momChange,
    byMonth,
    byCategory,
    byProduct,
    byManager,
    bestMonth,
    worstMonth,
    anomalies,
    quality,
    mapping,
    currency,
  };
}
