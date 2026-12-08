import { parseAmount, parseDate } from "./parse";
import type { ColumnRole, Mapping } from "./types";

const ALIASES: Record<ColumnRole, string[]> = {
  date: [
    "дата",
    "дата заказа",
    "день",
    "период",
    "месяц",
    "date",
    "order date",
    "created at",
    "created",
    "day",
  ],
  amount: [
    "сумма",
    "сумма заказа",
    "выручка",
    "итого",
    "стоимость",
    "оплата",
    "amount",
    "total",
    "revenue",
    "price",
    "sales",
    "sum",
  ],
  quantity: ["количество", "кол во", "кол-во", "штук", "шт", "qty", "quantity", "units"],
  category: [
    "категория",
    "категория товара",
    "группа",
    "тип",
    "направление",
    "отдел",
    "category",
    "type",
    "group",
  ],
  product: [
    "товар",
    "продукт",
    "наименование",
    "услуга",
    "позиция",
    "product",
    "item",
    "sku",
    "name",
  ],
  manager: [
    "менеджер",
    "продавец",
    "сотрудник",
    "ответственный",
    "manager",
    "seller",
    "owner",
    "rep",
  ],
};

const PRIORITY: ColumnRole[] = [
  "date",
  "amount",
  "quantity",
  "category",
  "product",
  "manager",
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/g, " ")
    .trim();
}

function scoreColumn(header: string, role: ColumnRole): number {
  const h = normalize(header);
  if (!h) return 0;
  let best = 0;
  for (const alias of ALIASES[role]) {
    if (h === alias) best = Math.max(best, 12);
    else if (alias.length >= 3 && (h.startsWith(alias) || alias.startsWith(h))) {
      best = Math.max(best, 8);
    } else if (alias.length >= 4 && h.includes(alias)) {
      best = Math.max(best, 5);
    }
  }
  return best;
}

function numericShare(values: string[]): number {
  const filled = values.filter((v) => v.trim() !== "");
  if (filled.length < 3) return 0;
  const ok = filled.filter((v) => parseAmount(v) !== null).length;
  return ok / filled.length;
}

function dateShare(values: string[]): number {
  const filled = values.filter((v) => v.trim() !== "");
  if (filled.length < 3) return 0;
  const ok = filled.filter((v) => parseDate(v) !== null).length;
  return ok / filled.length;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export interface MappingResult {
  mapping: Mapping;
  /** По каким признакам выбрана колонка — пригодится в интерфейсе. */
  reasons: Partial<Record<ColumnRole, string>>;
}

export function inferMapping(
  headers: string[],
  rows: Array<Record<string, string>>,
): MappingResult {
  const used = new Set<string>();
  const mapping: Mapping = {
    date: null,
    amount: null,
    category: null,
    product: null,
    quantity: null,
    manager: null,
  };
  const reasons: Partial<Record<ColumnRole, string>> = {};

  const columns = headers.map((header) => ({
    header,
    values: rows.map((row) => row[header] ?? ""),
  }));

  for (const role of PRIORITY) {
    let best: { header: string; score: number } | null = null;
    for (const column of columns) {
      if (used.has(column.header)) continue;
      const score = scoreColumn(column.header, role);
      if (score > 0 && (!best || score > best.score)) {
        best = { header: column.header, score };
      }
    }
    if (best) {
      mapping[role] = best.header;
      reasons[role] = "по названию колонки";
      used.add(best.header);
    }
  }

  if (!mapping.amount) {
    const candidate = columns
      .filter((c) => !used.has(c.header) && numericShare(c.values) >= 0.6)
      .map((c) => ({
        header: c.header,
        median: median(
          c.values
            .map((v) => parseAmount(v))
            .filter((v): v is number => v !== null && v >= 0),
        ),
      }))
      .sort((a, b) => b.median - a.median)[0];
    if (candidate) {
      mapping.amount = candidate.header;
      reasons.amount = "по числовым значениям";
      used.add(candidate.header);
    }
  }

  if (!mapping.date) {
    const candidate = columns.find(
      (c) => !used.has(c.header) && dateShare(c.values) >= 0.6,
    );
    if (candidate) {
      mapping.date = candidate.header;
      reasons.date = "по значениям, похожим на даты";
      used.add(candidate.header);
    }
  }

  if (!mapping.quantity) {
    const candidate = columns.find(
      (c) =>
        !used.has(c.header) &&
        numericShare(c.values) >= 0.9 &&
        median(
          c.values
            .map((v) => parseAmount(v))
            .filter((v): v is number => v !== null),
        ) < 1000,
    );
    if (candidate) {
      // Не выдаём за количество ту же колонку, что уже стала суммой.
      mapping.quantity = candidate.header;
      reasons.quantity = "по числовым значениям";
      used.add(candidate.header);
    }
  }

  return { mapping, reasons };
}
