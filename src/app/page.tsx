"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { SAMPLE_CSV } from "@/lib/sample";
import {
  fmtInt,
  fmtMoney,
  fmtSignedPct,
} from "@/lib/format";
import type {
  Analysis,
  ColumnRole,
  ProviderId,
} from "@/lib/types";

interface ProviderOption {
  id: ProviderId;
  label: string;
  available: boolean;
  remote: boolean;
}

const ROLE_LABELS: Record<ColumnRole, string> = {
  date: "дата",
  amount: "сумма",
  category: "категория",
  product: "товар",
  quantity: "кол-во",
  manager: "менеджер",
};

function toPlainText(analysis: Analysis): string {
  const { report } = analysis;
  return [
    report.headline,
    "",
    report.summary,
    "",
    "Выводы:",
    ...report.findings.map((item) => `— ${item}`),
    "",
    "Риски:",
    ...report.risks.map((item) => `— ${item}`),
    "",
    "Что сделать:",
    ...report.actions.map((item) => `— ${item}`),
    "",
    `Числа сверены с данными: ${report.check.verified} из ${report.check.total}.`,
  ].join("\n");
}

function toMarkdown(analysis: Analysis, fileName: string): string {
  const { metrics, report } = analysis;
  const period = metrics.period
    ? `${metrics.period.from} — ${metrics.period.to}`
    : "даты не указаны";
  const lines = [
    `# ${report.headline}`,
    "",
    `> Источник: ${fileName}. Период: ${period}. Движок: ${report.provider.label}.`,
    "",
    report.summary,
    "",
    "## Выводы",
    ...report.findings.map((item) => `- ${item}`),
    "",
    "## Риски",
    ...report.risks.map((item) => `- ${item}`),
    "",
    "## Что сделать",
    ...report.actions.map((item) => `- ${item}`),
    "",
    "## Метрики",
    `- Выручка: ${fmtMoney(metrics.revenue, metrics.currency)}`,
    `- Заказов: ${metrics.orders}`,
    `- Средний чек: ${fmtMoney(metrics.avgOrder, metrics.currency)}`,
    `- Строк в файле: ${metrics.rows}, в расчёте: ${metrics.usedRows}`,
  ];
  if (metrics.quality.length > 0) {
    lines.push("", "## Качество данных");
    lines.push(...metrics.quality.map((issue) => `- ${issue.message}`));
  }
  lines.push(
    "",
    `_Проверка чисел: ${report.check.verified} из ${report.check.total} найдены в метриках._`,
  );
  return lines.join("\n");
}

function downloadText(content: string, fileName: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function HomePage() {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("данные.csv");
  const [provider, setProvider] = useState<ProviderId | "auto">("auto");
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const resultsRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/config")
      .then((response) => response.json())
      .then((data: { providers?: ProviderOption[] }) => {
        if (!cancelled && Array.isArray(data.providers)) {
          setProviders(data.providers);
        }
      })
      .catch(() => {
        // Конфиг не критичен: демо-движок работает всегда.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Ссылка «?demo=1» сразу открывает отчёт по примеру — удобно для портфолио.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("demo") !== "1") return;
    const timer = window.setTimeout(() => {
      setCsv(SAMPLE_CSV);
      setFileName("sales-6m.csv");
      void analyze(SAMPLE_CSV);
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function analyze(text: string) {
    if (!text.trim()) {
      setError("Сначала загрузите CSV или возьмите готовый пример.");
      setStatus("error");
      return;
    }
    setStatus("loading");
    setError("");
    setAnalysis(null);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: text, provider }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? "Не удалось собрать отчёт.");
      }
      setAnalysis(data as Analysis);
      setStatus("ready");
      if (window.innerWidth < 940) {
        requestAnimationFrame(() => {
          resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Неизвестная ошибка.");
      setStatus("error");
    }
  }

  function loadSample() {
    setCsv(SAMPLE_CSV);
    setFileName("sales-6m.csv");
    void analyze(SAMPLE_CSV);
  }

  async function handleFile(file: File | undefined | null) {
    if (!file) return;
    if (file.size > 2_000_000) {
      setError("Файл больше 2 МБ — для демо это перебор.");
      setStatus("error");
      return;
    }
    const text = await file.text();
    setCsv(text);
    setFileName(file.name);
    void analyze(text);
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    void handleFile(event.target.files?.[0]);
    event.target.value = "";
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  }

  async function copyReport() {
    if (!analysis) return;
    try {
      await navigator.clipboard.writeText(toPlainText(analysis));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Браузер не дал скопировать текст. Выделите его вручную.");
      setStatus("error");
    }
  }

  const metrics = analysis?.metrics;
  const check = analysis?.report.check;
  const checkOk = Boolean(check && check.unverified.length === 0);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">AR</div>
          <div>
            <div className="brand-name">AI Ops Report</div>
            <div className="brand-sub">отчётность без ручной сборки</div>
          </div>
        </div>
        <div className="topbar-meta">
          <span className="tag lime">кейс 2</span>
          <span className="tag">Next.js · TypeScript</span>
          <span className="tag">LLM · валидация чисел</span>
        </div>
      </header>

      <section className="hero">
        <p className="kicker">Автоматизация отчётности · MVP</p>
        <h1>
          Отчёт по сырым данным <em>за минуту</em>
        </h1>
        <p>
          Выгрузка из 1С, Excel или CRM превращается в управленческий отчёт:
          выручка, динамика, топы, аномалии и дыры в данных. Метрики считает код,
          формулировки пишет LLM, а каждое число в тексте сверяется с данными.
        </p>
        <div className="features">
          <span className="feature">Цифры считает код</span>
          <span className="feature">Текст пишет LLM</span>
          <span className="feature">Галлюцинации отсекаются</span>
          <span className="feature">Экспорт в Markdown</span>
        </div>
      </section>

      <main className="workspace">
        <aside>
          <div className="panel">
            <div className="panel-title">
              <span className="step">01</span> Данные
            </div>

            <label
              className={`dropzone${dragging ? " drag" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <input
                className="visually-hidden"
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                onChange={onFileChange}
              />
              <span className="dz-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 16V4m0 0L7 9m5-5 5 5M5 16v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <strong>{csv ? fileName : "Перетащите CSV"}</strong>
              <span>{csv ? "файл загружен · нажмите, чтобы заменить" : "или нажмите, чтобы выбрать"}</span>
            </label>

            <button type="button" className="btn btn-ghost" onClick={loadSample}>
              Взять пример продаж
            </button>

            <div className="field">
              <label htmlFor="provider">Движок генерации</label>
              <select
                id="provider"
                value={provider}
                onChange={(event) =>
                  setProvider(event.target.value as ProviderId | "auto")
                }
              >
                <option value="auto">Авто: модель → демо</option>
                {providers
                  .filter((option) => option.available && option.id !== "demo")
                  .map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                <option value="demo">Демо-движок · шаблоны</option>
              </select>
              <p className="hint">
                Без ключей работает демо-режим: те же метрики и проверка чисел,
                текст собирается по правилам. С ключом OpenAI или Ollama текст
                пишет модель.
              </p>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void analyze(csv)}
              disabled={status === "loading" || !csv.trim()}
            >
              {status === "loading" ? "Считаю метрики…" : "Собрать отчёт"}
            </button>
            <p className="hint">
              CSV до 2 МБ. Обязательна колонка с суммой, остальное находится
              автоматически.
            </p>
          </div>

          <div className="panel">
            <div className="panel-title">
              <span className="step">02</span> Что происходит
            </div>
            <div className="steps">
              <div className="step-card">
                <div className="step-num">1</div>
                <div>
                  <strong>Разбор файла</strong>
                  <span>Колонки ищутся по названиям: дата, сумма, категория, товар, менеджер.</span>
                </div>
              </div>
              <div className="step-card">
                <div className="step-num">2</div>
                <div>
                  <strong>Метрики в коде</strong>
                  <span>Выручка, средний чек, динамика, топы, аномалии и качество данных.</span>
                </div>
              </div>
              <div className="step-card">
                <div className="step-num">3</div>
                <div>
                  <strong>Текст и проверка</strong>
                  <span>LLM получает только готовые числа, а отчёт проходит сверку с ними.</span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        <section ref={resultsRef}>
          {status === "idle" && (
            <div className="panel empty">
              <div className="empty-head">Результат появится здесь</div>
              <h2>Начните с примера</h2>
              <p>
                Нажмите «Взять пример продаж» — подставится выгрузка за полгода
                с реальными для розницы проблемами: провал месяца, возврат,
                пропущенная сумма и дубль строки.
              </p>
              <div className="steps">
                <div className="step-card">
                  <div className="step-num">01</div>
                  <div>
                    <strong>Сырой CSV</strong>
                    <span>Дата, категория, товар, количество, сумма, менеджер — как в обычной выгрузке.</span>
                  </div>
                </div>
                <div className="step-card">
                  <div className="step-num">02</div>
                  <div>
                    <strong>Посчитанные факты</strong>
                    <span>Модель не считает сама: все цифры приходят из детерминированного расчёта.</span>
                  </div>
                </div>
                <div className="step-card">
                  <div className="step-num">03</div>
                  <div>
                    <strong>Отчёт с проверкой</strong>
                    <span>Каждое крупное число и процент сверяются с метриками. Выдуманное — подсвечивается.</span>
                  </div>
                </div>
              </div>
              <div className="code-line">
                <b>Дата;Категория;Товар;Количество;Сумма;Менеджер</b>
                {"\n"}02.06.2026;Платья;Платье миди;2;15980;Анна
                {"\n"}03.06.2026;Обувь;Кроссовки;1;8990;Игорь
              </div>
            </div>
          )}

          {status === "loading" && (
            <div className="panel">
              <div className="empty-head">Считаю</div>
              <div className="skeleton">
                <div className="sk" style={{ height: 26, width: "70%" }} />
                <div className="sk" style={{ height: 14, width: "95%" }} />
                <div className="sk" style={{ height: 14, width: "85%" }} />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginTop: 6 }}>
                  {[0, 1, 2, 3].map((item) => (
                    <div key={item} className="sk" style={{ height: 74 }} />
                  ))}
                </div>
                <div className="sk" style={{ height: 140, marginTop: 6 }} />
              </div>
            </div>
          )}

          {status === "error" && (
            <div className="panel error-box">
              <h3>Не получилось</h3>
              <p>{error}</p>
            </div>
          )}

          {status === "ready" && analysis && metrics && check && (
            <>
              {analysis.report.notice && (
                <div className="notice">{analysis.report.notice}</div>
              )}

              <div className="metric-grid">
                <div className="metric">
                  <div className="metric-label">Выручка</div>
                  <div className="metric-value">
                    {fmtInt(metrics.revenue)}
                    <small>{metrics.currency}</small>
                  </div>
                  <div className="metric-note">
                    {metrics.period ? `${metrics.period.from} — ${metrics.period.to}` : "без дат"}
                  </div>
                </div>
                <div className="metric">
                  <div className="metric-label">Заказов</div>
                  <div className="metric-value">{fmtInt(metrics.orders)}</div>
                  <div className="metric-note">
                    в расчёте {metrics.usedRows} из {metrics.rows} строк
                  </div>
                </div>
                <div className="metric">
                  <div className="metric-label">Средний чек</div>
                  <div className="metric-value">
                    {fmtInt(metrics.avgOrder)}
                    <small>{metrics.currency}</small>
                  </div>
                  <div className="metric-note">на один заказ</div>
                </div>
                <div className="metric">
                  <div className="metric-label">Динамика</div>
                  <div className="metric-value">
                    {metrics.momChange === null ? "—" : fmtSignedPct(metrics.momChange)}
                  </div>
                  <div
                    className={`metric-note ${
                      metrics.momChange === null
                        ? ""
                        : metrics.momChange >= 0
                          ? "up"
                          : "down"
                    }`}
                  >
                    последний месяц к предыдущему
                  </div>
                </div>
              </div>

              <article className="panel report">
                <div className="report-head">
                  <span className="provider-pill">
                    <span className="dot" />
                    {analysis.report.provider.label} · {analysis.report.elapsedMs} мс
                  </span>
                  <div className="report-tools">
                    <button type="button" className="btn btn-small" onClick={() => void copyReport()}>
                      {copied ? "Скопировано" : "Копировать"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() =>
                        downloadText(
                          toMarkdown(analysis, fileName),
                          `report-${new Date().toISOString().slice(0, 10)}.md`,
                        )
                      }
                    >
                      Скачать .md
                    </button>
                  </div>
                </div>

                <h2>{analysis.report.headline}</h2>
                <p className="report-summary">{analysis.report.summary}</p>

                <div className="block">
                  <div className="block-title">Выводы</div>
                  <ul>
                    {analysis.report.findings.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>

                {analysis.report.risks.length > 0 && (
                  <div className="block risks">
                    <div className="block-title">Риски и отклонения</div>
                    <ul>
                      {analysis.report.risks.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {analysis.report.actions.length > 0 && (
                  <div className="block actions">
                    <div className="block-title">Что сделать</div>
                    <ul>
                      {analysis.report.actions.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>

              <div className={`panel check${checkOk ? "" : " warn"}`} style={{ marginTop: 16 }}>
                <span className="check-icon" aria-hidden="true">
                  {checkOk ? (
                    <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                      <path
                        d="M3 8.5 6.2 11.5 13 4.5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    "!"
                  )}
                </span>
                <div>
                  <strong>
                    {checkOk
                      ? `Все числа сверены: ${check.verified} из ${check.total}`
                      : `Не найдено в данных: ${check.unverified.length} из ${check.total}`}
                  </strong>
                  <p>
                    {checkOk
                      ? "Каждое крупное число и процент в тексте есть среди посчитанных метрик — модель ничего не выдумала."
                      : "Эти значения модель могла придумать. Проверьте их перед отправкой отчёта."}
                  </p>
                  {!checkOk && (
                    <div className="chips">
                      {check.unverified.map((value) => (
                        <span key={value} className="chip-bad">
                          {value}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="panel" style={{ marginTop: 16 }}>
                <div className="panel-title">
                  <span className="step">03</span> Данные и разбор
                </div>

                <div className="data-summary">
                  <span>
                    Строк: <b>{metrics.rows}</b>
                  </span>
                  <span>
                    В расчёте: <b>{metrics.usedRows}</b>
                  </span>
                  <span>
                    Месяцев: <b>{metrics.months}</b>
                  </span>
                  <span>
                    Выручка: <b>{fmtMoney(metrics.revenue, metrics.currency)}</b>
                  </span>
                </div>

                <div className="map-chips">
                  {(Object.keys(metrics.mapping) as ColumnRole[])
                    .filter((role) => metrics.mapping[role])
                    .map((role) => (
                      <span key={role} className="map-chip">
                        <b>{metrics.mapping[role]}</b> → {ROLE_LABELS[role]}
                      </span>
                    ))}
                </div>

                {metrics.quality.length > 0 ? (
                  <ul className="issues">
                    {metrics.quality.map((issue) => (
                      <li key={issue.kind}>{issue.message}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="hint" style={{ marginTop: 0, marginBottom: 14 }}>
                    Проблем в данных не найдено: все суммы и даты разобраны.
                  </p>
                )}

                <details>
                  <summary
                    style={{
                      cursor: "pointer",
                      fontSize: 12.5,
                      color: "var(--muted)",
                      marginBottom: 10,
                    }}
                  >
                    Показать первые строки файла
                  </summary>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          {analysis.preview.headers.map((header) => (
                            <th key={header}>{header}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.preview.rows.map((row, rowIndex) => (
                          <tr key={rowIndex}>
                            {row.map((cell, cellIndex) => (
                              <td key={cellIndex}>{cell || "—"}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>
            </>
          )}
        </section>
      </main>

      <footer className="footer">
        <span>
          Пет-проект: автоматизация отчётности. Цифры считает код, текст пишет
          LLM, числа проверяются.
        </span>
        <span className="mono">
          <a href="https://github.com/inkubatrina/ai-ops-report">GitHub</a>
          {" · "}
          Next.js · TypeScript · Vitest · Vercel
        </span>
      </footer>
    </div>
  );
}
