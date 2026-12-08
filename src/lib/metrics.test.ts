import { describe, expect, it } from "vitest";
import { parseCsv, toRecords } from "./csv";
import { inferMapping } from "./infer";
import { AnalysisError, buildMetrics } from "./metrics";
import { SAMPLE_CSV } from "./sample";

function metricsOf(csv: string) {
  const parsed = parseCsv(csv);
  const rows = toRecords(parsed.headers, parsed.rows);
  const { mapping } = inferMapping(parsed.headers, rows);
  return buildMetrics({ headers: parsed.headers, rows, mapping });
}

describe("buildMetrics", () => {
  const metrics = metricsOf(SAMPLE_CSV);

  it("считает выручку, заказы и средний чек", () => {
    expect(metrics.revenue).toBeGreaterThan(0);
    expect(metrics.orders).toBeGreaterThan(50);
    expect(metrics.avgOrder).toBeCloseTo(metrics.revenue / metrics.orders);
    expect(metrics.months).toBe(6);
    expect(metrics.period?.from).toBe("02.06.2026");
    expect(metrics.period?.to).toBe("30.11.2026");
  });

  it("строит топы с долями", () => {
    expect(metrics.byCategory.length).toBeGreaterThan(2);
    expect(metrics.byProduct.length).toBeGreaterThan(2);
    const top = metrics.byCategory[0];
    expect(top.value).toBeLessThanOrEqual(metrics.revenue);
    expect(top.share).toBeGreaterThan(0);
    expect(top.share).toBeLessThanOrEqual(100);
  });

  it("находит провал месяца как аномалию", () => {
    expect(metrics.anomalies.length).toBeGreaterThan(0);
    expect(metrics.anomalies[0].direction).toBe("down");
    expect(metrics.anomalies[0].label).toContain("ноябрь");
  });

  it("отделяет возвраты и не включает их в выручку", () => {
    expect(metrics.returns.count).toBe(1);
    expect(metrics.returns.amount).toBe(10990);
  });

  it("сообщает о качестве данных", () => {
    const kinds = metrics.quality.map((issue) => issue.kind);
    expect(kinds).toContain("missing-amount");
    expect(kinds).toContain("duplicates");
    expect(kinds).toContain("negative-amount");
  });

  it("считает динамику последнего месяца", () => {
    expect(metrics.momChange).not.toBeNull();
    expect(metrics.momChange as number).toBeLessThan(0);
  });

  it("не падает без даты и категории", () => {
    const simple = metricsOf("Сумма\n100\n200\n300");
    expect(simple.revenue).toBe(600);
    expect(simple.orders).toBe(3);
    expect(simple.period).toBeNull();
    expect(simple.byMonth).toHaveLength(0);
    expect(simple.momChange).toBeNull();
  });

  it("объясняет, если нет колонки суммы", () => {
    expect(() => metricsOf("Дата;Товар\n01.06.2026;Платье")).toThrow(AnalysisError);
  });

  it("объясняет, если нет положительных сумм", () => {
    expect(() => metricsOf("Сумма\n-100\n-200")).toThrow(/положительной суммой/i);
  });

  it("считает количество и менеджеров", () => {
    expect(metrics.quantity).toBeGreaterThan(50);
    expect(metrics.byManager.length).toBeGreaterThan(0);
    expect(metrics.byManager[0].label.length).toBeGreaterThan(0);
  });
});
