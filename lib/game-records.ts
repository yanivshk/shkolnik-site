import "server-only";
import { get, put } from "@vercel/blob";
import { checkRecord, type GameId, type GameRecord } from "./game-records-core";

/**
 * שיאי המשחקים — נשמרים במאגר Vercel Blob פרטי (קובץ JSON אחד לכל משחק).
 * אם המאגר לא מחובר (אין BLOB_STORE_ID / BLOB_READ_WRITE_TOKEN) — הפיצ'ר פשוט כבוי והמשחקים עובדים כרגיל.
 */
// מאגר מחובר: בדרך החדשה של Vercel (BLOB_STORE_ID + OIDC אוטומטי) או בטוקן הישן
export const recordsEnabled = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
const path = (game: GameId) => `records/${game}.json`;
/** המאגר יכול להיות פרטי (מומלץ) או ציבורי — מנסים פרטי, ואם המאגר ציבורי עוברים אליו ושומרים את הבחירה */
let access: "private" | "public" = "private";
async function withAccess<T>(fn: (a: "private" | "public") => Promise<T>): Promise<T> {
  try { return await fn(access); }
  catch (e) {
    const other = access === "private" ? "public" : "private";
    const r = await fn(other);
    access = other;
    void e;
    return r;
  }
}

export async function readRecord(game: GameId): Promise<GameRecord | null> {
  if (!recordsEnabled()) return null;
  try {
    const r = await withAccess((a) => get(path(game), { access: a, useCache: false }));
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
  await withAccess((a) => put(path(game), JSON.stringify(record), { access: a, allowOverwrite: true, addRandomSuffix: false, contentType: "application/json", ...(a === "public" ? { cacheControlMaxAge: 60 } : {}) }));
  return { ok: true, record };
}
