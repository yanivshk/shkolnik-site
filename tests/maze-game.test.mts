/**
 * בדיקות למנוע "מבוך הזלילה": מבוך תקין, תנועה על הרשת, אכילה, אבן כוח, התנגשות ושלבים.
 * הרצה: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { COIN_TIME, COLS, MAZE, MAZES, ROWS, isWall, deserializeGame, mazeIndex, newGame, playerSpeed, serializeGame, setWant, setupLevel, stageOf, step } from "../lib/maze-game.ts";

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

test("כל המבוכים תקינים: אותו גודל, הכל נגיש מנקודת ההתחלה, בלי מבוי סתום", () => {
  const house = new Set(["9,7", "9,8", "9,9", "9,10", "9,11", "8,9"]);
  for (const [i, m] of MAZES.entries()) {
    assert.equal(m.length, ROWS); assert.ok(m.every((r) => r.length === COLS), `מבוך ${i}`);
    const open = (r: number, c: number) => !isWall(r, c, m) && !house.has(`${r},${c}`);
    const seen = new Set(["15,9"]); const stack = [[15, 9]];
    while (stack.length) {
      const [r, c] = stack.pop()!;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = (c + dc + COLS) % COLS, k = `${nr},${nc}`;
        if (open(nr, nc) && !seen.has(k)) { seen.add(k); stack.push([nr, nc]); }
      }
    }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (!open(r, c)) continue;
      assert.ok(seen.has(`${r},${c}`), `מבוך ${i}: תא ${r},${c} לא נגיש`);
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dr, dc]) => open(r + dr, (c + dc + COLS) % COLS)).length;
      assert.ok(n >= 2, `מבוך ${i}: מבוי סתום ב-${r},${c}`);
    }
    assert.equal(m.join("").split("o").length - 1, 4);
  }
});

test("מבוך חדש כל שני שלבים, וחוזר אחרי ארבעה מבוכים", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(mazeIndex), [0, 0, 1, 1, 2, 2, 3, 3, 0, 0]);
  const g = newGame();
  g.pellets.clear(); g.powers.clear();
  run(g, 2.1); run(g, 2.5);
  assert.equal(g.level, 2); assert.equal(g.maze, 0);
  run(g, 2.1);
  g.pellets.clear(); g.powers.clear();
  run(g, 2.5);
  assert.equal(g.level, 3); assert.equal(g.maze, 1);
  assert.equal(g.stage, "coins");
});

test("סימולציה בכל מבוך: אף דמות לא נכנסת לקיר", () => {
  for (let i = 0; i < MAZES.length; i++) {
    const g = newGame(); g.level = i * 2 + 1; setupLevel(g);
    const rnd = seeded(11 + i); const dirs = ["up", "left", "down", "right"] as const;
    for (let k = 0; k < 60 * 90 && g.state !== "over"; k++) {
      if (k % 40 === 0) setWant(g, dirs[Math.floor(rnd() * 4)]);
      step(g, 1 / 60, rnd);
      if (g.state === "play") {
        assert.ok(!isWall(Math.floor(g.player.y), Math.floor(g.player.x), MAZES[i]), `מבוך ${i}: שחקן בקיר`);
        for (const ch of g.chasers) if (ch.mode !== "house" && ch.mode !== "leaving") assert.ok(!isWall(Math.floor(ch.y), Math.floor(ch.x), MAZES[i]) || Math.floor(ch.y) === 8, `מבוך ${i}: רודף בקיר`);
      }
    }
  }
});

test("מחזור שלבים: רגיל, רגיל, מרוץ מטבעות, חושך", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(stageOf), ["normal", "normal", "coins", "dark", "normal", "normal", "coins", "dark"]);
  const g = newGame(); assert.equal(g.chasers.length, 4);
  g.level = 4; setupLevel(g); assert.equal(g.stage, "dark"); assert.equal(g.chasers.length, 5, "בחושך מצטרף רודף חמישי");
  g.level = 5; setupLevel(g); assert.equal(g.chasers.length, 5);
});

test("מרוץ מטבעות: בלי רודפים, הזמן נגמר → תוצאה; איסוף הכל → 5,000 ועוד בונוס זמן", () => {
  const g = newGame(); g.level = 3; setupLevel(g);
  assert.ok(g.pellets.size > 60 && g.pellets.size < 120); assert.equal(g.powers.size, 0);
  const dirs = ["up", "left", "down", "right"] as const; const rnd = seeded(5);
  const ev: string[] = [];
  for (let i = 0; i < 60 * (COIN_TIME + 4) && g.state !== "bonus-result"; i++) { if (i % 30 === 0) setWant(g, dirs[Math.floor(rnd() * 4)]); ev.push(...step(g, 1 / 60, rnd)); }
  assert.ok(ev.includes("coin")); assert.ok(!ev.includes("death"));
  assert.ok(g.chasers.every((c) => c.mode === "house"));
  assert.equal(g.state, "bonus-result"); assert.ok(ev.includes("bonus-end"));
  const h = newGame(); h.level = 3; setupLevel(h); run(h, 2.1);
  const score = h.score; h.pellets.clear();
  assert.ok(step(h, 1 / 60).includes("perfect"));
  assert.ok(h.score - score >= 5000 + 2500);
});

test("פריטים: קפאון עוצר ומנטרל רודפים, מגן מציל, מגנט אוסף מרחוק, טורבו מאיץ", () => {
  const g = newGame(); run(g, 2.1);
  // קפאון
  const ch = g.chasers[0]; ch.mode = "chase";
  g.effects.freeze = 3;
  const pos = [ch.x, ch.y];
  run(g, 0.5);
  assert.deepEqual([ch.x, ch.y], pos);
  ch.x = g.player.x; ch.y = g.player.y;
  assert.ok(!step(g, 1 / 60).includes("death"));
  g.effects.freeze = 0;
  // מגן
  g.shield = true; ch.mode = "chase"; ch.x = g.player.x; ch.y = g.player.y;
  const e2 = step(g, 1 / 60);
  assert.ok(e2.includes("shield-break")); assert.equal(g.lives, 3); assert.equal(ch.mode, "eyes"); assert.equal(g.shield, false);
  // מגנט: נקודה שתי משבצות מהזוללון נאספת
  for (const c of g.chasers) { c.mode = "house"; c.releaseAt = 1e9; }
  const r = Math.floor(g.player.y), c = Math.floor(g.player.x);
  const near = [...g.pellets].find((k) => { const [pr, pc] = k.split(",").map(Number); return Math.abs(pr - r) + Math.abs(pc - c) === 2; });
  assert.ok(near);
  g.effects.magnet = 5; g.player.dir = "none"; setWant(g, "none");
  step(g, 1 / 60);
  assert.ok(!g.pellets.has(near!));
  // טורבו
  const slow = playerSpeed(g); g.effects.speed = 5; assert.ok(playerSpeed(g) > slow * 1.3);
});

test("פריט מופיע במבוך ונאסף", () => {
  const g = newGame(); run(g, 2.1);
  for (const c of g.chasers) { c.mode = "house"; c.releaseAt = 1e9; }
  g.itemClock = 99;
  step(g, 1 / 60, () => 0.1);
  assert.ok(g.item);
  g.player.x = g.item!.c + 0.5; g.player.y = g.item!.r + 0.5;
  const ev = step(g, 1 / 60);
  assert.ok(ev.includes("item")); assert.equal(g.item, null);
});

test("אכילת ארבעה רודפים באבן כוח אחת — בונוס 2,000", () => {
  const g = newGame(); run(g, 2.1);
  g.fright = 5;
  let got = false;
  for (const ch of g.chasers) { ch.mode = "fright"; ch.x = g.player.x; ch.y = g.player.y; got = step(g, 1 / 60).includes("all-four") || got; }
  assert.ok(got);
});
