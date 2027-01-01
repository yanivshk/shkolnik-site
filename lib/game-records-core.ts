/**
 * בדיקות לשיאי משחקים — לוגיקה טהורה (נבדקת ב-tests/game-records.test.mts).
 * שם: שם פרטי בעברית בלבד, 2–10 תווים (אותיות עבריות, רווח, גרש), בלי מילים פוגעניות.
 * ניקוד: מספר שלם, גבוה מהשיא הנוכחי, ומתקבל על הדעת ביחס לזמן המשחק.
 */
export const GAMES = ["maze-munch", "space-invasion", "galgal", "highway", "circuit", "gold-cave", "neon-storm", "vortex"] as const;
export type GameId = (typeof GAMES)[number];
export type GameRecord = { score: number; name: string; at: string };

export const NAME_MAX = 10;
/** משאיר רק תווים מותרים בזמן ההקלדה: אותיות עבריות, רווח, גרש ומקף */
export const hebrewOnly = (s: string) => s.replace(/[^א-ת '׳״-]/g, "").replace(/^\s+/, "").replace(/\s{2,}/g, " ").slice(0, NAME_MAX);

export const isGame = (s: string): s is GameId => (GAMES as readonly string[]).includes(s);

const BLOCKED = ["זונה", "שרמוט", "כוס", "זין", "מניאק", "בן זונה", "fuck", "shit", "bitch", "dick", "porn", "sex", "nazi", "נאצי", "http", "www", ".com"];

/** מנקה שם: רווחים כפולים, תווים מותרים בלבד */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > NAME_MAX) return null;
  if (!/^[א-ת][א-ת '׳״-]*$/.test(s)) return null;
  const low = s.toLowerCase();
  if (BLOCKED.some((w) => low.includes(w))) return null;
  return s;
}

/** תקרת ניקוד סבירה לפי זמן משחק (שניות) — מונע שליחת מספרים מומצאים בקלות */
const MAX_RATE: Record<GameId, number> = { "maze-munch": 450, "space-invasion": 220, galgal: 700, highway: 400, circuit: 200, "gold-cave": 500, "neon-storm": 1500, vortex: 600 };

export function checkRecord(game: GameId, body: unknown, current: GameRecord | null):
  | { ok: true; score: number; name: string }
  | { ok: false; error: string } {
  const b = (body ?? {}) as { score?: unknown; name?: unknown; seconds?: unknown };
  const score = Number(b.score), seconds = Number(b.seconds);
  if (!Number.isInteger(score) || score <= 0 || score > 999_999) return { ok: false, error: "ניקוד לא תקין" };
  if (!Number.isFinite(seconds) || seconds < 5 || score > seconds * MAX_RATE[game] + 1500) return { ok: false, error: "ניקוד לא תקין" };
  if (current && score <= current.score) return { ok: false, error: "השיא כבר גבוה יותר" };
  const name = cleanName(b.name);
  if (!name) return { ok: false, error: "שם לא תקין — 2 עד 10 אותיות בעברית" };
  return { ok: true, score, name };
}
