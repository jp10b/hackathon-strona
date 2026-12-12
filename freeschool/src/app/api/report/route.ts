import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, isAdmin, jsonError, readJson, uuid, zodMessage } from "@/lib/api";
import { safeEqual } from "@/lib/auth";
import { must } from "@/lib/db";
import { buildReport } from "@/lib/report";
import { reportMessage, sendSlack } from "@/lib/slack";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Room } from "@/lib/types";

function isCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  return Boolean(secret) && safeEqual(header, `Bearer ${secret}`);
}

/** Vercel Cron: raport z ostatnich 24 h dla wszystkich sal. */
export const GET = handle(async (request: NextRequest) => {
  if (!isCron(request) && !(await isAdmin(request))) return jsonError(401, "Brak autoryzacji");

  const db = supabaseAdmin();
  const rooms = must(await db.from("rooms").select("id, name").order("name"), "rooms") as Room[];
  const reports = [];
  for (const room of rooms) {
    const report = await buildReport(db, room, 24);
    const { text, blocks } = reportMessage(report);
    reports.push({ ...report, slack: await sendSlack(text, blocks) });
  }
  return NextResponse.json({ ok: true, reports });
});

const Body = z.object({
  room_id: uuid,
  hours: z.number().min(1).max(24 * 31).default(24),
});

/** Przycisk „Wyślij raport na Slacka” z dashboardu. */
export const POST = handle(async (request: NextRequest) => {
  if (!isCron(request) && !(await isAdmin(request))) return jsonError(401, "Brak autoryzacji");
  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error));

  const db = supabaseAdmin();
  const room = must(
    await db.from("rooms").select("id, name").eq("id", parsed.data.room_id).single(),
    "rooms",
  ) as Room;
  const report = await buildReport(db, room, parsed.data.hours);
  const { text, blocks } = reportMessage(report);
  const slack = await sendSlack(text, blocks);
  return NextResponse.json({ ok: true, report, slack });
});
