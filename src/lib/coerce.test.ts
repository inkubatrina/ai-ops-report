import { describe, expect, it } from "vitest";
import { coerceReport, ReportFormatError } from "./coerce";

describe("coerceReport", () => {
  it("разбирает JSON в markdown-обёртке", () => {
    const report = coerceReport(`\`\`\`json
{
  "headline": "Выручка выросла",
  "summary": "Короткое описание.",
  "findings": ["Факт 1", "- Факт 2"],
  "risks": ["Риск"],
  "actions": ["Действие"]
}
\`\`\``);
    expect(report.headline).toBe("Выручка выросла");
    expect(report.findings).toEqual(["Факт 1", "Факт 2"]);
  });

  it("принимает уже разобранный объект", () => {
    const report = coerceReport({
      headline: "Заголовок",
      summary: "Описание",
      findings: ["Факт"],
      risks: [],
      actions: [],
    });
    expect(report.risks).toEqual([]);
  });

  it("не падает, если заголовка нет, но есть выводы", () => {
    const report = coerceReport({
      summary: "Описание",
      findings: ["Первый факт"],
    });
    expect(report.headline).toBe("Первый факт");
  });

  it("отбрасывает пустые и нестроковые пункты", () => {
    const report = coerceReport({
      headline: "Заголовок",
      summary: "Описание",
      findings: ["Факт", "", 42, null, "  "],
    });
    expect(report.findings).toEqual(["Факт"]);
  });

  it("кидает понятную ошибку на мусор", () => {
    expect(() => coerceReport("не json")).toThrow(ReportFormatError);
    expect(() => coerceReport({ headline: "Только заголовок" })).toThrow(
      ReportFormatError,
    );
    expect(() =>
      coerceReport({ headline: "Заголовок", summary: "Описание", findings: [] }),
    ).toThrow(/ни одного вывода/i);
  });
});
