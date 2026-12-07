/**
 * בדיקות להשוואת מחירי הסל: פענוח קבצים, מבצעים בטוחים, מחיר שורה, חישוב סל ודירוג.
 * הרצה: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { decodeFile, fileTime, linePrice, matchScore, parsePrices, parsePromos, priceBasket, rankChains, verifyResult, weightedKey } from "../lib/grocery-core.ts";

const item = (code: string, name: string, price: string, weighted = "0") => `<Item><ItemCode>${code}</ItemCode><ItemName>${name}</ItemName><ItemPrice>${price}</ItemPrice><bIsWeighted>${weighted}</bIsWeighted></Item>`;

test("decodeFile: gzip ו-BOM", () => {
  const xml = "﻿<Root>שלום</Root>";
  assert.equal(decodeFile(gzipSync(Buffer.from(xml, "utf8"))), "<Root>שלום</Root>");
  assert.equal(decodeFile(Buffer.from(xml, "utf8")), "<Root>שלום</Root>");
});

test("parsePrices: ברקוד, מוצר במשקל לפי שם, כפילויות ומחירים לא תקינים", () => {
  const xml = `<Items>${item("7290004131074", "חלב  תנובה 3%", "7.35")}${item("7290004131074", "כפול", "9")}${item("725", "עגבניה במשקל", "7.90", "1")}${item("111", "שגוי", "0")}${item("222", "זול מדי", "0.5", "1")}</Items>`;
  const r = parsePrices(xml);
  assert.deepEqual(r.codes, ["7290004131074", "w:עגבניה"]);
  assert.deepEqual(r.names, ["חלב תנובה 3%", "עגבניה במשקל"]);
  assert.deepEqual(r.prices, [7.35, 7.9]);
  assert.equal(weightedKey("עגבניה"), weightedKey("עגבניה במשקל"));
});

const promo = (o: { club?: string; coupon?: string; codes: string[]; k?: string; price: string; end?: string; days?: string; minp?: string }) =>
  `<Promotion><PromotionDescription>מבצע</PromotionDescription><PromotionStartDateTime>2026-01-01T00:00:00.000</PromotionStartDateTime><PromotionEndDateTime>${o.end ?? "2027-01-01T00:00:00.000"}</PromotionEndDateTime><PromotionDays>${o.days ?? ""}</PromotionDays><ClubID>${o.club ?? "0 - כלל הלקוחות"}</ClubID><AdditionalIsCoupon>${o.coupon ?? "0"}</AdditionalIsCoupon><Groups><Group><MinPurchaseAmount>${o.minp ?? ""}</MinPurchaseAmount><PromotionItems>${o.codes.map((c) => `<PromotionItem><ItemCode>${c}</ItemCode><MinQty>${o.k ?? "1"}</MinQty><DiscountedPrice>${o.price}</DiscountedPrice><bIsWeighted>0</bIsWeighted></PromotionItem>`).join("")}</PromotionItems></Group></Groups></Promotion>`;

test("parsePromos: רק מבצעים לכלל הלקוחות, בלי קופון, בתוקף, ועם מחיר חד-משמעי", () => {
  const now = "2026-12-07T12:00:00";
  const xml = [
    promo({ codes: ["1"], price: "5.90" }), // מחיר ליחידה
    promo({ codes: ["2", "3"], k: "3", price: "10" }), // 3 ב-10 על קבוצה
    promo({ codes: ["4", "5"], price: "12.26" }), // מחיר אחד לקבוצה, יחידה — לא חד-משמעי
    promo({ codes: ["6"], price: "4", club: "2 - מועדון" }),
    promo({ codes: ["7"], price: "4", coupon: "1" }),
    promo({ codes: ["8"], price: "4", end: "2026-12-01T00:00:00.000" }),
    promo({ codes: ["9"], price: "4", days: "1,2" }),
    promo({ codes: ["10"], price: "4", minp: "100" }),
    promo({ codes: ["11"], price: "0" }),
  ].join("");
  const p = parsePromos(xml, now);
  assert.deepEqual([...p.keys()].sort(), ["1", "2", "3"]);
  assert.deepEqual(p.get("2")?.[0] && { k: p.get("2")![0].k, total: p.get("2")![0].total }, { k: 3, total: 10 });
});

test("linePrice: k ב-X, שארית במחיר רגיל, ומבצע שאינו הנחה או לא סביר — לא נכלל", () => {
  const p = [{ k: 3, total: 10, desc: "3 ב-10" }];
  assert.equal(linePrice(3.9, 2, p).total, 7.8); // פחות מ-3 — מחיר רגיל
  assert.equal(linePrice(3.9, 3, p).total, 10);
  assert.equal(linePrice(3.9, 4, p).total, 13.9);
  assert.equal(linePrice(3.9, 7, p).total, 23.9);
  assert.equal(linePrice(3, 3, p).promo, null); // 3×3=9 זול מהמבצע
  assert.equal(linePrice(20, 1, [{ k: 1, total: 1, desc: "שגוי" }]).promo, null); // 95% הנחה — לא סביר
  assert.equal(linePrice(10, 1, [{ k: 1, total: 8, desc: "פג", end: "2026-01-01T00:00:00" }], "2026-12-07T12:00:00").total, 10);
});

test("priceBasket ו-rankChains: מוצר חסר מסומן ולא נכלל; לכל רשת הסניף הזול; דירוג לפי מחיר", () => {
  const ref = (chain: string, id: string) => ({ chain, id, name: id });
  const store = (chain: string, id: string, prices: Record<string, number>) => ({ ref: ref(chain, id), items: new Map(Object.entries(prices)), promos: new Map() });
  const basket = [{ code: "a", qty: 2 }, { code: "b", qty: 1 }];
  const r = [
    priceBasket(store("x", "1", { a: 5, b: 10 }), basket), // 20
    priceBasket(store("x", "2", { a: 4, b: 10 }), basket), // 18 — הסניף הזול של x
    priceBasket(store("y", "1", { a: 3 }), basket), // 6, חסר b
    priceBasket(store("z", "1", {}), basket), // כל המוצרים חסרים — לא מוצג
  ];
  assert.deepEqual(r[2].missing, ["b"]);
  assert.equal(r[2].lines.b, null);
  const ranked = rankChains(r);
  assert.deepEqual(ranked.map((x) => `${x.ref.chain}${x.ref.id}:${x.total}`), ["y1:6", "x2:18"]);
});

test("matchScore: כל המילים חייבות להופיע, תחילת שם עדיפה", () => {
  assert.equal(matchScore("חלב בקרטון 3% שומן 1 ל", "חלב 4%"), 0);
  assert.ok(matchScore("חלב בקרטון 3%", "חלב 3%") > matchScore("משקה חלב 3%", "חלב 3%"));
  assert.ok(matchScore("קוטג' תנובה", "קוטג") > 0);
});

test("weightedKey: רבים/יחיד, מילות מכירה ודרגות גודל — אותו מוצר; מוצרים שונים נשארים שונים", () => {
  assert.equal(weightedKey("עגבניות"), weightedKey("עגבניה במשקל"));
  assert.equal(weightedKey("מלפפונים ארוז"), weightedKey("מלפפון"));
  assert.equal(weightedKey("אפרסמון 65"), weightedKey("אפרסמון"));
  assert.notEqual(weightedKey("עגבניה מגי"), weightedKey("עגבניה"));
  assert.notEqual(weightedKey("תפוח אדמה"), weightedKey("תפוח"));
});

test("fileTime: מועד הקובץ מהשם, בשעון ישראל", () => {
  assert.equal(fileTime("PriceFull7290803800003-000-025-20261207-004032.gz"), "2026-12-06T22:40:00.000Z"); // חורף: +02:00
  assert.equal(fileTime("PriceFull7291056200008-324-202607070510.xml"), "2026-07-07T02:10:00.000Z"); // קיץ: +03:00
  assert.equal(fileTime("PriceFull.gz"), null);
});

test("verifyResult: תוצאה תקינה עוברת; סכום שגוי, מבצע מייקר וחסר לא מסומן — נתפסים", () => {
  const basket = [{ code: "a", qty: 3 }, { code: "b", qty: 1 }];
  const store = { ref: { chain: "x", id: "1", name: "1" }, items: new Map([["a", 3.9]]), promos: new Map([["a", [{ k: 3, total: 10, desc: "3 ב-10" }]]]) };
  const ok = priceBasket(store, basket);
  assert.deepEqual(verifyResult(ok, basket), []);
  assert.equal(ok.total, 10);
  assert.ok(verifyResult({ ...ok, total: 11 }, basket).some((e) => e.startsWith("סכום")));
  assert.ok(verifyResult({ ...ok, lines: { ...ok.lines, a: { total: 12, unit: 3.9, promo: "x" } }, total: 12 }, basket).some((e) => e.startsWith("מבצע מייקר")));
  assert.ok(verifyResult({ ...ok, missing: [] }, basket).some((e) => e.startsWith("חסר לא מסומן")));
});
