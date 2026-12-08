import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Ops Report — отчёт по сырым данным за минуту",
  description:
    "CSV из 1С, Excel или CRM превращается в управленческий отчёт. Метрики считает код, текст пишет LLM, каждое число сверяется с данными.",
  applicationName: "AI Ops Report",
  keywords: [
    "автоматизация отчётности",
    "LLM",
    "AI",
    "промпт-инжиниринг",
    "бизнес-аналитика",
    "CSV",
  ],
  openGraph: {
    title: "AI Ops Report",
    description:
      "Автоматизация отчётности: цифры считает код, формулировки пишет LLM, галлюцинации отсекаются проверкой.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
