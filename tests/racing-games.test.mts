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

test("כביש מהיר: רכב ספורט — אזהרה בנתיב של השחקן, ואז הוא מגיע מאחור וחולף", () => {
  const g = HW.newGame();
  for (let i = 0; i < 200; i++) HW.step(g, 1 / 120, () => 0.99);
  g.dist = 1500; g.cars = []; g.speederIn = 0; g.spawnIn = 99;
  const ev = HW.step(g, 1 / 120, () => 0.5);
  assert.ok(ev.includes("warn")); assert.ok(g.warn);
  const l = g.warn!.lane;
  assert.ok(Math.abs(HW.lane(l) - g.player.x) < HW.LW);
  HW.movePlayerBy(g, l < 2 ? 2 * HW.LW : -2 * HW.LW); // זזים מהנתיב
  const lives = g.lives;
  for (let i = 0; i < 120 * 2.6; i++) HW.step(g, 1 / 120, () => 0.5);
  const sp = g.cars.find((c) => c.kind === 3);
  assert.ok(sp, "רכב הספורט הופיע"); assert.ok(sp!.y < HW.PLAYER_Y, `חלף על פני השחקן (${Math.round(sp!.y)})`);
  assert.equal(g.lives, lives);
});

test("כביש מהיר: כתם שמן מחליק את המכונית ומחליש את ההיגוי", () => {
  const g = HW.newGame();
  for (let i = 0; i < 200; i++) HW.step(g, 1 / 120, () => 0.99);
  g.cars = []; g.spawnIn = 99; g.coinIn = 99; g.invuln = 0;
  g.pickups = [{ x: g.player.x, y: HW.PLAYER_Y, type: "oil", taken: false }];
  assert.ok(HW.step(g, 1 / 120, () => 0.5).includes("skid"));
  assert.ok(g.skid > 0);
  const x0 = g.player.x; HW.movePlayerBy(g, 40); assert.ok(Math.abs(g.player.x - x0) < 20);
});

test("כביש מהיר: מהיר יותר — מהירות השיוט עולה עד 640", () => {
  const g = HW.newGame(); g.dist = 0; const a = HW.cruise(g); g.dist = 8000; const b = HW.cruise(g);
  assert.ok(a >= 330 && b === 640);
});

test("אליפות: כל המסלולים סגורים, ולא חוצים את עצמם (רווח מספיק בין קטעים)", () => {
  for (let t = 0; t < CI.TRACKS.length; t++) {
    const tr = CI.trackOf(t);
    const a = tr.path[0], b = tr.path[tr.n - 1];
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 12, `מסלול ${t} סגור`);
    for (let i = 0; i < tr.n; i += 3) for (let j = i + 50; j < tr.n; j += 3) {
      if (tr.n - (j - i) < 50) continue;
      const d = Math.hypot(tr.path[i].x - tr.path[j].x, tr.path[i].y - tr.path[j].y);
      assert.ok(d > CI.HALF * 2 + 60, `מסלול ${t}: קטעים ${i},${j} קרובים מדי (${Math.round(d)})`);
    }
    assert.ok(tr.corners.length >= 7, `מסלול ${t}: ${tr.corners.length} סיבובים`);
    assert.ok(tr.corners.some((c) => c.sharp), `מסלול ${t}: יש לפחות סיבוב חד אחד`);
  }
});

/** "שחקן" אוטומטי: גז מלא בישורות, בולם לפי מהירות הסיבוב כפול f, ונוסע על קו המירוץ */
function autoDrive(g: CI.Game, f: number) {
  const me = CI.player(g), tr = CI.trackOf(g.race);
  let kk = 0; for (let d = 40; d <= 200; d += 40) kk += CI.curvAt(tr, me.s + d);
  const line = Math.max(-40, Math.min(40, (kk / 5) * 9000)), safe = CI.safeSpeed(tr, me.s);
  g.input = { throttle: me.speed < (safe >= CI.VMAX ? CI.VMAX : safe * f), steer: Math.max(-1, Math.min(1, (line - me.target) / 15)) };
}

test("אליפות: ספירה לאחור, ואז המכוניות של המחשב משלימות 3 הקפות בלי לצאת מהמסלול", () => {
  const g = CI.newGame();
  const ev: string[] = [];
  for (let i = 0; i < 120 * 3.1; i++) ev.push(...CI.step(g, 1 / 120));
  assert.equal(ev.filter((e) => e === "count").length, 2);
  assert.ok(ev.includes("go")); assert.equal(g.state, "race");
  let maxOff = 0;
  for (let i = 0; i < 120 * 150 && !g.cars.slice(1).every((c) => c.lap >= CI.LAPS); i++) { autoDrive(g, 0.9); CI.step(g, 1 / 120); for (const c of g.cars.slice(1)) maxOff = Math.max(maxOff, c.off); }
  assert.ok(g.cars.slice(1).every((c) => c.lap >= CI.LAPS), "כל המתחרים סיימו");
  assert.ok(maxOff < CI.HALF, `מתחרה יצא מהמסלול (${Math.round(maxOff)})`);
});

test("אליפות: נהג טוב מנצח במירוץ הראשון ועובר למירוץ הבא; נהג איטי מסיים אחרון", () => {
  const run = (f: number) => {
    const g = CI.newGame(); const ev: string[] = [];
    for (let i = 0; i < 120 * 200 && g.race === 0 && g.state !== "over"; i++) { autoDrive(g, f); ev.push(...CI.step(g, 1 / 120)); }
    return { g, ev };
  };
  const good = run(0.97);
  assert.ok(good.ev.includes("finish")); assert.ok(good.ev.filter((e) => e === "lap" || e === "final-lap").length >= 2);
  assert.ok(good.ev.includes("next-race")); assert.equal(good.g.race, 1); assert.ok(good.g.score >= 2000);
  const slow = run(0.6);
  assert.ok(slow.ev.includes("over"), "נהג איטי מאוד לא עובר מירוץ");
});

test("אליפות: גרירה מזיזה את המכונית על רוחב המסלול, והיא נשארת במסלול גם בלי היגוי", () => {
  const g = CI.newGame();
  for (let i = 0; i < 120 * 3.1; i++) CI.step(g, 1 / 120);
  const me = CI.player(g);
  me.target = 40; g.input = { throttle: true, steer: 0 };
  for (let i = 0; i < 120; i++) CI.step(g, 1 / 120);
  assert.ok(Math.abs(me.lat - 40) < 8, `lat ${me.lat}`);
  // בלי לגעת בהיגוי — גז מתון, המכונית עוקבת אחרי המסלול לאורך הקפה שלמה
  me.target = 0;
  for (let i = 0; i < 120 * 40 && me.lap < 1; i++) { g.input = { throttle: me.speed < 150, steer: 0 }; CI.step(g, 1 / 120); }
  assert.ok(me.lap >= 1); assert.ok(me.off < CI.HALF);
});

test("אליפות: כניסה מהירה מדי לסיבוב חד — המכונית מחליקה החוצה ומאבדת מהירות", () => {
  const g = CI.newGame(); g.race = 1; CI.setupRace(g);
  for (let i = 0; i < 120 * 3.1; i++) CI.step(g, 1 / 120);
  const me = CI.player(g), tr = CI.trackOf(1), c = tr.corners.reduce((a, b) => (a.vc < b.vc ? a : b));
  me.s = c.i0 * CI.DS - 20 + tr.total; me.lat = 0; for (const o of g.cars.slice(1)) o.s = -9999; me.target = 0; me.speed = CI.VMAX; g.input = { throttle: true, steer: 0 };
  let slid = false, maxOff = 0, minV = 999;
  for (let i = 0; i < 120 * 1.5; i++) { slid = CI.step(g, 1 / 120).includes("slide") || slid; maxOff = Math.max(maxOff, me.off); minV = Math.min(minV, me.speed); }
  assert.ok(slid); assert.ok(maxOff > CI.HALF * 0.6, `off ${maxOff}`); assert.ok(minV < CI.VMAX * 0.85, `v ${minV}`);
});

test("אליפות: הקו הפנימי בסיבוב קצר יותר, ושמירה משוחזרת", () => {
  const mk = (lat: number) => { const g = CI.newGame(); for (let i = 0; i < 120 * 3.1; i++) CI.step(g, 1 / 120); const me = CI.player(g), tr = CI.trackOf(0), c = tr.corners[0]; me.s = c.i0 * CI.DS + tr.total; me.lat = lat; me.target = lat; me.speed = 120; g.input = { throttle: true, steer: 0 }; for (const o of g.cars.slice(1)) o.s = -9999; const s0 = me.s; for (let i = 0; i < 60; i++) { me.speed = 120; CI.step(g, 1 / 120); } return { d: me.s - s0, g, dir: c.dir }; };
  const inner = mk(40 * CI.trackOf(0).corners[0].dir), outer = mk(-40 * CI.trackOf(0).corners[0].dir);
  assert.ok(inner.d > outer.d, `פנימי ${inner.d} חיצוני ${outer.d}`);
  const r = CI.deserialize(CI.serialize(inner.g))!;
  assert.equal(r.cars.length, 4); assert.equal(r.score, inner.g.score);
  assert.equal(CI.deserialize("{x"), null);
});
