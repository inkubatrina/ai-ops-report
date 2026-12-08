import { describe, expect, it } from "vitest";
import { parseCsv, toRecords } from "./csv";
import { inferMapping } from "./infer";
import { buildMetrics } from "./metrics";
import { buildFactSheet } from "./facts";
import { generateDemoReport } from "./demo";
import { verifyNumbers } from "./validate";
import { SAMPLE_CSV } from "./sample";

function fixture() {
  const parsed = parseCsv(SAMPLE_CSV);
  const rows = toRecords(parsed.headers, parsed.rows);
  const { mapping } = inferMapping(parsed.headers, rows);
  const metrics = buildMetrics({ headers: parsed.headers, rows, mapping });
  return { metrics, facts: buildFactSheet(metrics) };
}

function allText(report: ReturnType<typeof generateDemoReport>): string {
  return [
    report.headline,
    report.summary,
    ...report.findings,
    ...report.risks,
    ...report.actions,
  ].join("\n");
}

describe("demo report", () => {
  it("содержит все обязательные блоки", () => {
    const { metrics } = fixture();
    const report = generateDemoReport(metrics);
    expect(report.headline.length).toBeGreaterThan(10);
    expect(report.findings.length).toBeGreaterThanOrEqual(3);
    expect(report.risks.length).toBeGreaterThanOrEqual(1);
    expect(report.actions.length).toBeGreaterThanOrEqual(2);
  });

  it("проходит проверку чисел без единого расхождения", () => {
    const { metrics } = fixture();
    const report = generateDemoReport(metrics);
    const check = verifyNumbers(allText(report), metrics);
    expect(check.total).toBeGreaterThan(10);
    expect(check.unverified).toEqual([]);
    expect(check.verified).toBe(check.total);
  });

  it("упоминает аномалию и качество данных", () => {
    const { metrics } = fixture();
    const report = generateDemoReport(metrics);
    const text = allText(report).toLowerCase();
    expect(text).toContain("ноябрь");
    expect(text).toContain("возврат");
    expect(text).toContain("без суммы");
  });
});

describe("fact sheet", () => {
  it("не содержит сырых строк и лишних полей", () => {
    const { facts } = fixture();
    expect(facts.coverage.totalRows).toBeGreaterThan(50);
    expect(facts.months).toHaveLength(6);
    expect(facts.categories.length).toBeGreaterThan(0);
    expect(JSON.stringify(facts).length).toBeLessThan(8000);
  });
});

describe("verifyNumbers", () => {
  it("ловит выдуманное число", () => {
    const { metrics } = fixture();
    const check = verifyNumbers("Выручка составила 999 999 999 ₽.", metrics);
    expect(check.total).toBe(1);
    expect(check.verified).toBe(0);
    expect(check.unverified[0]).toContain("999");
  });

  it("пропускает годы и небольшие числа", () => {
    const { metrics } = fixture();
    const check = verifyNumbers("В 2026 году было 2 заказа.", metrics);
    expect(check.total).toBe(0);
    expect(check.unverified).toEqual([]);
  });

  it("понимает сокращения «млн» и проценты", () => {
    const { metrics } = fixture();
    const million = metrics.revenue / 1_000_000;
    const fake = million + 9;
    const check = verifyNumbers(
      `Выручка ${fake.toFixed(1).replace(".", ",")} млн ₽.`,
      metrics,
    );
    expect(check.unverified.length).toBe(1);

    const share = metrics.byCategory[0].share;
    const ok = verifyNumbers(`${share.toFixed(1).replace(".", ",")}%`, metrics);
    expect(ok.unverified).toEqual([]);
  });
});
