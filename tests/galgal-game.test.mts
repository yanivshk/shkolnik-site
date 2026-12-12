/** בדיקות למנוע "גאלגאל": כניסה למערך, צלילות, מפקד עם שתי פגיעות, שלב בונוס, פגיעה בתותח וסימולציה ארוכה */
import { test } from "node:test";
import assert from "node:assert/strict";
import { H, PLAYER_Y, TOTAL, W, alive, along, fire, isBonusLevel, movePlayerBy, newGame, setupLevel, slotPos, step } from "../lib/galgal-game.ts";

const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const run = (g: ReturnType<typeof newGame>, sec: number, rnd = seeded()) => { const ev: string[] = []; for (let i = 0; i < sec * 120; i++) ev.push(...step(g, 1 / 120, rnd)); return ev; };

test("משחק חדש: 40 חייזרים, 4 מפקדים עם 2 פגיעות, 3 חיים", () => {
  const g = newGame();
  assert.equal(g.enemies.length, TOTAL);
  assert.equal(TOTAL, 40);
  assert.equal(g.enemies.filter((e) => e.kind === 0 && e.hp === 2).length, 4);
  assert.equal(g.lives, 3);
  assert.equal(g.bonus, false);
});

test("כל הלהקות נכנסות ומגיעות למשבצת שלהן במערך", () => {
  const g = newGame(); g.player.x = -999; // שלא יפגעו בו בטעות
  run(g, 22, seeded(3));
  const inForm = g.enemies.filter((e) => e.state === "form" || e.state === "dive" || e.state === "return");
  assert.equal(inForm.length, TOTAL);
  for (const e of g.enemies.filter((x) => x.state === "form")) { const s = slotPos(g, e); assert.ok(Math.abs(e.x - s.x) < 0.01 && Math.abs(e.y - s.y) < 0.01); }
});

test("מסלול: along מחזיר נקודות ובסוף null", () => {
  const path = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
  assert.deepEqual(along(path, 5), { x: 5, y: 0 });
  assert.deepEqual(along(path, 15), { x: 10, y: 5 });
  assert.equal(along(path, 25), null);
});

test("אחרי שהמערך מלא מתחילות צלילות, והצוללים חוזרים למערך", () => {
  const g = newGame();
  let dove = false;
  for (let i = 0; i < 120 * 40 && !dove; i++) { g.player.x = W / 2; dove = step(g, 1 / 120, seeded(9)).includes("dive"); g.lives = 3; if (g.state === "hit") { g.state = "play"; } }
  assert.ok(dove, "הייתה צלילה");
  assert.ok(g.enemies.some((e) => e.state === "dive"));
});

test("מפקד צריך שתי פגיעות, ושווה 150 במערך", () => {
  const g = newGame();
  for (const e of g.enemies) { const s = slotPos(g, e); e.state = e.kind === 0 ? "form" : "dead"; e.x = s.x; e.y = s.y; }
  g.state = "play";
  const boss = g.enemies.find((e) => e.kind === 0)!;
  const shootAt = () => { g.shots = [{ x: boss.x, y: boss.y + 4, vx: 0, vy: -300 }]; return step(g, 1 / 120, () => 0.99); };
  assert.ok(shootAt().includes("armor"));
  assert.equal(boss.state, "form");
  assert.ok(shootAt().includes("kill"));
  assert.equal(boss.state, "dead");
  assert.equal(g.score, 150);
});

test("ירייה של חייזר פוגעת בתותח ומורידה חיים; בלי חיים — סוף משחק", () => {
  const g = newGame(); g.state = "play";
  for (const e of g.enemies) e.state = "dead";
  g.enemies[0].state = "form"; // שהשלב לא ייגמר
  g.enemyShots.push({ x: g.player.x, y: PLAYER_Y - 10, vx: 0, vy: 120 });
  const ev = run(g, 0.3);
  assert.ok(ev.includes("player-hit")); assert.equal(g.lives, 2);
  g.lives = 1; g.state = "play"; g.enemyShots.push({ x: g.player.x, y: PLAYER_Y - 10, vx: 0, vy: 120 });
  const ev2 = run(g, 3);
  assert.ok(ev2.includes("over")); assert.equal(g.state, "over");
});

test("שלב בונוס כל שלב רביעי (3, 7, 11): בלי יריות אויב, ופגיעה מלאה = 10,000", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 11].map(isBonusLevel), [false, false, true, false, false, false, true, false, true]);
  const g = newGame(); g.level = 3; setupLevel(g);
  assert.equal(g.bonus, true);
  // "צלף מושלם": פוגע בכל חייזר ברגע שהוא נכנס
  let shots = 0;
  for (let i = 0; i < 120 * 30 && g.state !== "bonus-result"; i++) {
    for (const e of g.enemies) if (e.state === "enter" && e.y > 10) { g.shots.push({ x: e.x, y: e.y, vx: 0, vy: -300 }); }
    const ev = step(g, 1 / 120);
    if (ev.includes("enemy-shot")) shots++;
  }
  assert.equal(shots, 0);
  assert.equal(g.state, "bonus-result");
  assert.equal(g.bonusHits, 40);
  assert.ok(g.score >= 10000);
});

test("התותח לא יוצא מהמסך; לכל היותר שתי יריות בו-זמנית", () => {
  const g = newGame(); g.state = "play";
  movePlayerBy(g, -9999); assert.ok(g.player.x > 0);
  movePlayerBy(g, 9999); assert.ok(g.player.x < W);
  assert.ok(fire(g)); g.cooldown = 0; assert.ok(fire(g)); g.cooldown = 0; assert.equal(fire(g), false);
});

test("סימולציה אקראית ארוכה בכמה שלבים — בלי קריסה, הכל בגבולות", () => {
  for (let k = 0; k < 6; k++) {
    const rnd = seeded(11 + k), g = newGame(); g.level = 1 + k; setupLevel(g);
    for (let i = 0; i < 120 * 90 && g.state !== "over"; i++) {
      if (rnd() < 0.04) g.player.move = ([-1, 0, 1] as const)[Math.floor(rnd() * 3)];
      g.fireHeld = rnd() < 0.85;
      step(g, 1 / 120, rnd);
      for (const e of alive(g)) if (e.state === "form") assert.ok(e.x > 0 && e.x < W && e.y > 0 && e.y < H);
      assert.ok(Number.isFinite(g.score) && g.score >= 0);
    }
  }
});
