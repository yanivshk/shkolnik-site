/** בדיקות למנוע "גאלגאל": מערכים משתנים, צלילות, מפקד, מתפצל, קפסולות, מגן, פצצה, בונוס, ספינת-אם וסימולציה ארוכה */
import { test } from "node:test";
import assert from "node:assert/strict";
import { H, LAYOUTS, PLAYER_Y, W, alive, along, bossHp, fire, isBonusLevel, isBossLevel, layoutIndex, movePlayerBy, newGame, setupLevel, slotPos, step, type Game } from "../lib/galgal-game.ts";

const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const run = (g: Game, sec: number, rnd = seeded()) => { const ev: string[] = []; for (let i = 0; i < sec * 120; i++) ev.push(...step(g, 1 / 120, rnd)); return ev; };
/** מעמיד את כל החייזרים במערך, משאיר רק את מי שעונה לתנאי */
const formOnly = (g: Game, keep: (e: Game["enemies"][number]) => boolean) => {
  for (const e of g.enemies) { const s = slotPos(g, e); e.state = keep(e) ? "form" : "dead"; e.x = s.x; e.y = s.y; }
  g.state = "play";
};

test("משחק חדש: 40 חייזרים, 4 מפקדים עם 2 פגיעות, 3 חיים, נשק רגיל", () => {
  const g = newGame();
  assert.equal(g.enemies.length, 40);
  assert.equal(g.enemies.filter((e) => e.kind === 0 && e.hp === 2).length, 4);
  assert.equal(g.lives, 3);
  assert.equal(g.weapon, "single");
  assert.equal(g.bonus, false);
  assert.equal(g.boss, null);
});

test("מחזור שלבים: קרב, קרב, בונוס, ספינת-אם — והמערך משתנה בין שלבי הקרב", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(isBonusLevel), [false, false, true, false, false, false, true, false]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(isBossLevel), [false, false, false, true, false, false, false, true]);
  assert.deepEqual([1, 2, 5, 6, 9, 10].map(layoutIndex), [0, 1, 2, 3, 0, 1]);
  const counts = new Set([1, 2, 5, 6].map((lv) => { const g = newGame(); g.level = lv; setupLevel(g); return g.enemies.map((e) => `${e.sx},${e.sy}`).join("|"); }));
  assert.equal(counts.size, 4, "ארבעה מערכים שונים");
  for (const layout of LAYOUTS) for (const row of layout) for (const c of row.cols) assert.ok(Math.abs(c) <= 5, "המערך נכנס ברוחב המסך");
});

test("כל הלהקות נכנסות ומגיעות למשבצת שלהן במערך — בכל צורות המערך", () => {
  for (const lv of [1, 2, 5, 6]) {
    const g = newGame(); g.level = lv; setupLevel(g); g.lives = 99;
    const reached = new Set<number>();
    for (let i = 0; i < 120 * 30; i++) { g.player.x = -999; step(g, 1 / 120, () => 0.999); for (const e of g.enemies) if (e.state === "form") reached.add(e.id); }
    assert.equal(reached.size, g.enemies.length, `שלב ${lv}: כולם הגיעו למערך`);
    const placed = g.enemies.filter((e) => e.state === "form");
    for (const e of placed) { const s = slotPos(g, e); assert.ok(e.x > 0 && e.x < W && Math.abs(e.y - s.y) < 0.01); }
  }
});

test("מסלול: along מחזיר נקודות ובסוף null", () => {
  const path = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
  assert.deepEqual(along(path, 5), { x: 5, y: 0 });
  assert.deepEqual(along(path, 15), { x: 10, y: 5 });
  assert.equal(along(path, 25), null);
});

test("אחרי שהמערך מלא מתחילות צלילות", () => {
  const g = newGame();
  let dove = false;
  for (let i = 0; i < 120 * 40 && !dove; i++) { g.player.x = W / 2; dove = step(g, 1 / 120, seeded(9)).includes("dive"); g.lives = 3; if (g.state === "hit") g.state = "play"; }
  assert.ok(dove);
  assert.ok(g.enemies.some((e) => e.state === "dive"));
});

test("מפקד צריך שתי פגיעות, ושווה 150 במערך", () => {
  const g = newGame();
  formOnly(g, (e) => e.kind === 0);
  const boss = g.enemies.find((e) => e.kind === 0)!;
  const shootAt = () => { g.shots = [{ x: boss.x, y: boss.y + 4, vx: 0, vy: -300 }]; return step(g, 1 / 120, () => 0.99); };
  assert.ok(shootAt().includes("armor"));
  assert.ok(shootAt().includes("kill"));
  assert.equal(boss.state, "dead");
  assert.equal(g.score, 150);
});

test("מתפצל שנפגע משחרר שני רסיסים צוללים", () => {
  const g = newGame(); g.level = 2; setupLevel(g);
  formOnly(g, (e) => e.kind === 3 || e.kind === 0);
  const sp = g.enemies.find((e) => e.kind === 3)!;
  g.shots = [{ x: sp.x, y: sp.y + 4, vx: 0, vy: -300 }];
  const ev = step(g, 1 / 120, () => 0.99);
  assert.ok(ev.includes("split"));
  const shards = g.enemies.filter((e) => e.kind === 4);
  assert.equal(shards.length, 2);
  assert.ok(shards.every((e) => e.state === "dive" && e.escape));
});

test("להקה צוללת שהושמדה כולה נותנת בונוס", () => {
  const g = newGame();
  formOnly(g, () => true);
  for (let i = 0; i < 120 * 20 && !g.enemies.some((e) => e.squad); i++) { g.diveClock = 99; step(g, 1 / 120, () => 0.01); g.state = "play"; }
  const squad = g.enemies.filter((e) => e.squad);
  assert.ok(squad.length >= 2, "יצאה להקה עם מלווים");
  run(g, 0.2, () => 0.99);
  const before = g.score;
  let got = false;
  for (const e of squad) { e.hp = 1; g.shots = [{ x: e.x, y: e.y, vx: 0, vy: 0 }]; got = step(g, 1 / 120, () => 0.99).includes("squad") || got; }
  assert.ok(got);
  assert.ok(g.score - before >= 800);
});

test("קפסולות: נשק משתנה לזמן מוגבל, מגן סופג פגיעה, פצצה מנקה", () => {
  const g = newGame();
  formOnly(g, (e) => e.kind === 2);
  // ירי כפול: שתי יריות בכל לחיצה
  g.drops = [{ x: g.player.x, y: PLAYER_Y, type: "double" }];
  assert.ok(step(g, 1 / 120).includes("powerup"));
  assert.equal(g.weapon, "double");
  assert.ok(fire(g)); assert.equal(g.shots.length, 2);
  run(g, 15, () => 0.999); g.lives = 3; g.state = "play";
  assert.equal(g.weapon, "single", "הנשק המיוחד נגמר אחרי הזמן");
  // מניפה: שלוש יריות לכיוונים שונים
  g.shots = []; g.cooldown = 0; g.weapon = "spread"; g.weaponT = 5;
  assert.ok(fire(g)); assert.deepEqual(g.shots.map((s) => Math.sign(s.vx)), [-1, 0, 1]);
  // מגן
  g.shield = true; g.enemyShots = [{ x: g.player.x, y: PLAYER_Y - 2, vx: 0, vy: 100 }];
  const ev = step(g, 1 / 120, () => 0.999);
  assert.ok(ev.includes("shield-break")); assert.equal(g.lives, 3); assert.equal(g.shield, false);
  // פצצה: כל החייזרים שעל המסך נפגעים
  formOnly(g, () => true);
  g.drops = [{ x: g.player.x, y: PLAYER_Y, type: "bomb" }];
  assert.ok(step(g, 1 / 120, () => 0.999).includes("bomb"));
  assert.ok(g.enemies.filter((e) => e.state !== "dead").every((e) => e.kind === 0 && e.hp === 1), "רק מפקדים שרדו, עם פגיעה אחת");
});

test("פגיעה בתותח מורידה חיים ומאפסת נשק; בלי חיים — סוף משחק", () => {
  const g = newGame(); g.state = "play"; g.weapon = "rapid"; g.weaponT = 9;
  for (const e of g.enemies) e.state = "dead";
  g.enemies[0].state = "form";
  g.enemyShots.push({ x: g.player.x, y: PLAYER_Y - 10, vx: 0, vy: 120 });
  assert.ok(run(g, 0.3).includes("player-hit")); assert.equal(g.lives, 2); assert.equal(g.weapon, "single");
  g.lives = 1; g.state = "play"; g.enemyShots.push({ x: g.player.x, y: PLAYER_Y - 10, vx: 0, vy: 120 });
  assert.ok(run(g, 3).includes("over")); assert.equal(g.state, "over");
});

test("שלב בונוס: בלי יריות אויב, ופגיעה מלאה = 10,000", () => {
  const g = newGame(); g.level = 3; setupLevel(g);
  let shots = 0;
  for (let i = 0; i < 120 * 30 && g.state !== "bonus-result"; i++) {
    for (const e of g.enemies) if (e.state === "enter" && e.y > 10) g.shots.push({ x: e.x, y: e.y, vx: 0, vy: -300 });
    if (step(g, 1 / 120).includes("enemy-shot")) shots++;
  }
  assert.equal(shots, 0);
  assert.equal(g.state, "bonus-result");
  assert.equal(g.bonusHits, g.bonusTotal);
  assert.ok(g.score >= 10000);
});

test("ספינת-האם: מגיעה, תוקפת, צריכה הרבה פגיעות, ובסוף השלב נגמר", () => {
  const g = newGame(); g.level = 4; setupLevel(g); g.lives = 99;
  assert.ok(g.boss); assert.equal(g.boss!.hp, bossHp(4));
  const ev = run(g, 12, seeded(4));
  assert.ok(ev.includes("boss-start"));
  assert.ok(ev.includes("enemy-shot"));
  for (const e of g.enemies) e.state = "dead";
  g.state = "play";
  let hits = 0, down = false;
  for (let i = 0; i < 2000 && !down; i++) {
    const b = g.boss!;
    g.shots = [{ x: b.x, y: b.y, vx: 0, vy: 0 }];
    const e2 = step(g, 1 / 120, () => 0.999);
    if (e2.includes("boss-hit")) hits++;
    down = e2.includes("boss-down");
    for (const e of g.enemies) e.state = "dead";
    g.enemyShots = []; if (g.state === "hit") g.state = "play";
  }
  assert.ok(down); assert.equal(hits, bossHp(4) - 1);
  run(g, 0.1); assert.equal(g.state, "cleared");
});

test("התותח לא יוצא מהמסך; לכל היותר שתי יריות בנשק הרגיל", () => {
  const g = newGame(); g.state = "play";
  movePlayerBy(g, -9999); assert.ok(g.player.x > 0);
  movePlayerBy(g, 9999); assert.ok(g.player.x < W);
  assert.ok(fire(g)); g.cooldown = 0; assert.ok(fire(g)); g.cooldown = 0; assert.equal(fire(g), false);
});

test("סימולציה אקראית ארוכה ב-12 שלבים — בלי קריסה, הכל בגבולות", () => {
  for (let k = 0; k < 12; k++) {
    const rnd = seeded(11 + k), g = newGame(); g.level = 1 + k; setupLevel(g);
    for (let i = 0; i < 120 * 90 && g.state !== "over"; i++) {
      if (rnd() < 0.04) g.player.move = ([-1, 0, 1] as const)[Math.floor(rnd() * 3)];
      g.fireHeld = rnd() < 0.85;
      step(g, 1 / 120, rnd);
      for (const e of alive(g)) if (e.state === "form") assert.ok(e.x > 0 && e.x < W && e.y > 0 && e.y < H);
      assert.ok(Number.isFinite(g.score) && g.score >= 0);
      assert.ok(JSON.stringify(g).length < 400000);
    }
  }
});
