/** בדיקות ללוגיקת התרעות פיקוד העורף: שטיחת היסטוריה, מצב, אירועים ומבזקים */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as A from "../lib/alerts.ts";

const NOW = 1_800_000_000;
const hist: A.RawGroup[] = [
  { id: 2, alerts: [{ time: NOW - 120, cities: ["תל אביב - מרכז העיר", "חולון"], threat: 0, isDrill: false }, { time: NOW - 100, cities: ["בת ים"], threat: 0 }] },
  { id: 1, alerts: [{ time: NOW - 5000, cities: ["קריית שמונה"], threat: 5, isDrill: false }, { time: NOW - 9 * 86400, cities: ["ישן"], threat: 0 }] },
];

test("היסטוריה: מהחדש לישן, בתוך חלון הזמן בלבד", () => {
  const a = A.flatten(hist, NOW, 7 * 86400);
  assert.deepEqual(a.map((x) => x.time), [NOW - 100, NOW - 120, NOW - 5000]);
  assert.equal(a[2].threat, 5); assert.ok(!a.some((x) => x.cities.includes("ישן")));
  assert.deepEqual(A.flatten(null as unknown as A.RawGroup[], NOW, 100), []);
});

test("מצב: פעילה / בדקות האחרונות / שקט", () => {
  const a = A.flatten(hist, NOW, 7 * 86400);
  assert.equal(A.statusOf(A.parseActive([{ time: NOW, threat: 0, cities: ["שדרות"] }], NOW), a, NOW).level, "active");
  assert.equal(A.statusOf([], a, NOW).level, "recent");
  const s = A.statusOf([], a, NOW + 3600); assert.equal(s.level, "calm"); assert.equal(s.last, NOW - 100);
  // תרגיל לא נחשב התרעה
  assert.equal(A.statusOf(A.parseActive([{ time: NOW, threat: 9, isDrill: true, cities: ["x"] }], NOW), [], NOW).level, "calm");
  assert.deepEqual(A.parseActive({ x: 1 }, NOW), []);
});

test("אירועים: מקובצים לפי מזהה, עם התחלה, סוף ומספר יישובים", () => {
  const e = A.events(A.flatten(hist, NOW, 7 * 86400));
  assert.equal(e[0].event, 2); assert.equal(e[0].count, 3); assert.equal(e[0].start, NOW - 120); assert.equal(e[0].end, NOW - 100);
});

test("מבזקים: קריאת RSS (CDATA וישויות) וסינון לפי נושא", () => {
  const xml = `<rss><channel><item><title><![CDATA[יירוט מעל המרכז, רסיסים נפלו בחולון]]></title><link><![CDATA[https://www.ynet.co.il/a]]></link><pubDate>Sat, 02 Jan 2027 03:27:56 +0200</pubDate></item>
  <item><title>מזג האוויר: &quot;גשם&quot;</title><link>https://www.maariv.co.il/b</link><pubDate>Sat, 02 Jan 2027 01:26:17 GMT</pubDate></item></channel></rss>`;
  const n = A.parseRss(xml, "ynet");
  assert.equal(n.length, 2); assert.equal(n[1].title, 'מזג האוויר: "גשם"'); assert.equal(n[0].time, Date.parse("2027-01-02T01:27:56Z") / 1000);
  assert.ok(A.isRelevant(n[0].title)); assert.ok(!A.isRelevant(n[1].title));
  assert.equal(A.threatName(0), "ירי רקטות וטילים"); assert.equal(A.threatName(99), "התרעה");
});

test("שעות: שעון ישראל מדויק לשנייה, ו'לפני X'", () => {
  assert.equal(A.hms(Date.parse("2027-01-02T01:03:21Z") / 1000), "03:03:21");
  assert.equal(A.ago(30), "עכשיו"); assert.equal(A.ago(300), "לפני 5 דק׳"); assert.equal(A.ago(7300), "לפני שעתיים");
});
