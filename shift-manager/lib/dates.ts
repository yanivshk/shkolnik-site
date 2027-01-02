import type { View } from "./types.ts";

/** כל התאריכים הם מחרוזות YYYY-MM-DD; החישוב ב-UTC כדי ששעון קיץ לא יזיז ימים. */
const DAY = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

const WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
export { WEEKDAYS };

export function isDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^20\d\d-\d\d-\d\d$/.test(v)) return false;
  const t = ms(v);
  return !Number.isNaN(t) && iso(t) === v;
}

/** התאריך הנוכחי בישראל */
export const todayInIsrael = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

export const addDays = (d: string, n: number) => iso(ms(d) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
export const weekday = (d: string) => new Date(ms(d)).getUTCDay();
export const weekdayName = (d: string) => WEEKDAYS[weekday(d)];
export const formatDate = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** שבוע ראשון–שבת, או חודש קלנדרי מלא */
export function rangeOf(view: View, d: string): { from: string; to: string } {
  if (view === "week") {
    const from = addDays(d, -weekday(d));
    return { from, to: addDays(from, 6) };
  }
  const [y, m] = d.split("-").map(Number);
  return { from: `${d.slice(0, 7)}-01`, to: iso(Date.UTC(y, m, 0)) };
}

/** מעבר שבוע/חודש. במעבר חודש היום מוצמד לסוף החודש (31/01 ← 28/02) */
export function step(view: View, d: string, dir: 1 | -1): string {
  if (view === "week") return addDays(d, 7 * dir);
  const [y, m, day] = d.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + dir + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, m - 1 + dir, Math.min(day, last)));
}

export function daysIn(from: string, to: string): string[] {
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i));
}

export function rangeTitle(view: View, d: string): string {
  const { from, to } = rangeOf(view, d);
  if (view === "month") return `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
  return `${formatDate(from)} – ${formatDate(to)}`;
}
