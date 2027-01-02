import "server-only";
import { cookies } from "next/headers";
import { ConfigError, db } from "./db";
import { createToken, readToken, safeEqual } from "./token";
import type { Role } from "./types";

const COOKIE = "shift_session";
const MAX_AGE = 60 * 60 * 24 * 30;
const MAX_FAILURES = 10;
const prod = process.env.NODE_ENV === "production";

/**
 * ברירת מחדל קיימת רק בפיתוח. בפרודקשן אין סיסמה בקוד (הריפו עשוי להיות ציבורי),
 * ותפקיד בלי סיסמה מוגדרת פשוט חסום.
 */
const passwords = (): Record<Role, string | null> => ({
  admin: process.env.ADMIN_PASSWORD || (prod ? null : "admin"),
  viewer: process.env.VIEWER_PASSWORD || (prod ? null : "viewer"),
});

let stored: string | undefined;
async function secret(): Promise<string> {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (!stored) {
    const { rows } = await (await db()).query("select value from meta where key = 'session_secret'");
    stored = rows[0].value as string;
  }
  return stored;
}

export async function getRole(): Promise<Role | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? readToken(token, await secret(), passwords()) : null;
}

/** בודק סיסמה ופותח סשן. הניסיון נספר לפני הבדיקה, כך שבקשות מקבילות לא עוקפות את המגבלה. */
export async function login(password: string, ip: string): Promise<Role | "wrong" | "blocked"> {
  const pass = passwords();
  if (!pass.admin) throw new ConfigError("לא הוגדרה סיסמת מנהל (ADMIN_PASSWORD)");
  const pool = await db();
  const { rows } = await pool.query(
    `insert into login_attempts as a values ($1, 1, now() + interval '15 minutes')
     on conflict (ip) do update set
       count = case when a.resets_at < now() then 1 else a.count + 1 end,
       resets_at = case when a.resets_at < now() then excluded.resets_at else a.resets_at end
     returning count`,
    [ip],
  );
  if (rows[0].count > MAX_FAILURES) return "blocked";

  const role = (["admin", "viewer"] as const).find((r) => pass[r] && safeEqual(password, pass[r]));
  if (!role) return "wrong";

  // הצלחה לא נספרת, אך גם לא מאפסת: מי שיש לו סיסמת צפייה לא יוכל לאפס את המונה כדי לנחש את סיסמת המנהל
  await pool.query("update login_attempts set count = greatest(count - 1, 0) where ip = $1", [ip]);
  const token = createToken(role, Date.now() + MAX_AGE * 1000, await secret(), pass[role]!);
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: prod, sameSite: "lax", path: "/", maxAge: MAX_AGE });
  return role;
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}
