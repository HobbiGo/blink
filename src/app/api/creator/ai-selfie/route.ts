import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 10 * 1024 * 1024;
const DAILY_LIMIT = 3;

export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "AI Selfie belum dikonfigurasi pada Vercel Preview. Tambahkan OPENAI_API_KEY di pengaturan secret Preview." }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid image request." }, { status: 400 });
  }
  const image = form.get("image");
  const prompt = typeof form.get("prompt") === "string" ? String(form.get("prompt")).trim() : "";
  const consent = form.get("consent") === "true";
  if (!(image instanceof File) || !ALLOWED_TYPES.has(image.type) || image.size <= 0 || image.size > MAX_BYTES) {
    return NextResponse.json({ error: "Pilih foto JPG, PNG, atau WebP maksimal 10 MB." }, { status: 400 });
  }
  if (!prompt || prompt.length > 500) {
    return NextResponse.json({ error: "Prompt AI Selfie harus berisi 1–500 karakter." }, { status: 400 });
  }
  if (!consent) return NextResponse.json({ error: "Setujui pengiriman foto ke layanan AI sebelum memproses." }, { status: 400 });

  try {
    const quota = await db.query(
      `INSERT INTO blin9_ai_image_usage_daily(user_id,usage_date,request_count)
       VALUES($1,CURRENT_DATE,1)
       ON CONFLICT(user_id,usage_date)
       DO UPDATE SET request_count=blin9_ai_image_usage_daily.request_count+1,updated_at=now()
       WHERE blin9_ai_image_usage_daily.request_count < $2
       RETURNING request_count`,
      [userId, DAILY_LIMIT],
    );
    if (!quota.rows[0]) {
      return NextResponse.json({ error: "Batas AI Selfie hari ini sudah tercapai. Coba lagi besok.", dailyLimit: DAILY_LIMIT }, { status: 429 });
    }

    const providerForm = new FormData();
    providerForm.append("model", process.env.OPENAI_IMAGE_MODEL || "gpt-image-1");
    providerForm.append("image", image, image.name);
    providerForm.append("prompt", `Edit this portrait as a creative, respectful visual treatment. Preserve the person's identity and recognizable facial features. Do not change body shape, age, skin tone, or physical proportions. Apply this requested artistic direction: ${prompt}. Do not add text, logos, or watermarks.`);
    providerForm.append("size", "1024x1024");
    providerForm.append("output_format", "png");

    const response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: providerForm,
      signal: AbortSignal.timeout(55000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("AI Selfie provider error:", response.status, payload?.error?.message || "unknown");
      return NextResponse.json({ error: "Layanan AI gambar belum dapat memproses foto ini. Coba lagi nanti." }, { status: response.status === 429 ? 429 : 502 });
    }
    const base64 = payload?.data?.[0]?.b64_json;
    if (typeof base64 !== "string" || !base64) {
      return NextResponse.json({ error: "AI provider tidak mengembalikan gambar hasil edit." }, { status: 502 });
    }
    return NextResponse.json({ success: true, imageDataUrl: `data:image/png;base64,${base64}` });
  } catch (error) {
    console.error("POST creator AI Selfie:", error);
    return NextResponse.json({ error: "AI Selfie sedang tidak tersedia. Coba lagi nanti." }, { status: 502 });
  }
}
