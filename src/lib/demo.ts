import { fmtInt, fmtMoney, fmtPct, fmtSignedPct } from "./format";
import type { Metrics, ReportText } from "./types";

/**
 * Демо-движок: собирает отчёт по правилам из тех же метрик, что уходят в LLM.
 * Нужен, чтобы приложение работало без ключей и чтобы было с чем сверять
 * тексты модели: числа здесь гарантированно из данных.
 */
export function generateDemoReport(metrics: Metrics): ReportText {
  const money = (value: number) => fmtMoney(value, metrics.currency);
  const pct = (value: number) => fmtPct(value);
  const topCategory = metrics.byCategory[0];
  const topProduct = metrics.byProduct[0];
  const topManager = metrics.byManager[0];

  const headline =
    `Выручка ${money(metrics.revenue)} за ${metrics.months} мес. · ` +
    `${metrics.orders} заказов · средний чек ${money(metrics.avgOrder)}`;

  const summaryParts = [
    `За период ${metrics.period ? `${metrics.period.from} — ${metrics.period.to}` : "без дат"} выручка составила ${money(metrics.revenue)}.`,
    `Заказов: ${metrics.orders}, средний чек — ${money(metrics.avgOrder)}.`,
  ];
  if (topCategory) {
    summaryParts.push(
      `Главный драйвер — категория «${topCategory.label}»: ${pct(topCategory.share)} выручки.`,
    );
  }
  if (metrics.momChange !== null) {
    summaryParts.push(
      `Динамика последнего месяца к предыдущему: ${fmtSignedPct(metrics.momChange)}.`,
    );
  }

  const findings: string[] = [
    `Выручка — ${money(metrics.revenue)}, заказов — ${metrics.orders}, средний чек — ${money(metrics.avgOrder)}.`,
  ];
  if (topCategory) {
    findings.push(
      `Категория «${topCategory.label}» принесла ${money(topCategory.value)} — ${pct(topCategory.share)} выручки.`,
    );
  }
  if (topProduct) {
    findings.push(
      `Лидер по товарам — «${topProduct.label}»: ${money(topProduct.value)} (${pct(topProduct.share)}).`,
    );
  }
  if (metrics.bestMonth) {
    findings.push(
      `Лучший месяц — ${metrics.bestMonth.label}: ${money(metrics.bestMonth.value)} (${pct(metrics.bestMonth.share)} выручки).`,
    );
  }
  if (metrics.quantity > 0) {
    findings.push(`Продано единиц: ${fmtInt(metrics.quantity)}.`);
  }
  if (topManager) {
    findings.push(
      `Менеджер «${topManager.label}»: ${money(topManager.value)} (${pct(topManager.share)}).`,
    );
  }

  const risks: string[] = [];
  for (const anomaly of metrics.anomalies) {
    risks.push(
      `«${anomaly.label}» выбивается из ряда: ${money(anomaly.value)} против медианы ${money(anomaly.expected)} (${fmtSignedPct(anomaly.deviationPct)}).`,
    );
  }
  if (topCategory && topCategory.share >= 35) {
    risks.push(
      `Категория «${topCategory.label}» даёт ${pct(topCategory.share)} выручки — высокая зависимость от одного направления.`,
    );
  }
  if (metrics.returns.count > 0) {
    risks.push(
      `Возвраты: ${metrics.returns.count} на ${money(metrics.returns.amount)} — их стоит разобрать отдельно.`,
    );
  }
  const missing = metrics.quality.find((issue) => issue.kind === "missing-amount");
  if (missing) {
    risks.push(
      `Строк без суммы: ${missing.count} — часть данных не попала в расчёт.`,
    );
  }
  if (risks.length === 0) {
    risks.push("Критичных отклонений и провалов в данных не видно.");
  }

  const actions: string[] = [];
  if (metrics.worstMonth && metrics.bestMonth && metrics.worstMonth !== metrics.bestMonth) {
    actions.push(
      `Разобрать ${metrics.worstMonth.label}: ${money(metrics.worstMonth.value)} — минимум по выручке. Проверить ассортимент, промо и остатки.`,
    );
  }
  if (metrics.returns.count > 0) {
    actions.push(
      `Разобрать ${metrics.returns.count} возвратов на ${money(metrics.returns.amount)}: причины и доля от выручки.`,
    );
  }
  if (missing) {
    actions.push(
      `Заполнить ${missing.count} строк без суммы, чтобы следующий отчёт считался по полным данным.`,
    );
  }
  if (topProduct) {
    actions.push(
      `Повторить промо и закупку по «${topProduct.label}» — ${pct(topProduct.share)} выручки.`,
    );
  }
  actions.push("Сверить выгрузку с учётной системой перед отправкой отчёта.");

  return {
    headline,
    summary: summaryParts.join(" "),
    findings: findings.slice(0, 5),
    risks: risks.slice(0, 4),
    actions: actions.slice(0, 4),
  };
}
