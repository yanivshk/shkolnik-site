/**
 * התרעות פיקוד העורף — לוגיקה טהורה (בלי רשת): סוגי איום, שטיחת היסטוריה, מצב נוכחי, וקריאת מבזקי חדשות.
 * המקור: התרעות פיקוד העורף כפי שהן מופצות ב-API הפתוח של "צבע אדום" (שרתי פיקוד העורף חוסמים גישה מחוץ לישראל),
 * ומבזקי ynet ומעריב לדיווחים על נפילות ויירוטים. נבדק ב-tests/alerts.test.mts.
 */

/** סוגי האיום כפי שפיקוד העורף מסווג אותם */
export const THREATS: Record<number, string> = {
  0: "ירי רקטות וטילים",
  1: "אירוע חומרים מסוכנים",
  2: "חשש לחדירת מחבלים",
  3: "רעידת אדמה",
  4: "חשש לצונאמי",
  5: "חדירת כלי טיס עוין",
  6: "חשש לאירוע רדיולוגי",
  7: "ירי בלתי קונבנציונלי",
  8: "התרעה",
  9: "תרגיל פיקוד העורף",
};
export const threatName = (t: number) => THREATS[t] ?? "התרעה";

export type RawAlert = { time: number; cities: string[]; threat: number; isDrill?: boolean };
export type RawGroup = { id: number; alerts: RawAlert[] };
export type Alert = { key: string; event: number; time: number; threat: number; drill: boolean; cities: string[] };

/** היסטוריה → רשימת התרעות שטוחה, מהחדשה לישנה, רק בחלון הזמן המבוקש */
export function flatten(groups: RawGroup[], now: number, windowSec: number): Alert[] {
  const out: Alert[] = [];
  for (const g of Array.isArray(groups) ? groups : []) {
    (Array.isArray(g?.alerts) ? g.alerts : []).forEach((a, i) => {
      if (!Number.isFinite(a?.time) || !Array.isArray(a.cities) || now - a.time > windowSec || a.time > now + 120) return;
      out.push({ key: `${g.id}-${i}-${a.time}`, event: g.id, time: a.time, threat: Number(a.threat) || 0, drill: !!a.isDrill, cities: a.cities.filter((c) => typeof c === "string") });
    });
  }
  return out.sort((a, b) => b.time - a.time);
}

export type Active = { time: number; threat: number; drill: boolean; cities: string[] };
/** התרעות פעילות מה-API (מבנה גמיש — שדות חסרים מקבלים ברירת מחדל) */
export function parseActive(raw: unknown, now: number): Active[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((n) => {
      const o = n as { time?: number; threat?: number; isDrill?: boolean; cities?: unknown };
      return { time: Number(o.time) || now, threat: Number(o.threat) || 0, drill: !!o.isDrill, cities: Array.isArray(o.cities) ? o.cities.filter((c): c is string => typeof c === "string") : [] };
    })
    .filter((a) => a.cities.length > 0);
}

export type Status = { level: "active" | "recent" | "calm"; last: number | null };
/** מצב: התרעה פעילה / התרעה ב-10 הדקות האחרונות / שקט */
export function statusOf(active: Active[], alerts: Alert[], now: number): Status {
  const real = alerts.filter((a) => !a.drill);
  const last = real.length ? real[0].time : null;
  if (active.some((a) => !a.drill)) return { level: "active", last: last ?? now };
  if (last !== null && now - last < 600) return { level: "recent", last };
  return { level: "calm", last };
}

/** אירוע = כל ההתרעות עם אותו מזהה: התחלה, סוף, סוגי איום ומספר יישובים */
export function events(alerts: Alert[]) {
  const m = new Map<number, { event: number; start: number; end: number; threats: Set<number>; cities: Set<string>; drill: boolean }>();
  for (const a of alerts) {
    const e = m.get(a.event) ?? { event: a.event, start: a.time, end: a.time, threats: new Set<number>(), cities: new Set<string>(), drill: a.drill };
    e.start = Math.min(e.start, a.time); e.end = Math.max(e.end, a.time); e.threats.add(a.threat); a.cities.forEach((c) => e.cities.add(c));
    m.set(a.event, e);
  }
  return [...m.values()].sort((a, b) => b.end - a.end).map((e) => ({ event: e.event, start: e.start, end: e.end, threats: [...e.threats], count: e.cities.size, drill: e.drill }));
}

/* ---------------- מבזקי חדשות ---------------- */
export type News = { title: string; link: string; time: number; source: string };
const ENT: Record<string, string> = { "&quot;": '"', "&apos;": "'", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&#39;": "'" };
const clean = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(quot|apos|amp|lt|gt|#39);/g, (m) => ENT[m] ?? m).replace(/<[^>]+>/g, "").trim();
export function parseRss(xml: string, source: string): News[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.map((it) => {
    const tag = (t: string) => clean((it.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) ?? [])[1] ?? "");
    return { title: tag("title"), link: tag("link"), time: Math.floor(Date.parse(tag("pubDate")) / 1000), source };
  }).filter((n) => n.title && /^https:\/\//.test(n.link) && Number.isFinite(n.time));
}
/** מבזק רלוונטי: ירי, יירוט, נפילה, התרעה וכד' */
const KW = /טיל|רקט|יירוט|יורט|ירוט|נפיל|נפל |נפלה|שיגור|שוגר|אזעק|התרע|פיקוד העורף|כטב"ם|כטב״ם|כלי טיס|רסיס|פגיעה|מרחב מוגן|מיירט|חץ|כיפת ברזל|קלע דוד/;
export const isRelevant = (title: string) => KW.test(title);

/** שעה מדויקת בשעון ישראל */
export const hms = (t: number) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(t * 1000));
export const dayLabel = (t: number, now: number) => {
  const f = (x: number) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric" }).format(new Date(x * 1000));
  return f(t) === f(now) ? "היום" : f(t) === f(now - 86400) ? "אתמול" : f(t);
};
export function ago(sec: number) {
  if (sec < 60) return "עכשיו";
  if (sec < 3600) return `לפני ${Math.floor(sec / 60)} דק׳`;
  if (sec < 86400) { const h = Math.floor(sec / 3600); return h === 1 ? "לפני שעה" : h === 2 ? "לפני שעתיים" : `לפני ${h} שעות`; }
  const d = Math.floor(sec / 86400); return d === 1 ? "אתמול" : `לפני ${d} ימים`;
}
