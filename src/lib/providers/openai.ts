import { coerceReport } from "../coerce";
import { buildUserPrompt, SYSTEM_PROMPT } from "../prompt";
import type { FactSheet } from "../facts";
import type { ReportText } from "../types";

export async function generateWithOpenAI(
  facts: FactSheet,
  apiKey: string,
  model: string,
  baseUrl = "https://api.openai.com/v1",
): Promise<ReportText> {
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildUserPrompt(facts) },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `OpenAI ответил ${response.status}: ${body.slice(0, 200) || "без тела ответа"}`,
    );
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI вернул пустой ответ.");
  }
  return coerceReport(content);
}
