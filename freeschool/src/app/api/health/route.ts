import { connection, NextResponse } from "next/server";
import { authEnabled } from "@/lib/auth";

/** Co jest skonfigurowane po stronie serwera (bez ujawniania wartości). */
export async function GET() {
  await connection(); // zawsze w czasie requestu, nie w buildzie
  return NextResponse.json({
    ok: true,
    secret_key: Boolean(process.env.SUPABASE_SECRET_KEY),
    slack: Boolean(process.env.SLACK_WEBHOOK_URL),
    auth: authEnabled(),
    cron: Boolean(process.env.CRON_SECRET),
  });
}
