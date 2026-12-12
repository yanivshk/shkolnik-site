/** בדיקות למנועי המירוץ: "כביש מהיר" ו"אליפות המסלול" */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as HW from "../lib/highway-game.ts";
import * as CI from "../lib/circuit-game.ts";

const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test("כביש מהיר: מתחילים, נוסעים, הניקוד והמרחק עולים, ותמיד יש נתיב פנוי", () => {
  const g = HW.newGame(), rnd = seeded(3);
  for (let i = 0; i < 120 * 30; i++) {
    g.lives = 3; g.invuln = 99; // בלי תאונות — בודקים זרימה
    HW.step(g, 1 / 120, rnd);
    const top = g.cars.filter((c) => c.y > -60 && c.y < 60);
    assert.ok(new Set(top.map((c) => c.lane)).size < 4, "שורה חסומה לגמרי");
  }
  assert.equal(g.state, "play");
  assert.ok(g.dist > 400, `מרחק ${g.dist}`);
  assert.ok(g.score > 40);
  assert.ok(g.speed > 300);
});

test("כביש מהיר: התנגשות מורידה חיים; שלוש — סוף משחק", () => {
  const g = HW.newGame();
  for (let i = 0; i < 200; i++) HW.step(g, 1 / 120, () => 0.99);
  for (let k = 0; k < 3; k++) {
    g.invuln = 0; g.state = "play";
    g.cars.push({ id: 900 + k, lane: 1, x: g.player.x, y: HW.PLAYER_Y, v: 0, kind: 0, color: 0, passed: false, shift: 0, target: 1, blink: 0 });
    const ev = HW.step(g, 1 / 120, () => 0.99);
    assert.ok(ev.includes("crash"));
    g.cars = [];
  }
  assert.equal(g.lives, 0);
  let over = false;
  for (let i = 0; i < 240 && !over; i++) over = HW.step(g, 1 / 120, () => 0.99).includes("over");
  assert.ok(over); assert.equal(g.state, "over");
});

test("כביש מהיר: ניטרו — מד מלא מפעיל האצה, ורכב שנפגע בניטרו נזרק בלי לאבד חיים", () => {
  const g = HW.newGame();
  for (let i = 0; i < 400; i++) HW.step(g, 1 / 120, () => 0.99);
  assert.equal(HW.fireNitro(g), false);
  g.nitro = 1;
  assert.ok(HW.fireNitro(g));
  const v0 = g.speed;
  for (let i = 0; i < 120; i++) HW.step(g, 1 / 120, () => 0.99);
  assert.ok(g.speed > v0 * 1.3);
  g.cars.push({ id: 999, lane: 1, x: g.player.x, y: HW.PLAYER_Y, v: 0, kind: 0, color: 0, passed: false, shift: 0, target: 1, blink: 0 });
  HW.step(g, 1 / 120, () => 0.99);
  assert.equal(g.lives, 3);
});

test("כביש מהיר: מטבעות ממלאים ניטרו, עקיפה צמודה נותנת קומבו", () => {
  const g = HW.newGame();
  for (let i = 0; i < 300; i++) HW.step(g, 1 / 120, () => 0.99);
  g.pickups = [{ x: g.player.x, y: HW.PLAYER_Y, type: "coin", taken: false }];
  const n0 = g.nitro;
  assert.ok(HW.step(g, 1 / 120, () => 0.99).includes("coin"));
  assert.equal(g.coins, 1); assert.ok(g.nitro > n0);
  g.player.x = HW.lane(1) + 26; // בין הנתיבים — עוקפים צמוד את הרכב בנתיב 2
  g.cars = [{ id: 5, lane: 2, x: HW.lane(2), y: HW.PLAYER_Y + HW.CAR_H - 2, v: 0, kind: 0, color: 0, passed: false, shift: 0, target: 2, blink: 0 }];
  let near = false;
  for (let i = 0; i < 30 && !near; i++) near = HW.step(g, 1 / 120, () => 0.99).includes("near");
  assert.ok(near); assert.equal(g.combo, 1);
});

test("כביש מהיר: האזור מתחלף כל 2 ק\"מ, והשמירה משוחזרת", () => {
  assert.deepEqual([0, 1999, 2000, 4100, 6500, 8000].map(HW.zoneOf), [0, 0, 1, 2, 3, 0]);
  const g = HW.newGame();
  for (let i = 0; i < 600; i++) HW.step(g, 1 / 120, seeded(2));
  const r = HW.deserialize(HW.serialize(g))!;
  assert.equal(r.score, g.score); assert.equal(r.cars.length, g.cars.length);
  assert.equal(HW.deserialize("{x"), null);
});

test("אליפות: כל המסלולים סגורים, ולא חוצים את עצמם (רווח מספיק בין קטעים)", () => {
  for (let t = 0; t < CI.TRACKS.length; t++) {
    const tr = CI.trackOf(t);
    const a = tr.path[0], b = tr.path[tr.n - 1];
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 40, `מסלול ${t} סגור`);
    for (let i = 0; i < tr.n; i += 3) for (let j = i + 40; j < tr.n; j += 3) {
      if (tr.n - (j - i) < 40) continue;
      const d = Math.hypot(tr.path[i].x - tr.path[j].x, tr.path[i].y - tr.path[j].y);
      assert.ok(d > CI.HALF * 2 + 10, `מסלול ${t}: קטעים ${i},${j} קרובים מדי (${Math.round(d)})`);
    }
  }
});

test("אליפות: ספירה לאחור, ואז המכוניות של המחשב משלימות 3 הקפות", () => {
  const g = CI.newGame();
  const ev: string[] = [];
  for (let i = 0; i < 120 * 3.1; i++) ev.push(...CI.step(g, 1 / 120));
  assert.equal(ev.filter((e) => e === "count").length, 2);
  assert.ok(ev.includes("go")); assert.equal(g.state, "race");
  for (let i = 0; i < 120 * 150 && !g.cars.slice(1).every((c) => c.lap >= CI.LAPS); i++) CI.step(g, 1 / 120);
  assert.ok(g.cars.slice(1).every((c) => c.lap >= CI.LAPS), "כל המתחרים סיימו");
  const tr = CI.trackOf(0);
  for (const c of g.cars.slice(1)) assert.ok(c.off < CI.HALF + 75);
  void tr;
});

test("אליפות: נהג אוטומטי (כמו שחקן) מסיים את המירוץ, מקבל ניקוד ועובר למירוץ הבא", () => {
  const g = CI.newGame();
  const ev: string[] = [];
  for (let i = 0; i < 120 * 200 && g.race === 0 && g.state !== "over"; i++) {
    const me = CI.player(g), tr = CI.trackOf(g.race);
    // "שחקן" אוטומטי: מכוון לנקודה קדימה במרכז המסלול
    const j = (me.idx + 12) % tr.n, p = tr.path[j];
    let want = Math.atan2(p.y - me.y, p.x - me.x) - me.ang;
    while (want > Math.PI) want -= 2 * Math.PI; while (want < -Math.PI) want += 2 * Math.PI;
    const curv = Math.abs(CI.curveAhead(tr, me.idx, 20));
    g.input = { throttle: me.speed < 270 * (1 - Math.min(0.45, curv * 0.6)), steer: Math.max(-1, Math.min(1, want * 3)) };
    ev.push(...CI.step(g, 1 / 120));
  }
  assert.ok(ev.includes("finish"), "השחקן סיים");
  assert.ok(ev.filter((e) => e === "lap" || e === "final-lap").length >= 2);
  assert.ok(g.score >= 300);
  if (ev.includes("next-race")) { assert.equal(g.race, 1); assert.equal(g.state, "count"); }
});

test("אליפות: יציאה מהמסלול מאטה, ושמירה משוחזרת", () => {
  const g = CI.newGame();
  for (let i = 0; i < 120 * 3.1; i++) CI.step(g, 1 / 120);
  const me = CI.player(g);
  me.x += 120; me.speed = 250; g.input = { throttle: true, steer: 0 };
  for (let i = 0; i < 30; i++) CI.step(g, 1 / 120);
  assert.ok(me.speed < 215, `מהירות בדשא ${me.speed}`);
  const r = CI.deserialize(CI.serialize(g))!;
  assert.equal(r.cars.length, 4); assert.equal(r.score, g.score);
});
