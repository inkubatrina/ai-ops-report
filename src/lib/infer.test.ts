import { describe, expect, it } from "vitest";
import { parseCsv, toRecords } from "./csv";
import { inferMapping } from "./infer";
import { SAMPLE_CSV } from "./sample";

function mapOf(csv: string) {
  const parsed = parseCsv(csv);
  return inferMapping(parsed.headers, toRecords(parsed.headers, parsed.rows));
}

describe("inferMapping", () => {
  it("узнаёт русские колонки", () => {
    const { mapping } = mapOf(SAMPLE_CSV);
    expect(mapping.date).toBe("Дата");
    expect(mapping.amount).toBe("Сумма");
    expect(mapping.category).toBe("Категория");
    expect(mapping.product).toBe("Товар");
    expect(mapping.quantity).toBe("Количество");
    expect(mapping.manager).toBe("Менеджер");
  });

  it("узнаёт английские колонки", () => {
    const { mapping } = mapOf(
      "Order Date,Product,Units,Total,Manager\n2026-06-01,Платье,2,15980,Анна",
    );
    expect(mapping.date).toBe("Order Date");
    expect(mapping.amount).toBe("Total");
    expect(mapping.product).toBe("Product");
    expect(mapping.quantity).toBe("Units");
    expect(mapping.manager).toBe("Manager");
  });

  it("находит сумму по значениям, если название незнакомое", () => {
    const { mapping, reasons } = mapOf(
      "Дата;Наименование;Значение\n01.06.2026;Платье;15980\n02.06.2026;Обувь;8990\n03.06.2026;Сумка;6490",
    );
    expect(mapping.amount).toBe("Значение");
    expect(reasons.amount).toBe("по числовым значениям");
  });

  it("не назначает одну колонку двум ролям", () => {
    const { mapping } = mapOf("Дата;Сумма\n01.06.2026;100\n02.06.2026;200");
    const used = Object.values(mapping).filter(Boolean);
    expect(new Set(used).size).toBe(used.length);
    expect(mapping.date).toBe("Дата");
    expect(mapping.amount).toBe("Сумма");
  });
});
