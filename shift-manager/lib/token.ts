import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Role } from "./types.ts";

const sha = (s: string) => createHash("sha256").update(s).digest();

/** השוואה בזמן קבוע, ללא תלות באורך */
export const safeEqual = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

/** הסיסמה היא חלק מהמפתח, ולכן החלפת סיסמה מנתקת את כל מי שהתחבר עם הקודמת */
const sign = (payload: string, secret: string, password: string) =>
  createHmac("sha256", createHmac("sha256", secret).update(password).digest()).update(payload).digest("base64url");

export function createToken(role: Role, expires: number, secret: string, password: string): string {
  const payload = `${role}.${expires}`;
  return `${payload}.${sign(payload, secret, password)}`;
}

export function readToken(
  token: string | undefined,
  secret: string,
  passwords: Record<Role, string | null>,
  now = Date.now(),
): Role | null {
  const [role, expires, mac, ...rest] = (token ?? "").split(".");
  if (rest.length || !mac || (role !== "admin" && role !== "viewer")) return null;
  const password = passwords[role];
  if (!password || !safeEqual(mac, sign(`${role}.${expires}`, secret, password))) return null;
  return Number(expires) > now ? role : null;
}
