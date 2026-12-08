import { coerceReport } from "../coerce";
import { buildUserPrompt, SYSTEM_PROMPT } from "../prompt";
import type { FactSheet } from "../facts";
import type { ReportText } from "../types";

export async function generateWithOllama(
  facts: FactSheet,
  baseUrl: string,
  model: string,
): Promise<ReportText> {
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      options: { temperature: 0.2 },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildUserPrompt(facts) },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Ollama ответила ${response.status}: ${body.slice(0, 200) || "без тела ответа"}`,
    );
  }

  const payload = (await response.json()) as {
    message?: { content?: string };
  };
  const content = payload.message?.content;
  if (!content) {
    throw new Error("Ollama вернула пустой ответ.");
  }
  return coerceReport(content);
}
