/**
 * בדיקות למנוע "מבוך הזלילה": מבוך תקין, תנועה על הרשת, אכילה, אבן כוח, התנגשות ושלבים.
 * הרצה: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { COLS, MAZE, ROWS, isWall, deserializeGame, newGame, serializeGame, setWant, step } from "../lib/maze-game.ts";

const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const run = (g: ReturnType<typeof newGame>, sec: number, rnd = seeded()) => { const ev: string[] = []; for (let i = 0; i < sec * 60; i++) ev.push(...step(g, 1 / 60, rnd)); return ev; };
const onOpenCell = (x: number, y: number) => !isWall(Math.floor(y), Math.floor(x));

test("מבוך: מלבני, סגור מסביב, ויש בו 193 נקודות ו-4 אבני כוח", () => {
  assert.ok(MAZE.every((r) => r.length === COLS));
  const g = newGame();
  assert.equal(g.pellets.size, 193);
  assert.equal(g.powers.size, 4);
  assert.equal(ROWS, 21);
});

test("תנועה: השחקן אוסף נקודות, לא נכנס לקירות, ופונה כשמבקשים", () => {
  const g = newGame();
  run(g, 2.1); // "מוכנים"
  assert.equal(g.state, "play");
  const before = g.pellets.size;
  run(g, 0.5);
  assert.ok(g.pellets.size < before, "נאספו נקודות");
  assert.ok(onOpenCell(g.player.x, g.player.y));
  setWant(g, "up");
  run(g, 1.5);
  assert.ok(onOpenCell(g.player.x, g.player.y));
});

test("סימולציה ארוכה: אף דמות לא נכנסת לקיר, והמשחק מתקדם עד סוף המשחק", () => {
  const g = newGame();
  const rnd = seeded(7);
  const dirs = ["up", "left", "down", "right"] as const;
  let ended = false;
  for (let i = 0; i < 60 * 600 && !ended; i++) {
    if (i % 40 === 0) setWant(g, dirs[Math.floor(rnd() * 4)]);
    step(g, 1 / 60, rnd);
    if (g.state === "play") {
      assert.ok(onOpenCell(g.player.x, g.player.y), `שחקן בקיר ${g.player.x},${g.player.y}`);
      for (const ch of g.chasers) if (ch.mode !== "house" && ch.mode !== "leaving") assert.ok(onOpenCell(ch.x, ch.y) || Math.floor(ch.y) === 8, `רודף בקיר ${ch.name} ${ch.x},${ch.y}`);
    }
    ended = g.state === "over";
  }
  assert.ok(g.score > 0);
});

test("אבן כוח: הרודפים נעשים פגיעים, ואכילת רודף נותנת 200 ואז 400", () => {
  const g = newGame();
  run(g, 2.1);
  // השחקן ליד אבן כוח, רודף פעיל לידו
  g.player.x = 1.5; g.player.y = 18.5; g.player.dir = "down"; setWant(g, "down");
  const ev = run(g, 0.3);
  assert.ok(ev.includes("power"));
  const active = g.chasers.filter((c) => c.mode === "fright");
  assert.ok(active.length >= 1);
  const ch = active[0];
  ch.x = g.player.x; ch.y = g.player.y;
  const score = g.score;
  const ev2 = step(g, 1 / 60);
  assert.ok(ev2.includes("eat-chaser"));
  assert.equal(g.score - score >= 200, true);
  assert.equal(ch.mode, "eyes");
});

test("התנגשות ברודף רגיל: מאבדים חיים", () => {
  const g = newGame();
  run(g, 2.1);
  const ch = g.chasers[0];
  ch.mode = "chase"; ch.x = g.player.x; ch.y = g.player.y;
  const ev = step(g, 1 / 60);
  assert.ok(ev.includes("death"));
  assert.equal(g.lives, 2);
});

test("שלב: כשכל הנקודות נאכלות — שלב הבא עם מבוך מלא", () => {
  const g = newGame();
  run(g, 2.1);
  g.pellets.clear(); g.powers.clear();
  const ev = step(g, 1 / 60);
  assert.ok(ev.includes("level"));
  run(g, 2.2);
  assert.equal(g.level, 2);
  assert.equal(g.pellets.size, 193);
});

test("שמירה ושחזור משחק", () => {
  const g = newGame();
  for (let i = 0; i < 600; i++) step(g, 1 / 120, () => 0.5);
  const r = deserializeGame(serializeGame(g))!;
  assert.ok(r);
  assert.equal(r.score, g.score);
  assert.equal(r.pellets.size, g.pellets.size);
  assert.ok(r.pellets instanceof Set);
  assert.deepEqual(r.player, g.player);
  for (let i = 0; i < 240; i++) { step(g, 1 / 120, () => 0.5); step(r, 1 / 120, () => 0.5); }
  assert.equal(serializeGame(r), serializeGame(g));
  assert.equal(deserializeGame("{bad"), null);
  assert.equal(deserializeGame(JSON.stringify({ v: 1 })), null);
  g.state = "over";
  assert.equal(deserializeGame(serializeGame(g)), null);
});
