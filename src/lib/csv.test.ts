import { describe, expect, it } from "vitest";
import { detectDelimiter, parseCsv, toRecords } from "./csv";
import { SAMPLE_CSV } from "./sample";

describe("parseCsv", () => {
  it("находит точку с запятой", () => {
    expect(detectDelimiter("Дата;Сумма;Товар\n01.06.2026;100;Платье")).toBe(";");
    expect(detectDelimiter("date,amount\n2026-06-01,100")).toBe(",");
    expect(detectDelimiter("date\tamount\n2026-06-01\t100")).toBe("\t");
  });

  it("разбирает пример продаж", () => {
    const parsed = parseCsv(SAMPLE_CSV);
    expect(parsed.headers).toEqual([
      "Дата",
      "Категория",
      "Товар",
      "Количество",
      "Сумма",
      "Менеджер",
    ]);
    expect(parsed.rows.length).toBeGreaterThan(80);
    expect(parsed.rows[0][1]).toBe("Платья");
  });

  it("понимает кавычки, запятые и переводы строк внутри ячеек", () => {
    const csv = 'name,note,amount\n"Платье, миди","строка\nс переносом",100';
    const parsed = parseCsv(csv);
    expect(parsed.delimiter).toBe(",");
    expect(parsed.rows[0]).toEqual(["Платье, миди", "строка\nс переносом", "100"]);
  });

  it("снимает BOM и пустые строки", () => {
    const parsed = parseCsv("\uFEFFa;b\n1;2\n\n");
    expect(parsed.headers).toEqual(["a", "b"]);
    expect(parsed.rows).toEqual([["1", "2"]]);
  });

  it("выравнивает короткие строки", () => {
    const parsed = parseCsv("a;b;c\n1;2");
    const records = toRecords(parsed.headers, parsed.rows);
    expect(records[0]).toEqual({ a: "1", b: "2", c: "" });
  });
});
