import "server-only";

import { MIN_BY_KIND } from "./funds-validate";

/**
 * מוצרי חיסכון לטווח ארוך — נתוני משרד האוצר (רשות שוק ההון) ב-data.gov.il, ללא מפתח, מתעדכנים מדי חודש:
 *   gemel     — קרנות השתלמות (גמל-נט)
 *   kupot     — קופות גמל מכל הסוגים: תגמולים ופיצויים, גמל להשקעה, חיסכון לכל ילד, מרכזית לפיצויים, מטרה אחרת (גמל-נט)
 *   pension   — קרנות פנסיה, מקיפה וכללית (פנסיה-נט)
 *   insurance — ביטוח מנהלים, פוליסות חיסכון לפי תקופת הנפקה (ביטוח-נט)
 * לכל מסלול: תשואות (חודש, מתחילת השנה, 12 חודשים, 3 ו-5 שנים), דמי ניהול, היקף נכסים, סיכון וחשיפות.
 * 12 חודשים מחושבת משרשור 12 התשואות החודשיות האחרונות (רק כשכולן קיימות).
 * הנתונים עוברים אימות (lib/funds-validate.ts) לפני שהדף נשמר, ושוב בדפדפן לפני ההצגה.
 */

const API = "https://data.gov.il/api/3/action/datastore_search";
const REVALIDATE = 6 * 3600;

export type Kind = "gemel" | "kupot" | "pension" | "insurance";

/** סוגי קופות הגמל (FUND_CLASSIFICATION בגמל-נט) → שם קצר לתצוגה */
export const KUPOT_TYPES: [string, string][] = [
  ["תגמולים ואישית לפיצויים", "תגמולים ופיצויים"],
  ["קופת גמל להשקעה", "גמל להשקעה"],
  ["קופת גמל להשקעה - חסכון לילד", "חיסכון לכל ילד"],
  ["מרכזית לפיצויים", "מרכזית לפיצויים"],
  ["מטרה אחרת", "מטרה אחרת"],
];

const SOURCES: Record<Kind, { resource: string; filter?: Record<string, string | string[]>; label: string }> = {
  gemel: { resource: "a30dcbea-a1d2-482c-ae29-8f781f5025fb", filter: { FUND_CLASSIFICATION: "קרנות השתלמות" }, label: "גמל-נט" },
  kupot: { resource: "a30dcbea-a1d2-482c-ae29-8f781f5025fb", filter: { FUND_CLASSIFICATION: KUPOT_TYPES.map(([c]) => c) }, label: "גמל-נט" },
  pension: { resource: "6d47d6b5-cb08-488b-b333-f1e717b1e1bd", label: "פנסיה-נט" },
  insurance: { resource: "c6c62cc7-fe02-4b18-8f3e-813abfbb4647", label: "ביטוח-נט" },
};

export type Fund = {
  id: number;
  name: string; // השם הרשמי
  track: string; // שם המסלול בקיצור ("כללי", "מניות")
  company: string; // שם החברה בקיצור
  group: string; // קבוצת ההשוואה (מסלולים דומים)
  segment: string; // סוג המוצר בתוך הדף (פנסיה מקיפה / כללית, תקופת הפוליסה); ריק בקרנות השתלמות
  open: boolean; // פתוחה לכלל הציבור
  population: string;
  assets: number; // מיליוני ₪
  fee: number | null; // דמי ניהול מצבירה (ממוצע שנתי, %)
  depositFee: number | null; // דמי ניהול מהפקדה (%)
  m1: number | null; // חודש אחרון
  ytd: number | null;
  y1: number | null; // 12 חודשים
  y3: number | null; // מצטבר 3 שנים
  y5: number | null;
  avg3: number | null; // ממוצע שנתי
  avg5: number | null;
  sd: number | null;
  sharpe: number | null;
  alpha: number | null;
  stocks: number | null; // % מהנכסים
  foreign: number | null;
  fx: number | null;
  liquid: number | null;
  inception: string;
  series: (number | null)[]; // 12 התשואות החודשיות האחרונות, מהישנה לחדשה
};

export type FundsData = {
  kind?: Kind; // ברירת מחדל: gemel
  source?: string; // שם המאגר ("פנסיה-נט")
  period: string;
  months: string[];
  funds: Fund[];
  /** החברות המובילות (לפי נכסים במסלולים הפתוחים לציבור) */
  leading?: string[];
  ok: boolean;
  /** מתי הנתונים נמשכו ונבדקו (ISO) */
  checkedAt?: string;
};

type Rec = Record<string, string | number | null>;

async function search(resource: string, params: Record<string, string>): Promise<Rec[] | null> {
  try {
    const r = await fetch(`${API}?${new URLSearchParams({ resource_id: resource, ...params })}`, { next: { revalidate: REVALIDATE }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    // התשובה לפעמים מגיעה עם שורה נוספת אחרי ה-JSON
    const text = await r.text();
    const d = JSON.parse(text.slice(0, text.lastIndexOf("}") + 1));
    return d?.success ? (d.result.records as Rec[]) : null;
  } catch {
    return null;
  }
}

/** 12 החודשים שמסתיימים בחודש הנתון (YYYYMM), מהישן לחדש */
function last12(period: number): number[] {
  const out: number[] = [];
  let y = Math.floor(period / 100), m = period % 100;
  for (let i = 0; i < 12; i++) {
    out.unshift(y * 100 + m);
    m--; if (m === 0) { m = 12; y--; }
  }
  return out;
}

/** שמות קצרים לחברות (חברות מנהלות וחברות ביטוח) */
const COMPANIES: [RegExp, string][] = [
  [/^מיטב/, "מיטב"], [/^מור /, "מור"], [/^הפניקס/, "הפניקס"], [/^אנליסט/, "אנליסט"], [/^כלל /, "כלל"],
  [/^ילין לפידות/, "ילין לפידות"], [/^אלטשולר שחם/, "אלטשולר שחם"], [/^הראל/, "הראל"], [/^מגדל/, "מגדל"],
  [/^מנורה מבטחים/, "מנורה מבטחים"], [/^איילון/, "איילון"], [/^אינפיניטי/, "אינפיניטי"],
  [/^הכשרה/, "הכשרה"], [/ישיר|איי\.? ?די\.? ?איי/, "ישיר"], [/^גלובלנט/, "גלובלנט"],
];
/** החברות המובילות בקרנות השתלמות (לשמירה על הסדר הקיים) */
export const LEADING = ["מיטב", "מור", "הפניקס", "אנליסט", "כלל", "ילין לפידות", "אלטשולר שחם", "הראל", "מגדל", "מנורה מבטחים", "איילון", "אינפיניטי"];

const shortCompany = (corp: string) =>
  COMPANIES.find(([re]) => re.test(corp))?.[1] ??
  corp.replace(/\s*-?\s*חברה מנהלת\s*/g, " ").replace(/\s*בע["״]?מ\s*$/, "").replace(/^החברה (המנהלת של |לניהול )/, "").replace(/\s+/g, " ").trim();

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** המקור כותב S&P כ-"S1;P" */
const fixName = (s: string) => s.replace(/s1;p/gi, "S&P").replace(/\s+/g, " ").trim();

/** שם המסלול בלי שם החברה/הקרן ומילים כלליות */
function trackName(name: string, company: string, parent = "", kupot = false) {
  let t = name;
  if (parent) t = t.replace(new RegExp(esc(fixName(parent))), " ");
  // קופות גמל: סוג הקופה כבר מופיע בבחירת הסוג — לא חוזרים עליו בשם המסלול
  if (kupot) t = t
    .replace(/קופת גמל לחיסכון,? קופת גמל לתגמולים וקופת גמל אישית לפיצויים/g, " ")
    .replace(/(מסלול\s+)?ל?חוסכים המעדיפים סיכון (מועט|בינוני|מוגבר|גבוה)/g, "סיכון $2")
    .replace(/(אחר\s+)?חיסכון לכל ילד|לחיסכון ארוך טווח לילד/g, " ")
    .replace(/קופת גמל להשקעה לחיסכון ארוך טווח לילד|קופת גמל להשקעה|גמל להשקעה|קופת גמל|חיסכון לילד|מרכזית לפיצויים|קמ["״]פ|מסלולית/g, " ")
    .replace(/(^|\s)גמל(?=\s|$|-)/g, " ");
  const first = esc(company.split(" ")[0]);
  t = t
    // שם החברה בתחילת השם — רק כמילה שלמה ("כלל" לא נחתך מתוך "כללי")
    .replace(new RegExp(`^\\s*(${esc(company)}|${first})(?=[\\s\\-–]|מסלול|$)\\s*-?`), "")
    .replace(/^\s*(אי|איי)\.?\s?די\.?\s?(אי|איי)\.?\s*-?/, "")
    .replace(/(עוקב מדדים)[\s-]+(?=\1)/g, "")
    .replace(/מנוהל באמצעות\s+/g, "בניהול ")
    .replace(/ניהול תיקי השקעות|ניהול תיקים|בית השקעות/g, " ")
    .replace(/מתמחים באפיקי השקעה סחירים|עוקבי מדדים(?=\s+עוקב)/g, " ")
    .replace(/קרן (ה)?השתלמות|השתלמות|לשכירים ולעצמאים/g, " ")
    .replace(/(חברה ל)?ביטוח\s*בע["״]?מ|בע["״]?מ/g, " ")
    .replace(/^\s*[-–]?\s*(פנסיה\s+)?(מקיפה|כללית|משלימה|מקפת אישית|מקפת משלימה|פנסיה)(?=\s|$|-)/, " ")
    .replace(/\bמסלול\b|(^|\s)מסלול(?=\s|$)/g, " ")
    .replace(/^\s*השקעה\s+(?=כללי|בניהול)/, "")
    .replace(/^[\s\-–]+|[\s\-–]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return t || name;
}

/** קבוצת השוואה בקרנות השתלמות — לפי הסיווג הרשמי */
function groupOfficial(spec: string, sub: string): string {
  const s = `${spec}|${sub}`;
  if (sub === "כללי") return "כללי";
  // קופות גמל: מסלולי גיל, מסלולי סיכון בחיסכון לכל ילד, ומסלולים סולידיים
  if (/^עד 50$/.test(sub)) return "לבני 50 ומטה";
  if (/^50\s*-\s*60$/.test(sub)) return "לבני 50–60";
  if (/^60 ומעלה$/.test(sub)) return "לבני 60 ומעלה";
  if (/סיכון מועט/.test(sub)) return "סיכון מועט";
  if (/סיכון בינוני/.test(sub)) return "סיכון בינוני";
  if (/סיכון (גבוה|מוגבר)/.test(sub)) return "סיכון מוגבר";
  if (/ללא מניות|עד \d+% מניות/.test(sub)) return "סולידי (מעט מניות)";
  if (/s&p 500/i.test(sub)) return "S&P 500";
  if (/מניות/.test(sub) && !/משולב/.test(sub)) return "מניות";
  if (/אג["״]?ח|אשראי/.test(sub)) return "אג״ח ואשראי";
  if (/כספי/.test(sub)) return "כספי (שקלי)";
  if (/גמיש/.test(sub)) return "עוקב מדדים גמיש";
  if (/משולב/.test(sub)) return "משולב סחיר";
  if (/הלכ/.test(s)) return "הלכה";
  if (/קיימות/.test(s)) return "קיימות";
  return sub || spec || "אחר";
}

/** קבוצת השוואה בפנסיה ובביטוח (אין סיווג רשמי במאגר) — לפי שם המסלול */
export function groupByName(name: string): string {
  const n = fixName(name).toLowerCase();
  if (/מקבלי קצבה|זכאים קיימים|לזכאים/.test(n)) return "מקבלי קצבה";
  if (/(לבני|גילאי|לגילאי|גיל)\s*(50\s*ומטה|עד\s*50)/.test(n)) return "לבני 50 ומטה";
  if (/(לבני|גילאי|גיל)\s*50\s*(עד|-|–)\s*60/.test(n)) return "לבני 50–60";
  if (/(לבני|גילאי|גיל)\s*60\s*ומעלה/.test(n)) return "לבני 60 ומעלה";
  if (/s&p/.test(n)) return "S&P 500";
  if (/הלכ|שריע/.test(n)) return "הלכה";
  if (/קרן [חטי]['׳]|משתתף ברווחים/.test(n)) return "משתתף ברווחים";
  if (/ניהול אישי/.test(n)) return "ניהול אישי";
  if (/קיימות/.test(n)) return "קיימות";
  if (/כספי/.test(n)) return "כספי (שקלי)";
  if (/גמיש/.test(n)) return "עוקב מדדים גמיש";
  if (/אג["״]?ח|אשראי/.test(n)) return "אג״ח ואשראי";
  if (/משולב/.test(n)) return "משולב סחיר";
  if (/מניות/.test(n)) return "מניות";
  if (/כללי|מנוף/.test(n)) return "כללי";
  return "אחר";
}

/** סוג המוצר בתוך הדף */
function segmentOf(kind: Kind, r: Rec): string {
  const c = String(r.FUND_CLASSIFICATION ?? "");
  if (kind === "pension") return c === "קרנות חדשות" ? "פנסיה מקיפה" : "פנסיה כללית (משלימה)";
  if (kind === "insurance") return /2004/.test(c) ? "פוליסות מ-2004" : /1992/.test(c) ? "פוליסות 1992–2003" : /1990/.test(c) ? "פוליסות 1990–1991" : c;
  if (kind === "kupot") { const c2 = String(r.FUND_CLASSIFICATION ?? ""); return KUPOT_TYPES.find(([k]) => k === c2)?.[1] ?? c2; }
  return "";
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const pct = (part: unknown, total: number) => { const p = num(part); return p != null && total > 0 ? Math.round((p / total) * 1000) / 10 : null; };

export async function getSavings(kind: Kind): Promise<FundsData> {
  const src = SOURCES[kind];
  const base = { kind, source: src.label };
  if (process.env.MOCK_DATA === "1") return { ...mockFunds(kind), ...base };
  const head = await search(src.resource, { sort: "REPORT_PERIOD desc", limit: "1", fields: "REPORT_PERIOD" });
  const latest = num(head?.[0]?.REPORT_PERIOD);
  if (!latest) return { ...base, period: "", months: [], funds: [], ok: false };

  const filters = (p: number) => JSON.stringify({ REPORT_PERIOD: p, ...(src.filter ?? {}) });
  const full = (p: number) => search(src.resource, { filters: filters(p), limit: "1000" });
  // חודש שעוד לא דווח במלואו (הגופים מדווחים בהדרגה) — מציגים את החודש הקודם, השלם
  let period = latest;
  let cur = await full(period);
  if ((cur?.length ?? 0) < MIN_BY_KIND[kind]) {
    period = last12(latest)[10];
    cur = await full(period);
  }
  const months = last12(period);
  const past = await Promise.all(months.slice(0, -1).map((p) => search(src.resource, { filters: filters(p), fields: "FUND_ID,MONTHLY_YIELD", limit: "1000" })));
  if (!cur?.length) return { ...base, period: String(period), months: months.map(String), funds: [], ok: false };

  const monthly = past.map((rows) => new Map((rows ?? []).map((r) => [Number(r.FUND_ID), num(r.MONTHLY_YIELD)])));
  const funds: Fund[] = cur.map((r) => {
    const id = Number(r.FUND_ID);
    const assets = num(r.TOTAL_ASSETS) ?? 0;
    const name = fixName(String(r.FUND_NAME));
    const company = shortCompany(String((kind === "insurance" ? r.PARENT_COMPANY_NAME : r.MANAGING_CORPORATION) ?? ""));
    const series = [...monthly.map((m) => m.get(id) ?? null), num(r.MONTHLY_YIELD)];
    const y1 = series.every((x) => x != null) ? Math.round((series.reduce((a, x) => a * (1 + x! / 100), 1) - 1) * 10000) / 100 : null;
    const gm = kind === "gemel" || kind === "kupot";
    const population = gm ? String(r.TARGET_POPULATION ?? "") : "כלל האוכלוסיה";
    return {
      id,
      name,
      track: trackName(name, company, gm ? "" : String(r.PARENT_COMPANY_NAME ?? ""), kind === "kupot"),
      company,
      group: gm ? groupOfficial(String(r.SPECIALIZATION ?? ""), String(r.SUB_SPECIALIZATION ?? "")) : groupByName(name),
      segment: segmentOf(kind, r),
      open: population === "כלל האוכלוסיה",
      population,
      assets,
      fee: num(r.AVG_ANNUAL_MANAGEMENT_FEE),
      depositFee: num(r.AVG_DEPOSIT_FEE),
      m1: num(r.MONTHLY_YIELD),
      ytd: num(r.YEAR_TO_DATE_YIELD),
      y1,
      y3: num(r.YIELD_TRAILING_3_YRS),
      y5: num(r.YIELD_TRAILING_5_YRS),
      avg3: num(r.AVG_ANNUAL_YIELD_TRAILING_3YRS),
      avg5: num(r.AVG_ANNUAL_YIELD_TRAILING_5YRS),
      sd: num(r.STANDARD_DEVIATION),
      sharpe: num(r.SHARPE_RATIO),
      alpha: num(r.ALPHA),
      stocks: pct(r.STOCK_MARKET_EXPOSURE, assets),
      foreign: pct(r.FOREIGN_EXPOSURE, assets),
      fx: pct(r.FOREIGN_CURRENCY_EXPOSURE, assets),
      liquid: num(r.LIQUID_ASSETS_PERCENT),
      inception: String(r.INCEPTION_DATE ?? "").slice(0, 10),
      series,
    };
  });
  return { ...base, period: String(period), months: months.map(String), funds: funds.sort((a, b) => b.assets - a.assets), leading: leadingOf(kind, funds), ok: true, checkedAt: new Date().toISOString() };
}

/** החברות המובילות: בקרנות השתלמות — הרשימה הקבועה; אחרת — לפי סך הנכסים במסלולים הפתוחים */
function leadingOf(kind: Kind, funds: Fund[]): string[] {
  if (kind === "gemel") return LEADING;
  const sum = new Map<string, number>();
  for (const f of funds) if (f.open) sum.set(f.company, (sum.get(f.company) ?? 0) + f.assets);
  return [...sum].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c]) => c);
}

export const getFunds = () => getSavings("gemel");

/** נתוני דמה לבדיקות (MOCK_DATA=1) — 12 חברות × 4 קבוצות × 5 מסלולים, עקביים (מתחילת השנה = שרשור החודשים) */
function mockFunds(kind: Kind = "gemel"): FundsData {
  const months = last12(202610).map(String);
  const groups = ["כללי", "מניות", "S&P 500", "אג״ח ואשראי"];
  const chain = (xs: number[]) => Math.round((xs.reduce((a, x) => a * (1 + x / 100), 1) - 1) * 10000) / 100;
  const funds: Fund[] = [];
  LEADING.forEach((company, ci) =>
    groups.forEach((group, gi) => {
      for (let v = 0; v < 5; v++) {
        const base = [0.6, 1.1, 1.3, 0.35][gi] + ((ci * 7 + gi * 3 + v * 5) % 9) / 40;
        const series = Array.from({ length: 12 }, (_, i) => Math.round((base + Math.sin(ci + i + gi + v) * (gi === 3 ? 0.4 : 1.6)) * 100) / 100);
        const y1 = chain(series);
        const ytd = chain(series.filter((_, i) => months[i].startsWith("2026")));
        const track = v ? `${group} ${v + 1}` : group;
        funds.push({
          id: 1000 + ci * 100 + gi * 10 + v, name: `${company} ${kind === "gemel" ? "השתלמות" : kind === "pension" ? "פנסיה" : "ביטוח"} ${track}`, track, company, group, segment: kind === "pension" ? (v % 2 ? "פנסיה כללית (משלימה)" : "פנסיה מקיפה") : kind === "insurance" ? "פוליסות מ-2004" : "", open: true, population: "כלל האוכלוסיה",
          assets: 30000 / (ci + 1) / (gi + 1) / (v + 1), fee: 0.5 + (ci % 4) / 20, depositFee: null, m1: series[11], ytd, y1,
          y3: Math.round(y1 * 3.4 * 100) / 100, y5: Math.round(y1 * 5 * 100) / 100, avg3: Math.round(y1 * 1.05 * 100) / 100, avg5: Math.round(y1 * 0.95 * 100) / 100,
          sd: 4 + gi * 2, sharpe: Math.round((0.6 + (ci % 5) / 10) * 100) / 100, alpha: (ci % 3) - 1, stocks: [45, 95, 98, 8][gi], foreign: [50, 60, 99, 10][gi], fx: [20, 30, 60, 2][gi],
          liquid: 80, inception: "2010-01-01", series,
        });
      }
    }),
  );
  return { period: "202610", months, funds: funds.sort((a, b) => b.assets - a.assets), leading: LEADING, ok: true, checkedAt: new Date().toISOString() };
}
