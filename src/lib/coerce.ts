import type { ReportText } from "./types";

export class ReportFormatError extends Error {}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0)
    .slice(0, limit)
    .map((item) => item.replace(/^[-•*]\s*/, ""));
}

function stripFences(input: string): string {
  return input
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .trim();
}

/**
 * Модель может вернуть не JSON, лишние поля или пустые массивы.
 * Приводим ответ к известной форме, а не доверяем ему как есть.
 */
export function coerceReport(raw: unknown): ReportText {
  let data: unknown = raw;

  if (typeof raw === "string") {
    try {
      data = JSON.parse(stripFences(raw));
    } catch {
      throw new ReportFormatError("Модель вернула не JSON.");
    }
  }

  if (!data || typeof data !== "object") {
    throw new ReportFormatError("Модель вернула пустой ответ.");
  }

  const record = data as Record<string, unknown>;
  const headline = asString(record.headline).slice(0, 180);
  const summary = asString(record.summary).slice(0, 900);

  if (!headline && !summary) {
    throw new ReportFormatError("В ответе модели нет заголовка и описания.");
  }
  if (!summary) {
    throw new ReportFormatError("В ответе модели нет описания отчёта.");
  }

  const findings = asList(record.findings, 6);
  const risks = asList(record.risks, 5);
  const actions = asList(record.actions, 5);

  if (findings.length === 0) {
    throw new ReportFormatError("В ответе модели нет ни одного вывода.");
  }

  return {
    headline: headline || findings[0],
    summary,
    findings,
    risks,
    actions,
  };
}
