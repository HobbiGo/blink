import { NextResponse } from "next/server";
import { Pool } from "pg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const envCheck = {
    databaseUrl: Boolean(process.env.DATABASE_URL),
    r2AccountId: Boolean(process.env.R2_ACCOUNT_ID),
    r2BucketName: Boolean(process.env.R2_BUCKET_NAME),
    r2Endpoint: Boolean(process.env.R2_ENDPOINT),
    r2AccessKeyId: Boolean(process.env.R2_ACCESS_KEY_ID),
    r2SecretAccessKey: Boolean(process.env.R2_SECRET_ACCESS_KEY),
    r2PublicBaseUrl: Boolean(process.env.R2_PUBLIC_BASE_URL),
    livekitUrl: Boolean(process.env.LIVEKIT_URL),
    livekitApiKey: Boolean(process.env.LIVEKIT_API_KEY),
    livekitApiSecret: Boolean(process.env.LIVEKIT_API_SECRET),
    authSecret: Boolean(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET),
  };

  let dbConnected = false;
  let dbError: string | null = null;

  if (process.env.DATABASE_URL) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    });

    try {
      await pool.query("SELECT 1");
      dbConnected = true;
    } catch (err) {
      dbError = err instanceof Error ? err.message : "Database connection failed";
    } finally {
      await pool.end().catch(() => {});
    }
  } else {
    dbError = "DATABASE_URL is not set";
  }

  return NextResponse.json(
    {
      service: "blin9-readiness",
      timestamp: new Date().toISOString(),
      dbConnected,
      dbError,
      env: envCheck,
    },
    { status: dbConnected ? 200 : 503 }
  );
}
