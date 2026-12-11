import { NextResponse } from "next/server";
import { isGame } from "@/lib/game-records-core";
import { readRecord, recordsEnabled, submitRecord } from "@/lib/game-records";

export const dynamic = "force-dynamic";

/** הגבלת קצב פשוטה לכל כתובת (בזיכרון של המופע) */
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 6;
}

export async function GET(_req: Request, { params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  if (!isGame(game)) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ enabled: recordsEnabled(), record: await readRecord(game) }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request, { params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  if (!isGame(game)) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!recordsEnabled()) return NextResponse.json({ ok: false, error: "שמירת שיאים לא זמינה" }, { status: 503 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "?";
  if (limited(ip)) return NextResponse.json({ ok: false, error: "יותר מדי ניסיונות, נסו שוב בעוד דקה" }, { status: 429 });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 }); }
  const res = await submitRecord(game, body);
  return NextResponse.json(res, { status: res.ok ? 200 : 409 });
}
