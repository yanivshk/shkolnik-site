/** בדיקות למחשבונים: ברוטו-נטו 2026, חיסכון והלוואה */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DISCHARGED_FULL_MONTHS, DISCHARGED_POINTS, bracketTax, combatReservePoints, grossToNet, loan, marginalRate, savings } from "../lib/calculators.ts";

const near = (a: number, b: number, eps = 0.02) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

test("מס לפי מדרגות 2026", () => {
  near(bracketTax(7010), 701);
  near(bracketTax(10060), 701 + 3050 * 0.14);
  near(bracketTax(19000), 701 + 427 + 8940 * 0.2);
  near(bracketTax(25100), 701 + 427 + 1788 + 6100 * 0.31);
  near(bracketTax(70000), 701 + 427 + 1788 + 1891 + 21590 * 0.35 + 23310 * 0.47 + 9870 * 0.03);
  assert.equal(marginalRate(18000), 0.2);
  assert.equal(marginalRate(22000), 0.31);
  assert.equal(marginalRate(70000), 0.5);
});

test("ברוטו 10,000, גבר (2.25 נקודות), פנסיה 6%", () => {
  const r = grossToNet({ gross: 10000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0 });
  // מס: 701 + 2990×14% = 1,119.60 − 544.50 נקודות − 210 זיכוי פנסיה = 365.10
  near(r.incomeTax, 365.1);
  near(r.nationalInsurance, 7703 * 0.0104 + 2297 * 0.07);
  near(r.health, 7703 * 0.0323 + 2297 * 0.0517);
  near(r.pension, 600);
  near(r.net, 10000 - 365.1 - 608.46 - 600, 0.05);
});

test("שכר נמוך: אין מס שלילי; תקרת ביטוח לאומי", () => {
  const low = grossToNet({ gross: 5000, creditPoints: 2.75, pensionPct: 0.06, studyFundPct: 0 });
  assert.equal(low.incomeTax, 0);
  const high = grossToNet({ gross: 80000, creditPoints: 2.25, pensionPct: 0, studyFundPct: 0 });
  near(high.nationalInsurance, 7703 * 0.0104 + (51910 - 7703) * 0.07);
  // זיכוי פנסיה מוגבל ל-35% × 7% × 9,700
  const p = grossToNet({ gross: 30000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0.025 });
  near(p.pensionCredit, 0.35 * 0.07 * 9700);
  near(p.studyFund, 750);
});

test("חיסכון: בלי תשואה = סכום ההפקדות; עם תשואה גדל", () => {
  const flat = savings({ initial: 1000, monthly: 500, years: 10, annualReturn: 0, annualFee: 0, yearlyIncrease: 0 });
  near(flat.final, 1000 + 500 * 120);
  assert.equal(flat.rows.length, 10);
  const grow = savings({ initial: 10000, monthly: 0, years: 10, annualReturn: 0.05, annualFee: 0, yearlyIncrease: 0 });
  near(grow.final, 10000 * 1.05 ** 10, 0.5);
  const fee = savings({ initial: 10000, monthly: 0, years: 10, annualReturn: 0.05, annualFee: 0.01, yearlyIncrease: 0 });
  assert.ok(fee.final < grow.final);
});

test("הלוואה: שפיצר וקרן שווה", () => {
  const s = loan({ amount: 100000, months: 60, annualRate: 0.06, method: "spitzer" });
  near(s.firstPayment, 1933.28, 0.05); // נוסחת שפיצר הסטנדרטית
  near(s.firstPayment, s.lastPayment, 0.05);
  near(s.totalPaid, s.firstPayment * 60, 1);
  assert.equal(s.rows.length, 5);
  near(s.rows[4].balance, 0, 0.5);
  const e = loan({ amount: 120000, months: 120, annualRate: 0.06, method: "equal" });
  near(e.firstPayment, 1000 + 600);
  assert.ok(e.lastPayment < e.firstPayment);
  assert.ok(e.totalInterest < loan({ amount: 120000, months: 120, annualRate: 0.06, method: "spitzer" }).totalInterest);
  const zero = loan({ amount: 12000, months: 12, annualRate: 0, method: "spitzer" });
  near(zero.firstPayment, 1000);
});

test("אימות עצמאי: חישוב לפי הספים השנתיים (÷12) זהה למנוע בכל טווח השכר", () => {
  const annual: [number, number][] = [[84120, 0.1], [120720, 0.14], [228000, 0.2], [301200, 0.31], [560280, 0.35], [Infinity, 0.47]];
  const taxM = (g: number) => {
    const y = g * 12; let t = 0, lo = 0;
    for (const [hi, r] of annual) { if (y > lo) t += (Math.min(y, hi) - lo) * r; lo = hi; }
    if (y > 721560) t += (y - 721560) * 0.03;
    return t / 12;
  };
  for (let g = 0; g <= 200000; g += 97) {
    const r = grossToNet({ gross: g, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0 });
    near(r.taxBeforeCredits, taxM(g + r.pensionBenefit), 0.011);
  }
});

test("השוואה לפרסום חיצוני: ברוטו 15,000 עם פנסיה — נטו 11,549, ב״ל ובריאות 1,217, מס לפני זיכויים 2,116", () => {
  const r = grossToNet({ gross: 15000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0 });
  near(Math.round(r.net), 11549, 0.5);
  near(Math.round(r.nationalInsurance + r.health), 1217, 0.5);
  near(Math.round(r.taxBeforeCredits), 2116, 0.5);
  // ריווח המדרגות 2026 חוסך עד כ-420 ₪ בחודש (מעל 25,100) לעומת המדרגות הקודמות 16,150/22,440
  const old = (g: number) => { const b: [number, number][] = [[7010, .1], [10060, .14], [16150, .2], [22440, .31], [46690, .35], [Infinity, .47]]; let t = 0, lo = 0; for (const [hi, rr] of b) { if (g > lo) t += (Math.min(g, hi) - lo) * rr; lo = hi; } return t; };
  near(old(30000) - bracketTax(30000), 2850 * 0.11 + 2660 * 0.04, 0.01);
});

test("הפרשות מעסיק, שווי ועלות מעסיק", () => {
  // 15,000 עם פנסיה (פיצויים 6%) וקרן השתלמות — מתחת לתקרת ההשתלמות, אין שווי
  const a = grossToNet({ gross: 15000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0.025, severancePct: 0.06 });
  near(a.employerPension, 975); near(a.employerSeverance, 900); near(a.employerStudy, 1125);
  near(a.employerNi, 7703 * 0.0451 + 7297 * 0.076);
  assert.equal(a.studyBenefit, 0); assert.equal(a.pensionBenefit, 0);
  near(a.employerCost, 15000 + 975 + 900 + 1125 + a.employerNi);
  near(a.totalSavings, 900 + 375 + 975 + 900 + 1125);
  // 20,000 עם השתלמות: שווי = 7.5% × (20,000 − 15,712) = 321.60, ממוסה וחייב בביטוח לאומי
  const b = grossToNet({ gross: 20000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0.025 });
  const bNo = grossToNet({ gross: 20000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0 });
  near(b.studyBenefit, 321.6);
  near(b.taxBeforeCredits, bracketTax(20321.6));
  near(b.nationalInsurance, 7703 * 0.0104 + (20321.6 - 7703) * 0.07);
  near(bNo.net - b.net, 500 + (b.incomeTax - bNo.incomeTax) + (b.nationalInsurance - bNo.nationalInsurance) + (b.health - bNo.health), 0.02);
  // פנסיה: שווי רק מעל הפטור — תגמולים 6.5% מעל 7.5%×34,423, פיצויים 8.33% מעל 3,798
  const c = grossToNet({ gross: 50000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0, severancePct: 0.0833 });
  near(c.pensionBenefit, (3250 - 0.075 * 34423) + (4165 - 3798));
  const d = grossToNet({ gross: 30000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0, severancePct: 0.0833 });
  assert.equal(d.pensionBenefit, 0);
  // בלי פנסיה ובלי השתלמות — אין הפרשות מעסיק
  const e = grossToNet({ gross: 10000, creditPoints: 2.25, pensionPct: 0, studyFundPct: 0 });
  assert.equal(e.employerPension + e.employerSeverance + e.employerStudy, 0);
});

test("קצה הסליידר: ברוטו 200,000 עם פנסיה והשתלמות — מס יסף, תקרת ביטוח לאומי ושווי", () => {
  const r = grossToNet({ gross: 200000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0.025, severancePct: 0.06 });
  near(r.studyBenefit, 13821.6); // 7.5% × (200,000 − 15,712)
  near(r.pensionBenefit, 18620.28); // (13,000 − 2,581.73) + (12,000 − 3,798)
  const taxable = 200000 + 13821.6 + 18620.275;
  const tax = 701 + 427 + 1788 + 1891 + 7556.5 + (taxable - 46690) * 0.47 + (taxable - 60130) * 0.03 - 544.5 - 237.65;
  near(r.incomeTax, tax);
  near(r.nationalInsurance + r.health, 7703 * 0.0427 + 44207 * 0.1217);
  near(r.net, 200000 - tax - (7703 * 0.0427 + 44207 * 0.1217) - 12000 - 5000, 0.05);
  near(r.marginal, 0.5);
  near(r.employerNi, 7703 * 0.0451 + 44207 * 0.076);
});

test("חיילים משוחררים: ספי השכר ללא מס זהים לטבלה במדריך רשות המסים", () => {
  assert.deepEqual(DISCHARGED_FULL_MONTHS, { m: 23, f: 22 });
  // gov.il/he/pages/guide-to-discharged-soldier — "גובה הכנסה ברוטו ללא תשלום מס" (מעוגל שם לשקלים, לעיתים לעשרות)
  const official: [number, keyof typeof DISCHARGED_POINTS, number][] = [[2.25, "full", 9350], [2.25, "partial", 7620], [2.75, "full", 10168], [2.75, "partial", 8485]];
  for (const [base, service, limit] of official) {
    const tax = (gross: number) => grossToNet({ gross, creditPoints: base + DISCHARGED_POINTS[service], pensionPct: 0, studyFundPct: 0 }).incomeTax;
    near(tax(limit), 0, 0.15);
    assert.ok(tax(limit + 10) > 1);
  }
  // 15,000 עם פנסיה: 2 נקודות = 484 ₪ נטו נוספים בחודש
  const net = (creditPoints: number, gross: number) => grossToNet({ gross, creditPoints, pensionPct: 0.06, studyFundPct: 0 }).net;
  near(net(4.25, 15000) - net(2.25, 15000), 484);
  // שכר נמוך: הזיכוי מוגבל לגובה המס — אין מס שלילי
  assert.equal(net(4.25, 5000), net(2.25, 5000));
});

test("לוחמי מילואים: הטבלה המלאה של רשות המסים לשנות המס 2026–2027", () => {
  // gov.il/he/pages/pa181225-1
  const table: [number, number, number][] = [[30, 39, 0.5], [40, 49, 0.75], [50, 54, 1], [55, 59, 1.25], [60, 64, 1.5], [65, 69, 1.75], [70, 74, 2], [75, 79, 2.25], [80, 84, 2.5], [85, 89, 2.75], [90, 94, 3], [95, 99, 3.25], [100, 104, 3.5], [105, 109, 3.75], [110, 365, 4]];
  for (let d = 0; d < 30; d++) assert.equal(combatReservePoints(d), 0);
  for (const [from, to, points] of table) for (let d = from; d <= to; d++) assert.equal(combatReservePoints(d), points, `${d} ימים`);
  assert.equal(combatReservePoints(NaN), 0);
});

test("השוואה למחשבונים חיצוניים בשכר 25,000–45,000 (2.25 נקודות)", () => {
  const run = (gross: number, pensionPct: number) => Math.round(grossToNet({ gross, creditPoints: 2.25, pensionPct, studyFundPct: 0 }).net);
  // cheshbonai.co.il — ללא פנסיה
  near(run(25000, 0), 18335, 0.5); near(run(30000, 0), 20980, 0.5); near(run(35000, 0), 23622, 0.5); near(run(40000, 0), 26263, 0.5);
  // kamaneto.com — עם פנסיה 6% (מ-40,000 כולל ביטוח לאומי ובריאות על שווי הפנסיה שמעל התקרה)
  near(run(25000, 0.06), 17072, 0.5); near(run(30000, 0.06), 19418, 0.5); near(run(40000, 0.06), 24092, 0.5); near(run(45000, 0.06), 26280, 0.5);
});

test("שווי פנסיה מעל התקרה חייב גם בביטוח לאומי ובריאות", () => {
  // 45,000: תגמולי מעסיק 2,925 − 2,581.725 = 343.275 ₪ שווי
  const r = grossToNet({ gross: 45000, creditPoints: 2.25, pensionPct: 0.06, studyFundPct: 0 });
  near(r.pensionBenefit, 343.28);
  near(r.nationalInsurance, 7703 * 0.0104 + (45343.275 - 7703) * 0.07);
  near(r.health, 7703 * 0.0323 + (45343.275 - 7703) * 0.0517);
});
