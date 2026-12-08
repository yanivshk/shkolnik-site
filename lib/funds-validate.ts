/**
 * אימות נתוני הקרנות — רץ פעמיים: בשרת לפני שמירת הדף, ושוב בדפדפן לפני ההצגה.
 * 1. טווחים: ערך מחוץ לטווח הגיוני נמחק (לא מוצג).
 * 2. הצלבה פנימית לכל מסלול: שרשור התשואות החודשיות מינואר = התשואה הרשמית מתחילת השנה.
 *    מסלול שלא מתיישב — תשואת 12 החודשים והגרף שלו (שמחושבים מהתשואות החודשיות) לא מוצגים.
 * 3. שלמות: מספיק מסלולים ו-12 חודשים מלאים; אחרת הנתונים כולם נדחים (ונשארים הנתונים הקודמים).
 * בלי תלויות — נבדק ב-tests/funds-validate.test.mts.
 */

import type { Fund, FundsData } from "./funds";

/** טווחים הגיוניים (אחוזים, מלבד היקף נכסים במיליוני ₪) */
const RANGE: Partial<Record<keyof Fund, [number, number]>> = {
  m1: [-30, 30],
  ytd: [-60, 150],
  y1: [-60, 150],
  y3: [-80, 400],
  y5: [-80, 600],
  avg3: [-40, 80],
  avg5: [-40, 80],
  fee: [0, 3],
  depositFee: [0, 10],
  sd: [0, 80],
  sharpe: [-10, 10],
  alpha: [-50, 50],
  stocks: [-50, 300], // חשיפה דרך נגזרים יכולה לעבור 100%
  foreign: [-50, 300],
  fx: [-50, 300],
  liquid: [0, 100],
};

/** מינימום מסלולים בחודש מלא — קרנות השתלמות ~245, קופות גמל ~523, פנסיה ~293, ביטוח מנהלים ~201 */
export const MIN_BY_KIND = { gemel: 200, kupot: 430, pension: 230, insurance: 160 } as const;
export const MIN_FUNDS = MIN_BY_KIND.gemel;
/** סטייה מותרת בהצלבת מתחילת השנה (נקודות אחוז) — עיגול התשואות החודשיות לשתי ספרות */
export const YTD_TOLERANCE = 0.15;

const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** שרשור תשואות חודשיות (באחוזים) לתשואה מצטברת */
export const chain = (xs: number[]) => (xs.reduce((a, x) => a * (1 + x / 100), 1) - 1) * 100;

/** התשואות החודשיות מתחילת השנה מתיישבות עם התשואה הרשמית מתחילת השנה? (null = אין מספיק נתונים לבדוק) */
export function ytdConsistent(f: Pick<Fund, "series" | "ytd">, months: string[]): boolean | null {
  if (!fin(f.ytd) || months.length !== f.series.length) return null;
  const year = months[months.length - 1].slice(0, 4);
  const xs = f.series.filter((_, i) => months[i].slice(0, 4) === year);
  if (!xs.length || xs.some((x) => !fin(x))) return null;
  return Math.abs(chain(xs as number[]) - f.ytd) <= YTD_TOLERANCE;
}

/** מנקה מסלול אחד: ערכים מחוץ לטווח נמחקים; מסלול שלא מתיישב בהצלבה — בלי 12 חודשים וגרף */
export function cleanFund(f: Fund, months: string[]): Fund & { checked: boolean | null } {
  const out = { ...f } as Fund & { checked: boolean | null };
  for (const [k, [lo, hi]] of Object.entries(RANGE) as [keyof Fund, [number, number]][]) {
    const v = out[k];
    if (v != null && (!fin(v) || v < lo || v > hi)) (out as Record<string, unknown>)[k] = null;
  }
  out.series = f.series.map((x) => (fin(x) && x >= -30 && x <= 30 ? x : null));
  if (!fin(out.assets) || out.assets < 0) out.assets = 0;
  out.checked = ytdConsistent(out, months);
  if (out.checked === false) {
    out.y1 = null;
    out.series = out.series.map(() => null);
  }
  return out;
}

export type FundsCheck = { ok: boolean; issues: string[]; data: FundsData | null };

/** בדיקה מלאה: מבנה, שלמות (מסלולים + 12 חודשים), טווחים והצלבה. data=null → לא להציג */
export function validateFunds(d: unknown): FundsCheck {
  const x = d as FundsData;
  if (!x || typeof x !== "object" || !Array.isArray(x.funds) || !Array.isArray(x.months)) return { ok: false, issues: ["מבנה לא תקין"], data: null };
  const issues: string[] = [];
  if (!/^\d{6}$/.test(x.period ?? "")) issues.push("חודש דיווח לא תקין");
  if (x.months.length !== 12 || x.months[11] !== x.period) issues.push("רשימת החודשים לא תקינה");
  const min = MIN_BY_KIND[(x.kind ?? "gemel") as keyof typeof MIN_BY_KIND] ?? MIN_FUNDS;
  if (x.funds.length < min) issues.push(`רק ${x.funds.length} מסלולים`);
  // חודש שלא נטען בכלל — לאף מסלול אין בו תשואה
  const missing = x.months.filter((_, i) => !x.funds.some((f) => fin(f.series?.[i])));
  if (missing.length) issues.push(`חסרים נתונים לחודשים ${missing.join(", ")}`);
  if (issues.length) return { ok: false, issues, data: null };

  const funds = x.funds.map((f) => cleanFund(f, x.months));
  const bad = funds.filter((f) => f.checked === false);
  // יותר מ-10% מהמסלולים לא מתיישבים — כנראה בעיה בנתונים עצמם
  if (bad.length > funds.length * 0.1) return { ok: false, issues: [`${bad.length} מסלולים לא עברו הצלבה`], data: null };
  if (bad.length) issues.push(`${bad.length} מסלולים בלי 12 חודשים/גרף (לא עברו הצלבה): ${bad.slice(0, 5).map((f) => f.id).join(", ")}`);
  return { ok: true, issues, data: { ...x, funds, ok: true } };
}
