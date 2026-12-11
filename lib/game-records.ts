import "server-only";
import { get, put } from "@vercel/blob";
import { checkRecord, type GameId, type GameRecord } from "./game-records-core";

/**
 * שיאי המשחקים — נשמרים במאגר Vercel Blob פרטי (קובץ JSON אחד לכל משחק).
 * אם המאגר לא מחובר (אין BLOB_READ_WRITE_TOKEN) — הפיצ'ר פשוט כבוי והמשחקים עובדים כרגיל.
 */
export const recordsEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const path = (game: GameId) => `records/${game}.json`;

export async function readRecord(game: GameId): Promise<GameRecord | null> {
  if (!recordsEnabled()) return null;
  try {
    const r = await get(path(game), { access: "private", useCache: false });
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    const o = JSON.parse(await new Response(r.stream).text());
    return Number.isFinite(o?.score) && typeof o?.name === "string" ? { score: o.score, name: o.name, at: String(o.at ?? "") } : null;
  } catch {
    return null;
  }
}

/** שומר שיא חדש רק אם הוא עובר את הבדיקות וגבוה מהשיא הנוכחי */
export async function submitRecord(game: GameId, body: unknown): Promise<{ ok: true; record: GameRecord } | { ok: false; error: string; record: GameRecord | null }> {
  const current = await readRecord(game);
  const res = checkRecord(game, body, current);
  if (!res.ok) return { ok: false, error: res.error, record: current };
  const record: GameRecord = { score: res.score, name: res.name, at: new Date().toISOString() };
  await put(path(game), JSON.stringify(record), { access: "private", allowOverwrite: true, addRandomSuffix: false, contentType: "application/json" });
  return { ok: true, record };
}
