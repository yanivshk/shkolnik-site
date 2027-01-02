import { test } from "node:test";
import assert from "node:assert/strict";
import { daysIn, formatDate, isDate, rangeOf, step, todayInIsrael, weekdayName } from "../lib/dates.ts";
import { cleanName, isSlot } from "../lib/shifts.ts";
import { createToken, readToken } from "../lib/token.ts";

test("שבוע ראשון–שבת, גם במעבר שנה", () => {
  assert.deepEqual(rangeOf("week", "2027-01-02"), { from: "2026-12-27", to: "2027-01-02" });
  assert.deepEqual(rangeOf("week", "2027-01-03"), { from: "2027-01-03", to: "2027-01-09" });
  assert.equal(weekdayName("2027-01-03"), "ראשון");
  assert.equal(formatDate("2027-01-03"), "03/01/2027");
});

test("חודש: אורך, שנה מעוברת ומעבר מיום 31", () => {
  assert.equal(rangeOf("month", "2028-02-10").to, "2028-02-29");
  assert.equal(step("month", "2027-01-31", 1), "2027-02-28");
  assert.equal(step("month", "2027-01-15", -1), "2026-12-15");
  assert.equal(step("month", "2026-12-15", 1), "2027-01-15");
});

test("מעבר לשעון קיץ לא מדלג על ימים ולא מכפיל", () => {
  const d = daysIn("2027-03-20", "2027-04-05");
  assert.equal(d.length, 17);
  assert.equal(new Set(d).size, 17);
});

test("היום נקבע לפי שעון ישראל", () => {
  assert.equal(todayInIsrael(new Date("2027-01-02T22:30:00Z")), "2027-01-03");
  assert.equal(todayInIsrael(new Date("2027-07-01T21:30:00Z")), "2027-07-02");
});

test("קלט לא תקין נדחה", () => {
  for (const bad of ["2027-02-30", "2027-1-1", "", null, 5, "2027-01-01'"]) assert.equal(isDate(bad), false);
  assert.ok(isSlot("morning", 0) && !isSlot("morning", 1) && isSlot("night", 1) && !isSlot("night", 2));
  assert.equal(cleanName("  דנה   כהן "), "דנה כהן");
  assert.equal(cleanName("  "), null);
  assert.equal(cleanName("א".repeat(41)), null);
});

test("עוגייה: זיוף תפקיד, פקיעה והחלפת סיסמה", () => {
  const pass = { admin: "a", viewer: "v" };
  const t = createToken("viewer", 2000, "s", "v");
  assert.equal(readToken(t, "s", pass, 1000), "viewer");
  assert.equal(readToken(t.replace("viewer", "admin"), "s", pass, 1000), null);
  assert.equal(readToken(t.replace("2000", "9000"), "s", pass, 1000), null);
  assert.equal(readToken(t, "s", pass, 3000), null);
  assert.equal(readToken(t, "s", { ...pass, viewer: "new" }, 1000), null);
  assert.equal(readToken(t, "s", { ...pass, viewer: null }, 1000), null);
  assert.equal(readToken("garbage", "s", pass), null);
});
