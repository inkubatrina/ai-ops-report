import type { Metrics, NumberCheck } from "./types";

const DATE_RE =
  /\b\d{1,4}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{4}-\d{2}\b/g;

const NUMBER_RE =
  /(-?\d[\d\s\u00a0\u202f]*(?:[.,]\d+)?)\s*(%|тыс\.?|млн|млрд|k|m)?/gi;

const SCALES: Record<string, number> = {
  тыс: 1_000,
  "тыс.": 1_000,
  k: 1_000,
  млн: 1_000_000,
  m: 1_000_000,
  млрд: 1_000_000_000,
};

/** Все числа, которые реально есть в посчитанных метриках. */
export function collectMetricNumbers(metrics: Metrics): number[] {
  const numbers: number[] = [];

  const walk = (value: unknown): void => {
    if (typeof value === "number" && Number.isFinite(value)) {
      numbers.push(value);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (value && typeof value === "object") {
      Object.values(value).forEach(walk);
    }
  };

  walk(metrics);
  return numbers;
}

function toNumber(raw: string, scale?: string): number | null {
  const normalized = raw
    .replace(/[\s\u00a0\u202f]/g, "")
    .replace(",", ".");
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  const multiplier = scale ? SCALES[scale.toLowerCase()] : undefined;
  return multiplier ? value * multiplier : value;
}

function roundVariants(value: number): number[] {
  return [
    value,
    Math.round(value),
    Number(value.toFixed(1)),
    Number(value.toFixed(2)),
  ];
}

function isClose(a: number, b: number): boolean {
  const tolerance = Math.max(0.51, Math.abs(b) * 0.005);
  return Math.abs(a - b) <= tolerance;
}

/**
 * Проверка отчёта: каждое крупное число и каждый процент должны
 * встречаться среди посчитанных метрик. Всё остальное — потенциальная
 * галлюцинация модели.
 */
export function verifyNumbers(text: string, metrics: Metrics): NumberCheck {
  const allowed = collectMetricNumbers(metrics).flatMap(roundVariants);
  const cleaned = text.replace(DATE_RE, " ");
  const unverified: string[] = [];
  let total = 0;
  let verified = 0;

  for (const match of cleaned.matchAll(NUMBER_RE)) {
    const raw = match[1];
    const scale = match[2];
    const isPercent = scale === "%";
    const value = toNumber(raw, isPercent ? undefined : scale);

    if (value === null) continue;
    if (!isPercent) {
      if (Math.abs(value) < 100) continue;
      if (Number.isInteger(value) && value >= 1900 && value <= 2100) continue;
    }

    total += 1;
    if (allowed.some((candidate) => isClose(value, candidate))) {
      verified += 1;
    } else {
      unverified.push(`${raw}${scale ?? ""}`.trim());
    }
  }

  return {
    total,
    verified,
    unverified: [...new Set(unverified)].slice(0, 5),
  };
}
