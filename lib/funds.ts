import "server-only";

import { MIN_FUNDS } from "./funds-validate";

/**
 * קרנות השתלמות — נתוני "גמל-נט" של משרד האוצר (data.gov.il, ללא מפתח, מתעדכן מדי חודש).
 * לכל מסלול: תשואות (חודש, מתחילת השנה, 12 חודשים, 3 ו-5 שנים), דמי ניהול, היקף נכסים, סיכון וחשיפות.
 * 12 חודשים מחושבת משרשור 12 התשואות החודשיות האחרונות (רק כשכולן קיימות).
 * הנתונים עוברים אימות (lib/funds-validate.ts) לפני שהדף נשמר, ושוב בדפדפן לפני ההצגה.
 */

const API = "https://data.gov.il/api/3/action/datastore_search";
const RESOURCE = "a30dcbea-a1d2-482c-ae29-8f781f5025fb"; // גמל-נט 2024–היום
const KIND = "קרנות השתלמות";
const REVALIDATE = 6 * 3600;

export type Fund = {
  id: number;
  name: string; // השם הרשמי
  track: string; // שם המסלול בקיצור ("כללי", "מניות")
  company: string; // שם החברה בקיצור
  group: string; // קבוצת ההשוואה (מסלולים דומים)
  open: boolean; // פתוחה לכלל הציבור
  population: string;
  assets: number; // מיליוני ₪
  fee: number | null; // דמי ניהול מצבירה (ממוצע שנתי, %)
  depositFee: number | null;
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
  period: string;
  months: string[];
  funds: Fund[];
  ok: boolean;
  /** מתי הנתונים נמשכו ונבדקו (ISO) */
  checkedAt?: string;
};

type Rec = Record<string, string | number | null>;

async function search(params: Record<string, string>): Promise<Rec[] | null> {
  try {
    const r = await fetch(`${API}?${new URLSearchParams({ resource_id: RESOURCE, ...params })}`, { next: { revalidate: REVALIDATE }, signal: AbortSignal.timeout(15000) });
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

/** שמות קצרים לחברות המנהלות המובילות */
const COMPANIES: [RegExp, string][] = [
  [/^מיטב/, "מיטב"], [/^מור /, "מור"], [/^הפניקס/, "הפניקס"], [/^אנליסט/, "אנליסט"], [/^כלל /, "כלל"],
  [/^ילין לפידות/, "ילין לפידות"], [/^אלטשולר שחם/, "אלטשולר שחם"], [/^הראל/, "הראל"], [/^מגדל/, "מגדל"],
  [/^מנורה מבטחים פנסיה/, "מנורה מבטחים"], [/^איילון/, "איילון"], [/^אינפיניטי/, "אינפיניטי"],
];
export const LEADING = COMPANIES.map(([, n]) => n);

const shortCompany = (corp: string) =>
  COMPANIES.find(([re]) => re.test(corp))?.[1] ??
  corp.replace(/\s*-?\s*חברה מנהלת\s*/g, " ").replace(/\s*בע["״]?מ\s*$/, "").replace(/^החברה (המנהלת של |לניהול )/, "").replace(/\s+/g, " ").trim();

/** שם המסלול בלי שם החברה ו"קרן השתלמות" */
function trackName(name: string, company: string) {
  const t = name
    .replace(new RegExp(`^${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`), "")
    .replace(/קרן (ה)?השתלמות|השתלמות|לשכירים ולעצמאים|מסלול/g, " ")
    .replace(/^\s*[-–]\s*/, "").replace(/\s+[-–]\s*$/, "").replace(/\s+/g, " ").trim();
  return t || name;
}

/** קבוצת השוואה — מסלולים דומים לפי הסיווג הרשמי */
function groupOf(spec: string, sub: string): string {
  const s = `${spec}|${sub}`;
  if (sub === "כללי") return "כללי";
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

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const pct = (part: unknown, total: number) => { const p = num(part); return p != null && total > 0 ? Math.round((p / total) * 1000) / 10 : null; };

export async function getFunds(): Promise<FundsData> {
  if (process.env.MOCK_DATA === "1") return mockFunds();
  const head = await search({ sort: "REPORT_PERIOD desc", limit: "1", fields: "REPORT_PERIOD" });
  const latest = num(head?.[0]?.REPORT_PERIOD);
  if (!latest) return { period: "", months: [], funds: [], ok: false };

  const full = (p: number) => search({ filters: JSON.stringify({ REPORT_PERIOD: p, FUND_CLASSIFICATION: KIND }), limit: "1000" });
  // חודש שעוד לא דווח במלואו (הגופים מדווחים בהדרגה) — מציגים את החודש הקודם, השלם
  let period = latest;
  let cur = await full(period);
  if ((cur?.length ?? 0) < MIN_FUNDS) {
    period = last12(latest)[10];
    cur = await full(period);
  }
  const months = last12(period);
  const past = await Promise.all(
    months.slice(0, -1).map((p) => search({ filters: JSON.stringify({ REPORT_PERIOD: p, FUND_CLASSIFICATION: KIND }), fields: "FUND_ID,MONTHLY_YIELD", limit: "1000" })),
  );
  if (!cur?.length) return { period: String(period), months: months.map(String), funds: [], ok: false };

  const monthly = past.map((rows) => new Map((rows ?? []).map((r) => [Number(r.FUND_ID), num(r.MONTHLY_YIELD)])));
  const funds: Fund[] = cur.map((r) => {
    const id = Number(r.FUND_ID);
    const assets = num(r.TOTAL_ASSETS) ?? 0;
    const company = shortCompany(String(r.MANAGING_CORPORATION ?? ""));
    const series = [...monthly.map((m) => m.get(id) ?? null), num(r.MONTHLY_YIELD)];
    const y1 = series.every((x) => x != null) ? Math.round((series.reduce((a, x) => a * (1 + x! / 100), 1) - 1) * 10000) / 100 : null;
    return {
      id,
      name: String(r.FUND_NAME).replace(/\s+/g, " ").trim(),
      track: trackName(String(r.FUND_NAME).replace(/\s+/g, " ").trim(), company),
      company,
      group: groupOf(String(r.SPECIALIZATION ?? ""), String(r.SUB_SPECIALIZATION ?? "")),
      open: r.TARGET_POPULATION === "כלל האוכלוסיה",
      population: String(r.TARGET_POPULATION ?? ""),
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
  return { period: String(period), months: months.map(String), funds: funds.sort((a, b) => b.assets - a.assets), ok: true, checkedAt: new Date().toISOString() };
}

/** נתוני דמה לבדיקות (MOCK_DATA=1) — 12 חברות × 4 קבוצות × 5 מסלולים, עקביים (מתחילת השנה = שרשור החודשים) */
function mockFunds(): FundsData {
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
          id: 1000 + ci * 100 + gi * 10 + v, name: `${company} השתלמות ${track}`, track, company, group, open: true, population: "כלל האוכלוסיה",
          assets: 30000 / (ci + 1) / (gi + 1) / (v + 1), fee: 0.5 + (ci % 4) / 20, depositFee: null, m1: series[11], ytd, y1,
          y3: Math.round(y1 * 3.4 * 100) / 100, y5: Math.round(y1 * 5 * 100) / 100, avg3: Math.round(y1 * 1.05 * 100) / 100, avg5: Math.round(y1 * 0.95 * 100) / 100,
          sd: 4 + gi * 2, sharpe: Math.round((0.6 + (ci % 5) / 10) * 100) / 100, alpha: (ci % 3) - 1, stocks: [45, 95, 98, 8][gi], foreign: [50, 60, 99, 10][gi], fx: [20, 30, 60, 2][gi],
          liquid: 80, inception: "2010-01-01", series,
        });
      }
    }),
  );
  return { period: "202610", months, funds: funds.sort((a, b) => b.assets - a.assets), ok: true, checkedAt: new Date().toISOString() };
}
