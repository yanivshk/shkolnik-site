/**
 * בדיקות לאימות נתוני הקרנות (דף "קרנות ותשואות").
 * הרצה: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chain, cleanFund, MIN_FUNDS, validateFunds, ytdConsistent } from "../lib/funds-validate.ts";
import type { Fund } from "../lib/funds.ts";

// נתונים אמיתיים מגמל-נט: מיטב השתלמות כללי (880), נובמבר 2025–אוקטובר 2026
const MONTHS = ["202511", "202512", "202601", "202602", "202603", "202604", "202605", "202606", "202607", "202608", "202609", "202610"];
const MEITAV = [1.09, 1.2, 2.05, 0.73, -2.44, 3.92, 1.81, -0.47, -0.46, 1.69, 0.04, -0.19];

const fund = (o: Partial<Fund> = {}): Fund => ({
  id: 880, name: "מיטב השתלמות כללי", track: "כללי", company: "מיטב", group: "כללי", open: true, population: "כלל האוכלוסיה",
  assets: 36628, fee: 0.6, depositFee: null, m1: -0.19, ytd: 6.74, y1: 9.19, y3: 47.71, y5: 44.23, avg3: 13.89, avg5: 7.6,
  sd: 5.76, sharpe: 1.02, alpha: 0.5, stocks: 48.5, foreign: 50.8, fx: 20.1, liquid: 79.6, inception: "2003-01-01", series: [...MEITAV], ...o,
});

test("שרשור התשואות של מיטב כללי = הנתונים הרשמיים", () => {
  assert.equal(Math.round(chain(MEITAV) * 100) / 100, 9.19); // 12 חודשים
  assert.equal(Math.round(chain(MEITAV.slice(2)) * 100) / 100, 6.74); // ינואר–אוקטובר = מתחילת השנה הרשמית
});

test("הצלבת מתחילת השנה: תואם / לא תואם / אין מספיק נתונים", () => {
  assert.equal(ytdConsistent(fund(), MONTHS), true);
  assert.equal(ytdConsistent(fund({ ytd: 7.5 }), MONTHS), false);
  assert.equal(ytdConsistent(fund({ series: MEITAV.map((x, i) => (i === 5 ? null : x)) }), MONTHS), null);
  assert.equal(ytdConsistent(fund({ ytd: null }), MONTHS), null);
});

test("ינואר: מתחילת השנה = החודש האחרון בלבד", () => {
  const months = ["202502", "202503", "202504", "202505", "202506", "202507", "202508", "202509", "202510", "202511", "202512", "202601"];
  assert.equal(ytdConsistent(fund({ ytd: 2.05, series: [...MEITAV.slice(0, 11), 2.05] }), months), true);
});

test("מסלול שלא עבר הצלבה — בלי 12 חודשים וגרף, שאר הנתונים נשארים", () => {
  const f = cleanFund(fund({ ytd: 9.9 }), MONTHS);
  assert.equal(f.checked, false);
  assert.equal(f.y1, null);
  assert.ok(f.series.every((x) => x === null));
  assert.equal(f.y3, 47.71);
});

test("ערך מחוץ לטווח נמחק", () => {
  const f = cleanFund(fund({ fee: 7, liquid: 140, y3: 9999 }), MONTHS);
  assert.equal(f.fee, null);
  assert.equal(f.liquid, null);
  assert.equal(f.y3, null);
  assert.equal(f.ytd, 6.74);
});

const many = (n: number, o: Partial<Fund> = {}) => Array.from({ length: n }, (_, i) => fund({ id: i + 1, ...o }));

test("נתונים מלאים ותקינים — עוברים", () => {
  const v = validateFunds({ period: "202610", months: MONTHS, funds: many(MIN_FUNDS + 10), ok: true });
  assert.equal(v.ok, true);
  assert.equal(v.data?.funds.length, MIN_FUNDS + 10);
});

test("מעט מדי מסלולים / חודש חסר / מבנה שבור — נדחה", () => {
  assert.equal(validateFunds({ period: "202610", months: MONTHS, funds: many(50), ok: true }).ok, false);
  const gap = many(MIN_FUNDS + 10, { series: MEITAV.map((x, i) => (i === 3 ? null : x)) });
  const v = validateFunds({ period: "202610", months: MONTHS, funds: gap, ok: true });
  assert.equal(v.ok, false);
  assert.match(v.issues.join(), /202602/);
  assert.equal(validateFunds({ funds: "x" }).ok, false);
  assert.equal(validateFunds({ period: "202609", months: MONTHS, funds: many(MIN_FUNDS + 10), ok: true }).ok, false);
});

test("יותר מ-10% מהמסלולים לא עוברים הצלבה — כל הנתונים נדחים", () => {
  const funds = [...many(180), ...many(30, { ytd: 20 })];
  assert.equal(validateFunds({ period: "202610", months: MONTHS, funds, ok: true }).ok, false);
});

test("מעט מסלולים לא עוברים הצלבה — הנתונים עוברים, רק הם בלי 12 חודשים", () => {
  const funds = [...many(205), fund({ id: 9999, ytd: 20 })];
  const v = validateFunds({ period: "202610", months: MONTHS, funds, ok: true });
  assert.equal(v.ok, true);
  assert.equal(v.data!.funds.find((f) => f.id === 9999)!.y1, null);
  assert.equal(v.data!.funds.find((f) => f.id === 1)!.y1, 9.19);
});
