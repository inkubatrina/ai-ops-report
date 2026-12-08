export type ProviderId = "demo" | "openai" | "ollama";

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  remote: boolean;
  model?: string;
}

export type ColumnRole =
  | "date"
  | "amount"
  | "category"
  | "product"
  | "quantity"
  | "manager";

export type Mapping = Record<ColumnRole, string | null>;

export interface SeriesPoint {
  label: string;
  value: number;
  /** Доля от общей выручки, 0–100. */
  share: number;
}

export interface Anomaly {
  label: string;
  value: number;
  /** Медиана ряда, округлённая до рубля. */
  expected: number;
  deviationPct: number;
  direction: "up" | "down";
}

export interface QualityIssue {
  kind:
    | "missing-amount"
    | "bad-amount"
    | "negative-amount"
    | "duplicates"
    | "bad-date"
    | "no-date"
    | "few-rows";
  message: string;
  count: number;
}

export interface Metrics {
  rows: number;
  usedRows: number;
  months: number;
  revenue: number;
  orders: number;
  avgOrder: number;
  quantity: number;
  returns: { count: number; amount: number };
  period: { from: string; to: string } | null;
  momChange: number | null;
  byMonth: SeriesPoint[];
  byCategory: SeriesPoint[];
  byProduct: SeriesPoint[];
  byManager: SeriesPoint[];
  bestMonth: SeriesPoint | null;
  worstMonth: SeriesPoint | null;
  anomalies: Anomaly[];
  quality: QualityIssue[];
  mapping: Mapping;
  currency: string;
}

export interface ReportText {
  headline: string;
  summary: string;
  findings: string[];
  risks: string[];
  actions: string[];
}

export interface NumberCheck {
  total: number;
  verified: number;
  unverified: string[];
}

export interface Report extends ReportText {
  provider: ProviderInfo;
  elapsedMs: number;
  check: NumberCheck;
  notice?: string;
}

export interface Analysis {
  metrics: Metrics;
  report: Report;
  preview: { headers: string[]; rows: string[][] };
  mappingReasons?: Partial<Record<ColumnRole, string>>;
}

export interface AnalyzeRequest {
  csv: string;
  provider?: ProviderId | "auto";
}
