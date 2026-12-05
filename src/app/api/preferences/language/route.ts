import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const LANGUAGES = new Set(["id", "en", "zh-CN", "ja", "ko", "es", "fr", "ar", "fil", "vi", "km"]);

async function currentUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function GET() {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const result = await db.query(
      "SELECT language_code FROM blink_user_preferences WHERE user_id = $1 LIMIT 1",
      [userId]
    );
    return NextResponse.json({ success: true, language: result.rows[0]?.language_code ?? null });
  } catch (error) {
    console.error("Read language preference error:", error);
    return NextResponse.json({ success: false, error: "Language preference storage is not ready. Apply the language preference migration first." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const language = body && typeof body === "object" && "language" in body
    ? (body as { language?: unknown }).language
    : null;

  if (typeof language !== "string" || !LANGUAGES.has(language)) {
    return NextResponse.json({ success: false, error: "Unsupported language" }, { status: 400 });
  }

  try {
    await db.query(
      `INSERT INTO blink_user_preferences (user_id, language_code, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id) DO UPDATE
       SET language_code = EXCLUDED.language_code, updated_at = NOW()`,
      [userId, language]
    );
    return NextResponse.json({ success: true, language });
  } catch (error) {
    console.error("Save language preference error:", error);
    return NextResponse.json({ success: false, error: "Language preference storage is not ready. Apply the language preference migration first." }, { status: 503 });
  }
}
