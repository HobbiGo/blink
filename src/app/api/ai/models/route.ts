import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_MODEL = process.env.BLINK_AI_MODEL || "gpt-5-mini";

export async function GET() {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const baseUrl = process.env.NEON_AI_GATEWAY_BASE_URL?.replace(/\/+$/, "");
  const token = process.env.NEON_AI_GATEWAY_TOKEN;
  if (!baseUrl || !token) {
    return NextResponse.json({
      available: false,
      defaultModel: DEFAULT_MODEL,
      error: "Neon AI Gateway is not configured for this environment.",
    }, { status: 503 });
  }

  try {
    const response = await fetch(`${baseUrl}/v1/models`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      return NextResponse.json({
        available: false,
        defaultModel: DEFAULT_MODEL,
        error: response.status === 403
          ? "Neon AI Gateway has no enabled models for this branch. Check prepaid credits and model access."
          : "Unable to retrieve the Neon AI model catalog.",
      }, { status: response.status === 403 ? 402 : 502 });
    }

    const data = await response.json();
    const models = Array.isArray(data?.data) ? data.data : [];
    const enabled = models
      .filter((model: any) => model && model.enabled === true)
      .map((model: any) => ({
        id: String(model.id || ""),
        name: String(model.name || model.id || ""),
        provider: String(model.owned_by || ""),
      }))
      .filter((model: { id: string }) => model.id.length > 0);

    return NextResponse.json({
      available: enabled.length > 0,
      defaultModel: DEFAULT_MODEL,
      defaultModelAvailable: enabled.some((model: { id: string }) => model.id === DEFAULT_MODEL),
      models: enabled,
      totalEnabled: enabled.length,
    });
  } catch (error) {
    console.error("GET /api/ai/models:", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({
      available: false,
      defaultModel: DEFAULT_MODEL,
      error: "Unable to reach the Neon AI Gateway.",
    }, { status: 502 });
  }
}
