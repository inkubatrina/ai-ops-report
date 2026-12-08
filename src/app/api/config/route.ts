import { NextResponse } from "next/server";
import { availableProviders } from "@/lib/providers";

export const runtime = "nodejs";

export async function GET() {
  const providers = availableProviders();
  return NextResponse.json({
    providers,
    defaultProvider: "auto",
    hasRemoteModel: providers.some(
      (provider) => provider.id !== "demo" && provider.available,
    ),
  });
}
