/**
 * Разбор чисел и дат из «грязных» таблиц: «1 234,56 ₽», «12.5», «01.09.2026».
 * Всё, что не разобралось, возвращает null — без NaN и тихих нулей.
 */

export function parseAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s) return null;

  // «—», «н/д», «нет данных» — это пусто, а не ноль.
  if (/^[-—–\s]+$/.test(s)) return null;

  s = s
    .replace(/[₽$€¥£]/g, "")
    .replace(/[\s\u00a0\u202f]/g, "")
    .replace(/[^\d.,+\-]/g, "");

  if (!s || !/\d/.test(s)) return null;

  const negative = s.startsWith("-");
  s = s.replace(/[+\-]/g, "");

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  const commas = (s.match(/,/g) ?? []).length;
  const dots = (s.match(/\./g) ?? []).length;

  if (lastComma >= 0 && lastDot >= 0) {
    // 1.234,56 → 1234.56 | 1,234.56 → 1234.56
    if (lastComma > lastDot) {
      s = s.replace(/\./g, "").replace(/,/g, ".");
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (lastComma >= 0) {
    const decimals = s.length - lastComma - 1;
    if (commas === 1 && decimals > 0 && decimals <= 2) {
      s = s.replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (lastDot >= 0) {
    const decimals = s.length - lastDot - 1;
    // «1.234» в русской таблице — это тысячи, «1.23» — дробь.
    if (dots === 1 && decimals === 3) {
      s = s.replace(/\./g, "");
    } else if (!(dots === 1 && decimals > 0 && decimals <= 2)) {
      s = s.replace(/\./g, "");
    }
  }

  const value = Number(s);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

const DATE_PATTERNS: Array<{
  re: RegExp;
  build: (m: RegExpMatchArray) => [number, number, number] | null;
}> = [
  {
    re: /^(\d{4})-(\d{2})-(\d{2})/,
    build: (m) => [Number(m[1]), Number(m[2]), Number(m[3])],
  },
  {
    re: /^(\d{1,2})[./](\d{1,2})[./](\d{4})/,
    build: (m) => [Number(m[3]), Number(m[2]), Number(m[1])],
  },
  {
    re: /^(\d{1,2})[./](\d{1,2})[./](\d{2})$/,
    build: (m) => [2000 + Number(m[3]), Number(m[2]), Number(m[1])],
  },
  {
    re: /^(\d{4})-(\d{2})$/,
    build: (m) => [Number(m[1]), Number(m[2]), 1],
  },
  {
    re: /^(\d{1,2})[./](\d{4})$/,
    build: (m) => [Number(m[2]), Number(m[1]), 1],
  },
];

export function parseDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;

  for (const { re, build } of DATE_PATTERNS) {
    const match = s.match(re);
    if (!match) continue;
    const parts = build(match);
    if (!parts) continue;
    const [year, month, day] = parts;
    if (year < 1990 || year > 2100) continue;
    if (month < 1 || month > 12) continue;
    if (day < 1 || day > 31) continue;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      continue;
    }
    return date;
  }
  return null;
}

export function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
