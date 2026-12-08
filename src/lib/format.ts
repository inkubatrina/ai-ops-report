const MONTHS = [
  "январь",
  "февраль",
  "март",
  "апрель",
  "май",
  "июнь",
  "июль",
  "август",
  "сентябрь",
  "октябрь",
  "ноябрь",
  "декабрь",
];

/** 1234567.891 → «1 234 568 ₽» */
export function fmtMoney(value: number, currency = "₽"): string {
  const rounded = Math.round(value);
  return `${fmtInt(rounded)} ${currency}`;
}

/** 1234567 → «1 234 567» */
export function fmtInt(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** 12.34 → «12,3%» */
export function fmtPct(value: number, digits = 1): string {
  return `${value.toFixed(digits).replace(".", ",")}%`;
}

export function fmtSignedPct(value: number, digits = 1): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${fmtPct(value, digits)}`;
}

/** «2026-11» → «ноябрь 2026» */
export function fmtMonth(key: string): string {
  const [year, month] = key.split("-");
  const name = MONTHS[Number(month) - 1] ?? key;
  return `${name} ${year}`;
}

/** «2026-11-01» → «01.11.2026» */
export function fmtDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}.${month}.${year}`;
}
