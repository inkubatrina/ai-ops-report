import { NextResponse } from "next/server";
import { parseCsv, toRecords } from "@/lib/csv";
import { inferMapping } from "@/lib/infer";
import { AnalysisError, buildMetrics } from "@/lib/metrics";
import { buildFactSheet } from "@/lib/facts";
import { generateDemoReport } from "@/lib/demo";
import { verifyNumbers } from "@/lib/validate";
import {
  ProviderError,
  resolveProvider,
} from "@/lib/providers";
import type { AnalyzeRequest, ProviderId, Report } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_CSV_BYTES = 2_000_000;
const VALID_PROVIDERS: Array<ProviderId | "auto"> = ["auto", "demo", "openai", "ollama"];

export async function POST(request: Request) {
  let body: AnalyzeRequest;
  try {
    body = (await request.json()) as AnalyzeRequest;
  } catch {
    return NextResponse.json({ error: "Некорректный JSON в запросе." }, { status: 400 });
  }

  if (typeof body.csv !== "string" || body.csv.trim().length < 10) {
    return NextResponse.json(
      { error: "Пришлите CSV-файл: текст пустой или слишком короткий." },
      { status: 400 },
    );
  }
  if (body.csv.length > MAX_CSV_BYTES) {
    return NextResponse.json(
      { error: "Файл больше 2 МБ — для демо это перебор." },
      { status: 413 },
    );
  }
  if (body.provider && !VALID_PROVIDERS.includes(body.provider)) {
    return NextResponse.json(
      { error: "Неизвестный движок генерации." },
      { status: 400 },
    );
  }

  const started = Date.now();

  try {
    const parsed = parseCsv(body.csv);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      return NextResponse.json(
        { error: "В файле нет таблицы: нужна строка заголовков и хотя бы одна строка данных." },
        { status: 422 },
      );
    }

    const rows = toRecords(parsed.headers, parsed.rows);
    const { mapping, reasons } = inferMapping(parsed.headers, rows);
    const metrics = buildMetrics({ headers: parsed.headers, rows, mapping });
    const facts = buildFactSheet(metrics);

    const provider = resolveProvider(body.provider);
    let text;
    let info = provider.info;
    let notice: string | undefined;

    try {
      text = await provider.generate(facts, metrics);
    } catch (error) {
      if (provider.info.id === "demo") throw error;
      const reason = error instanceof Error ? error.message : "неизвестная ошибка";
      text = generateDemoReport(metrics);
      info = { id: "demo", label: "Демо-движок · шаблоны", remote: false };
      notice = `${provider.info.label} не ответил, поэтому отчёт собран демо-движком. ${reason}`;
    }

    const fullText = [
      text.headline,
      text.summary,
      ...text.findings,
      ...text.risks,
      ...text.actions,
    ].join("\n");

    const check = verifyNumbers(fullText, metrics);

    const report: Report = {
      ...text,
      provider: info,
      elapsedMs: Date.now() - started,
      check,
      ...(notice ? { notice } : {}),
    };

    return NextResponse.json({
      metrics,
      report,
      preview: {
        headers: parsed.headers,
        rows: parsed.rows.slice(0, 8),
      },
      mappingReasons: reasons,
    });
  } catch (error) {
    if (error instanceof AnalysisError || error instanceof ProviderError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    console.error("[analyze] unexpected error", error);
    return NextResponse.json(
      { error: "Не удалось разобрать файл. Проверьте, что это CSV с колонкой суммы." },
      { status: 500 },
    );
  }
}
