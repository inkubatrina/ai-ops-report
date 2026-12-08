import { describe, expect, it } from "vitest";
import { parseAmount, parseDate, monthKey } from "./parse";

describe("parseAmount", () => {
  it("разбирает русские суммы с пробелами и копейками", () => {
    expect(parseAmount("1 234,56 ₽")).toBeCloseTo(1234.56);
    expect(parseAmount("15980")).toBe(15980);
    expect(parseAmount("1 234 567")).toBe(1_234_567);
  });

  it("разбирает английский формат", () => {
    expect(parseAmount("1,234.56")).toBeCloseTo(1234.56);
    expect(parseAmount("$8990")).toBe(8990);
  });

  it("считает «1.234» тысячами, а «1.23» — дробью", () => {
    expect(parseAmount("1.234")).toBe(1234);
    expect(parseAmount("1.23")).toBeCloseTo(1.23);
  });

  it("понимает отрицательные суммы", () => {
    expect(parseAmount("-10 990 ₽")).toBe(-10990);
    expect(parseAmount("-1,5")).toBeCloseTo(-1.5);
  });

  it("возвращает null вместо мусора", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("   ")).toBeNull();
    expect(parseAmount("—")).toBeNull();
    expect(parseAmount("н/д")).toBeNull();
    expect(parseAmount("нет")).toBeNull();
  });
});

describe("parseDate", () => {
  it("разбирает распространённые форматы", () => {
    expect(parseDate("02.06.2026")?.toISOString().slice(0, 10)).toBe("2026-06-02");
    expect(parseDate("2026-06-02")?.toISOString().slice(0, 10)).toBe("2026-06-02");
    expect(parseDate("2/6/2026")?.toISOString().slice(0, 10)).toBe("2026-06-02");
    expect(parseDate("06.2026")?.toISOString().slice(0, 10)).toBe("2026-06-01");
    expect(parseDate("2026-06")?.toISOString().slice(0, 10)).toBe("2026-06-01");
  });

  it("не принимает несуществующие даты", () => {
    expect(parseDate("32.13.2026")).toBeNull();
    expect(parseDate("31.02.2026")).toBeNull();
    expect(parseDate("вчера")).toBeNull();
  });

  it("строит ключ месяца", () => {
    expect(monthKey(new Date(Date.UTC(2026, 10, 15)))).toBe("2026-11");
  });
});
