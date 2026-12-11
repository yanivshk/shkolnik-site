/**
 * בדיקות למנוע "פלישת חלל": מערך, צעידה, ירי ופגיעה, מחסות, פצצות, שלבים ותום משחק.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ALIEN_H, ALIEN_W, COLS, PLAYER_Y, ROWS, THEMES, W, aliveCount, alienX, alienY, fire, movePlayerBy, newGame, setupLevel, step, stepInterval, themeOf } from "../lib/space-game.ts";

const play = (g: ReturnType<typeof newGame>) => { while (g.state === "ready") step(g, 1 / 120); };

test("משחק חדש: מערך מלא, 3 חיים, תותח במרכז", () => {
  const g = newGame();
  assert.equal(aliveCount(g), ROWS * COLS);
  assert.equal(g.lives, 3);
  assert.equal(g.player.x, W / 2);
  assert.equal(g.shields.length, 4);
});

test("המערך צועד ומאיץ כשנשארים פחות חייזרים", () => {
  const g = newGame(); play(g);
  const full = stepInterval(g);
  const x0 = g.fx;
  for (let i = 0; i < 120; i++) step(g, 1 / 120, () => 0.99);
  assert.notEqual(g.fx, x0);
  for (const a of g.aliens.slice(0, 30)) a.alive = false;
  assert.ok(stepInterval(g) < full / 2);
});

test("התותח לא יוצא מהמסך", () => {
  const g = newGame();
  movePlayerBy(g, -9999); assert.ok(g.player.x > 0);
  movePlayerBy(g, 9999); assert.ok(g.player.x < W);
});

test("ירייה פוגעת בחייזר ומוסיפה ניקוד; רק ירייה אחת בכל פעם", () => {
  const g = newGame(); play(g);
  const target = g.aliens.find((a) => a.r === ROWS - 1 && a.c === 3)!;
  g.player.x = alienX(g, target) + ALIEN_W / 2;
  // מנקים את המחסות מהדרך
  for (const s of g.shields) for (const row of s) row.fill(false);
  assert.ok(fire(g));
  assert.equal(fire(g), false);
  let hit = false;
  for (let i = 0; i < 240 && !hit; i++) hit = step(g, 1 / 120, () => 0.99).includes("hit");
  assert.ok(hit);
  assert.equal(g.score, 10);
  assert.equal(aliveCount(g), ROWS * COLS - 1);
});

test("מחסה עוצר ירייה ונשחק", () => {
  const g = newGame(); play(g);
  g.player.x = 50; // מתחת למחסה הראשון
  const before = g.shields.flat(2).filter(Boolean).length;
  fire(g);
  for (let i = 0; i < 60 && g.shot; i++) step(g, 1 / 120, () => 0.99);
  assert.equal(g.shot, null);
  assert.ok(g.shields.flat(2).filter(Boolean).length < before);
});

test("פצצה פוגעת בתותח ומורידה חיים", () => {
  const g = newGame(); play(g);
  g.bombs.push({ x: g.player.x, y: PLAYER_Y - 20, wiggle: 0 });
  let ev: string[] = [];
  for (let i = 0; i < 120 && !ev.includes("player-hit"); i++) ev = step(g, 1 / 120, () => 0.99);
  assert.ok(ev.includes("player-hit"));
  assert.equal(g.lives, 2);
});

test("ניקוי כל החייזרים מעביר שלב", () => {
  const g = newGame(); play(g);
  for (const a of g.aliens) a.alive = false;
  g.aliens[0].alive = true;
  g.aliens[0].alive = false;
  const ev = step(g, 1 / 120);
  assert.ok(ev.includes("level"));
  for (let i = 0; i < 300; i++) step(g, 1 / 120);
  assert.equal(g.level, 2);
  assert.equal(aliveCount(g), ROWS * COLS);
});

test("חייזרים שמגיעים לתותח — המשחק נגמר", () => {
  const g = newGame(); play(g);
  g.fy = PLAYER_Y - 34 - (ROWS - 1) * 16 - ALIEN_H - 2;
  let over = false;
  for (let i = 0; i < 120 * 20 && !over; i++) over = step(g, 1 / 120, () => 0.99).includes("over");
  assert.ok(over);
  assert.equal(g.state, "over");
});

test("סימולציה אקראית ארוכה בלי קריסה, והחייזרים תמיד בתוך המסך", () => {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 20; k++) {
    const g = newGame();
    for (let i = 0; i < 120 * 120 && g.state !== "over"; i++) {
      if (rnd() < 0.05) g.player.move = ([-1, 0, 1] as const)[Math.floor(rnd() * 3)];
      g.fireHeld = rnd() < 0.8;
      step(g, 1 / 120, rnd);
      for (const a of g.aliens) if (a.alive) { assert.ok(alienX(g, a) >= 0 && alienX(g, a) + ALIEN_W <= W, "בתוך המסך"); assert.ok(alienY(g, a) > 0); }
      assert.ok(Number.isFinite(g.score));
    }
  }
});

test("עולם חדש כל שני שלבים: מבנה, שריון וגל", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map(themeOf), [0, 0, 1, 1, 2, 2, 3, 3, 0]);
  for (let lv = 1; lv <= 8; lv++) {
    const g = newGame(); g.level = lv; setupLevel(g);
    const th = THEMES[g.theme];
    assert.equal(aliveCount(g), th.mask.join("").split("#").length - 1, `שלב ${lv}`);
    assert.equal(g.total, aliveCount(g));
    assert.equal(g.aliens.length, ROWS * COLS);
    if (th.armorRow >= 0) assert.ok(g.aliens.some((a) => a.alive && a.hp === 2));
  }
});

test("חייזר משוריין צריך שתי פגיעות", () => {
  const g = newGame(); g.level = 3; setupLevel(g); play(g);
  for (const s of g.shields) for (const row of s) row.fill(false);
  for (const a of g.aliens) if (a.r !== 0) a.alive = false;
  const target = g.aliens.find((a) => a.alive && a.r === 0)!;
  assert.equal(target.hp, 2);
  const shootAt = () => {
    g.player.x = alienX(g, target) + ALIEN_W / 2; fire(g);
    const out: string[] = [];
    for (let i = 0; i < 240 && g.shot; i++) { g.bombs = []; g.stepClock = -99; out.push(...step(g, 1 / 120, () => 0.99)); g.player.x = alienX(g, target) + ALIEN_W / 2; }
    return out;
  };
  let ev = shootAt();
  assert.ok(ev.includes("armor")); assert.ok(target.alive);
  ev = shootAt();
  assert.ok(ev.includes("hit")); assert.equal(target.alive, false);
  assert.equal(g.score, 60);
});

test("סימולציה בכל העולמות בלי קריסה", () => {
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let lv = 1; lv <= 8; lv++) {
    const g = newGame(); g.level = lv; setupLevel(g);
    for (let i = 0; i < 120 * 60 && g.state !== "over"; i++) {
      if (rnd() < 0.05) g.player.move = ([-1, 0, 1] as const)[Math.floor(rnd() * 3)];
      g.fireHeld = true;
      step(g, 1 / 120, rnd);
      for (const a of g.aliens) if (a.alive) assert.ok(alienX(g, a) >= 0 && alienX(g, a) + ALIEN_W <= W);
    }
  }
});
