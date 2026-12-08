import { generateDemoReport } from "../demo";
import type { FactSheet } from "../facts";
import type { Metrics, ProviderId, ProviderInfo, ReportText } from "../types";
import { generateWithOllama } from "./ollama";
import { generateWithOpenAI } from "./openai";

export class ProviderError extends Error {}

export interface ReportProvider {
  info: ProviderInfo;
  generate(facts: FactSheet, metrics: Metrics): Promise<ReportText>;
}

export function openAIConfig(): {
  apiKey: string;
  model: string;
  baseUrl: string;
} | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    baseUrl: process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1",
  };
}

export function ollamaConfig(): { baseUrl: string; model: string } | null {
  const baseUrl = process.env.OLLAMA_BASE_URL?.trim();
  if (!baseUrl) return null;
  return {
    baseUrl,
    model: process.env.OLLAMA_MODEL?.trim() || "llama3.1",
  };
}

export function availableProviders(): Array<ProviderInfo & { available: boolean }> {
  const openai = openAIConfig();
  const ollama = ollamaConfig();
  return [
    {
      id: "demo",
      label: "Демо-движок · шаблоны",
      remote: false,
      available: true,
    },
    {
      id: "openai",
      label: `OpenAI · ${openai?.model ?? "gpt-4o-mini"}`,
      remote: true,
      model: openai?.model ?? "gpt-4o-mini",
      available: Boolean(openai),
    },
    {
      id: "ollama",
      label: `Ollama · ${ollama?.model ?? "llama3.1"}`,
      remote: false,
      model: ollama?.model ?? "llama3.1",
      available: Boolean(ollama),
    },
  ];
}

function demoProvider(): ReportProvider {
  return {
    info: { id: "demo", label: "Демо-движок · шаблоны", remote: false },
    async generate(_facts, metrics) {
      return generateDemoReport(metrics);
    },
  };
}

export function resolveProvider(
  preferred: ProviderId | "auto" | undefined,
): ReportProvider {
  const fromEnv = process.env.AI_PROVIDER?.trim() as ProviderId | undefined;
  const requested =
    preferred && preferred !== "auto"
      ? preferred
      : fromEnv && ["demo", "openai", "ollama"].includes(fromEnv)
        ? fromEnv
        : "auto";

  if (requested === "demo") return demoProvider();

  const openai = openAIConfig();
  const ollama = ollamaConfig();

  if (requested === "openai") {
    if (!openai) {
      throw new ProviderError(
        "OpenAI не подключён: задайте OPENAI_API_KEY в переменных окружения.",
      );
    }
    return {
      info: {
        id: "openai",
        label: `OpenAI · ${openai.model}`,
        remote: true,
        model: openai.model,
      },
      generate: (facts) =>
        generateWithOpenAI(facts, openai.apiKey, openai.model, openai.baseUrl),
    };
  }

  if (requested === "ollama") {
    if (!ollama) {
      throw new ProviderError(
        "Ollama не подключена: задайте OLLAMA_BASE_URL в переменных окружения.",
      );
    }
    return {
      info: {
        id: "ollama",
        label: `Ollama · ${ollama.model}`,
        remote: false,
        model: ollama.model,
      },
      generate: (facts) => generateWithOllama(facts, ollama.baseUrl, ollama.model),
    };
  }

  // auto: внешняя модель → локальная → демо
  if (openai) {
    return {
      info: {
        id: "openai",
        label: `OpenAI · ${openai.model}`,
        remote: true,
        model: openai.model,
      },
      generate: (facts) =>
        generateWithOpenAI(facts, openai.apiKey, openai.model, openai.baseUrl),
    };
  }
  if (ollama) {
    return {
      info: {
        id: "ollama",
        label: `Ollama · ${ollama.model}`,
        remote: false,
        model: ollama.model,
      },
      generate: (facts) => generateWithOllama(facts, ollama.baseUrl, ollama.model),
    };
  }
  return demoProvider();
}
