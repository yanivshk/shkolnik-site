/**
 * מחשבונים פיננסיים — לוגיקה טהורה (נבדקת ב-tests/calculators.test.mts).
 *
 * נתוני 2026 (חודשיים), לפי פרסומי רשות המסים והמוסד לביטוח לאומי:
 * - מדרגות מס הכנסה אחרי ריווח מדרגות 20% ו-31% בחוק ההסדרים (רטרואקטיבית מ-1.1.2026):
 *   10% עד 7,010 · 14% עד 10,060 · 20% עד 19,000 · 31% עד 25,100 · 35% עד 46,690 · 47% מעליו,
 *   ומס יסף 3% על הכנסה מעל 60,130 (721,560 בשנה).
 * - נקודת זיכוי: 242 ₪ לחודש (מוקפאת 2025–2027).
 * - ביטוח לאומי ובריאות לעובד שכיר: עד 7,703 ₪ — 1.04% + 3.23%; מ-7,703 עד התקרה 51,910 ₪ — 7% + 5.17%.
 * - זיכוי 35% על הפקדת העובד לפנסיה, עד 7% משכר של עד 9,700 ₪ בחודש.
 * - ביטוח לאומי מעסיק: 4.51% עד 7,703 ₪ ו-7.6% עד התקרה.
 * - הפרשות מעסיק: פנסיה (תגמולים) 6.5%, פיצויים 6% או 8.33%, קרן השתלמות 7.5%.
 *   קרן השתלמות: הפקדת מעסיק על שכר מעל 15,712 ₪ נזקפת כהכנסה (מס הכנסה וביטוח לאומי).
 *   פנסיה: תגמולי מעסיק פטורים עד 7.5% משכר של עד 34,423 ₪; פיצויים פטורים עד 3,798 ₪ לחודש — העודף נזקף להכנסת עבודה
 *   (סעיף 3(ה3) לפקודה) וחייב במס הכנסה ובביטוח לאומי ובריאות.
 */

export const TAX_2026 = {
  brackets: [
    { upTo: 7010, rate: 0.1 },
    { upTo: 10060, rate: 0.14 },
    { upTo: 19000, rate: 0.2 },
    { upTo: 25100, rate: 0.31 },
    { upTo: 46690, rate: 0.35 },
    { upTo: Infinity, rate: 0.47 },
  ],
  surtaxFrom: 60130,
  surtaxRate: 0.03,
  creditPoint: 242,
  niReducedUpTo: 7703,
  niMax: 51910,
  niReduced: 0.0104,
  healthReduced: 0.0323,
  niFull: 0.07,
  healthFull: 0.0517,
  pensionCreditRate: 0.35,
  pensionCreditPct: 0.07,
  pensionCreditSalaryCap: 9700,
  employerNiReduced: 0.0451,
  employerNiFull: 0.076,
  employerPension: 0.065,
  employerStudy: 0.075,
  studyCap: 15712,
  pensionExemptPct: 0.075,
  pensionExemptSalaryCap: 34423,
  severanceExemptMonthly: 3798,
} as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** מס לפי מדרגות (לפני זיכויים), כולל מס יסף */
export function bracketTax(gross: number) {
  let tax = 0, prev = 0;
  for (const b of TAX_2026.brackets) {
    if (gross <= prev) break;
    tax += (Math.min(gross, b.upTo) - prev) * b.rate;
    prev = b.upTo;
  }
  if (gross > TAX_2026.surtaxFrom) tax += (gross - TAX_2026.surtaxFrom) * TAX_2026.surtaxRate;
  return tax;
}

export function marginalRate(gross: number) {
  const b = TAX_2026.brackets.find((x) => gross <= x.upTo)!;
  return b.rate + (gross > TAX_2026.surtaxFrom ? TAX_2026.surtaxRate : 0);
}

/* ---------------- הטבות מס לחיילים ---------------- */

/**
 * נקודות זיכוי לחייל/ת משוחרר/ת ולמסיימי שירות לאומי-אזרחי (סעיף 39א לפקודה) — ל-36 החודשים שאחרי חודש השחרור.
 * גבר מ-23 חודשי שירות ואישה מ-22: 2 נקודות. שירות קצר יותר (12 חודשים לפחות, או שחרור מטעמי בריאות): נקודה אחת.
 * אין תוספת ללוחמים בסעיף הזה. מקור: מדריך רשות המסים לחיילים משוחררים.
 */
export const DISCHARGED_FULL_MONTHS = { m: 23, f: 22 } as const;
export const DISCHARGED_POINTS = { full: 2, partial: 1 } as const;

/**
 * נקודות זיכוי ללוחם/ת במילואים (סעיף 39ב, הוראת שעה לשנות המס 2026–2027), לפי ימי מילואים כלוחם בשנה הקודמת:
 * 30–39 ימים: 0.5 · 40–49: 0.75 · 50 ומעלה: 1, ועוד 0.25 לכל 5 ימים מלאים נוספים, עד 4 נקודות (110 ימים).
 */
export function combatReservePoints(days: number) {
  if (!(days >= 30)) return 0;
  if (days < 40) return 0.5;
  if (days < 50) return 0.75;
  return Math.min(4, 1 + Math.floor((days - 50) / 5) * 0.25);
}

export type SalaryInput = {
  gross: number;
  creditPoints: number; // 2.25 גבר, 2.75 אישה, ועוד נקודות (ילדים, תואר...)
  pensionPct: number; // הפרשת עובד לפנסיה (בדרך כלל 6%), 0 = בלי
  studyFundPct: number; // הפרשת עובד לקרן השתלמות (בדרך כלל 2.5%), 0 = בלי
  severancePct?: number; // הפרשת מעסיק לפיצויים: 0.06 או 0.0833 (רק כשיש פנסיה)
};

export type SalaryResult = {
  gross: number;
  incomeTax: number;
  nationalInsurance: number;
  health: number;
  pension: number;
  studyFund: number;
  net: number;
  taxBeforeCredits: number;
  pointsCredit: number;
  pensionCredit: number;
  marginal: number; // מס שולי על השקל הבא: מס הכנסה + ביטוח לאומי ובריאות
  effectiveTax: number; // כל הניכויים החובה (מס + ב"ל + בריאות) מתוך הברוטו
  // הפרשות המעסיק ועלות מעסיק
  employerPension: number;
  employerSeverance: number;
  employerStudy: number;
  employerNi: number;
  employerCost: number;
  studyBenefit: number; // שווי קרן השתלמות (הפקדת מעסיק מעל התקרה) — נזקף להכנסה
  pensionBenefit: number; // שווי הפרשות מעסיק לפנסיה/פיצויים מעל הפטור — נזקף להכנסה (מס וביטוח לאומי)
  totalSavings: number; // כל מה שנחסך לטובת העובד בחודש: פנסיה + פיצויים + השתלמות (עובד ומעסיק)
};

export function grossToNet(i: SalaryInput): SalaryResult {
  const T = TAX_2026;
  const gross = Math.max(0, i.gross);
  const pension = gross * i.pensionPct;
  const studyFund = gross * i.studyFundPct;
  const hasPension = i.pensionPct > 0, hasStudy = i.studyFundPct > 0;
  const employerPension = hasPension ? gross * T.employerPension : 0;
  const employerSeverance = hasPension ? gross * (i.severancePct ?? 0.06) : 0;
  const employerStudy = hasStudy ? gross * T.employerStudy : 0;
  // שווי: הפקדות מעסיק מעל הפטור נזקפות להכנסת העובד
  const studyBenefit = hasStudy ? T.employerStudy * Math.max(0, gross - T.studyCap) : 0;
  const pensionBenefit = Math.max(0, employerPension - T.pensionExemptPct * Math.min(gross, T.pensionExemptSalaryCap)) + Math.max(0, employerSeverance - T.severanceExemptMonthly);
  const taxable = gross + studyBenefit + pensionBenefit;
  const niBase = taxable; // השווי הזקוף הוא הכנסת עבודה — חייב גם בביטוח לאומי ובריאות
  const taxBeforeCredits = bracketTax(taxable);
  const pointsCredit = Math.max(0, i.creditPoints) * T.creditPoint;
  const pensionCredit = T.pensionCreditRate * Math.min(pension, T.pensionCreditPct * Math.min(gross, T.pensionCreditSalaryCap));
  const incomeTax = Math.max(0, taxBeforeCredits - pointsCredit - pensionCredit);
  const insured = Math.min(niBase, T.niMax), reduced = Math.min(insured, T.niReducedUpTo), full = Math.max(0, insured - T.niReducedUpTo);
  const nationalInsurance = reduced * T.niReduced + full * T.niFull;
  const health = reduced * T.healthReduced + full * T.healthFull;
  const net = gross - incomeTax - nationalInsurance - health - pension - studyFund;
  const niMarginal = niBase < T.niReducedUpTo ? T.niReduced + T.healthReduced : niBase < T.niMax ? T.niFull + T.healthFull : 0;
  const taxMarginal = taxBeforeCredits - pointsCredit - pensionCredit > 0 ? marginalRate(taxable) : 0;
  const employerNi = reduced * T.employerNiReduced + full * T.employerNiFull;
  return {
    gross,
    incomeTax: round2(incomeTax),
    nationalInsurance: round2(nationalInsurance),
    health: round2(health),
    pension: round2(pension),
    studyFund: round2(studyFund),
    net: round2(net),
    taxBeforeCredits: round2(taxBeforeCredits),
    pointsCredit: round2(pointsCredit),
    pensionCredit: round2(pensionCredit),
    marginal: taxMarginal + niMarginal,
    effectiveTax: gross > 0 ? (incomeTax + nationalInsurance + health) / gross : 0,
    employerPension: round2(employerPension),
    employerSeverance: round2(employerSeverance),
    employerStudy: round2(employerStudy),
    employerNi: round2(employerNi),
    employerCost: round2(gross + employerPension + employerSeverance + employerStudy + employerNi),
    studyBenefit: round2(studyBenefit),
    pensionBenefit: round2(pensionBenefit),
    totalSavings: round2(pension + studyFund + employerPension + employerSeverance + employerStudy),
  };
}

/* ---------------- חיסכון ---------------- */

export type SavingsInput = {
  initial: number;
  monthly: number;
  years: number;
  annualReturn: number; // 0.05 = 5% בשנה
  annualFee: number; // דמי ניהול מהצבירה בשנה, 0.005 = 0.5%
  yearlyIncrease: number; // הגדלת ההפקדה החודשית בכל שנה, 0.02 = 2%
};

export type SavingsYear = { year: number; deposits: number; balance: number; profit: number };

/**
 * חיסכון עם ריבית דריבית חודשית: ההפקדה בתחילת כל חודש, התשואה נטו מדמי ניהול
 * (1+תשואה)·(1−דמי ניהול)−1, מחושבת חודשית כשורש ה-12.
 */
export function savings(i: SavingsInput): { final: number; deposits: number; profit: number; rows: SavingsYear[]; netAnnual: number } {
  const netAnnual = (1 + i.annualReturn) * (1 - i.annualFee) - 1;
  const m = Math.pow(1 + netAnnual, 1 / 12) - 1;
  let balance = Math.max(0, i.initial), deposits = balance, monthly = Math.max(0, i.monthly);
  const rows: SavingsYear[] = [];
  const years = Math.max(0, Math.round(i.years));
  for (let y = 1; y <= years; y++) {
    for (let k = 0; k < 12; k++) { balance += monthly; deposits += monthly; balance *= 1 + m; }
    rows.push({ year: y, deposits: round2(deposits), balance: round2(balance), profit: round2(balance - deposits) });
    monthly *= 1 + i.yearlyIncrease;
  }
  return { final: round2(balance), deposits: round2(deposits), profit: round2(balance - deposits), rows, netAnnual };
}

/* ---------------- הלוואה ---------------- */

export type LoanInput = { amount: number; months: number; annualRate: number; method: "spitzer" | "equal" };
export type LoanYear = { year: number; principal: number; interest: number; balance: number };

/**
 * שפיצר — החזר חודשי קבוע; קרן שווה — הקרן מתחלקת שווה וההחזר יורד עם הזמן.
 * ריבית חודשית = ריבית שנתית / 12 (כמקובל בבנקים בישראל).
 */
export function loan(i: LoanInput): { firstPayment: number; lastPayment: number; totalInterest: number; totalPaid: number; rows: LoanYear[] } {
  const n = Math.max(1, Math.round(i.months)), r = i.annualRate / 12, P = Math.max(0, i.amount);
  let balance = P, totalInterest = 0, first = 0, last = 0;
  const rows: LoanYear[] = [];
  let yp = 0, yi = 0;
  const spitzer = r > 0 ? (P * r) / (1 - Math.pow(1 + r, -n)) : P / n;
  for (let k = 1; k <= n; k++) {
    const interest = balance * r;
    const principal = i.method === "spitzer" ? spitzer - interest : P / n;
    const pay = principal + interest;
    if (k === 1) first = pay;
    last = pay;
    balance = Math.max(0, balance - principal);
    totalInterest += interest; yp += principal; yi += interest;
    if (k % 12 === 0 || k === n) { rows.push({ year: Math.ceil(k / 12), principal: round2(yp), interest: round2(yi), balance: round2(balance) }); yp = 0; yi = 0; }
  }
  return { firstPayment: round2(first), lastPayment: round2(last), totalInterest: round2(totalInterest), totalPaid: round2(P + totalInterest), rows };
}
