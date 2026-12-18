/** בדיקות ל"מערת הזהב": פיזיקה, סולמות/חבלים, מפתחות ודלתות, סכנות — ופותר שמוכיח שאפשר לסיים את הקומה */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as C from "../lib/cave-game.ts";

const run = (g: C.Game, sec: number, x = 0, y = 0) => { const ev: string[] = []; for (let i = 0; i < Math.round(sec * 120); i++) { C.setInput(g, x, y); ev.push(...C.step(g, 1 / 120)); } return ev; };
const place = (g: C.Game, c: number, r: number, col: number, row: number) => { g.room = { c, r }; g.player.x = col * C.T + C.T / 2; g.player.y = row * C.T; g.player.state = "ground"; g.player.minY = g.player.y; g.banner = null; g.invuln = 0; };

test("כל החדרים בכל הקומות 20×22, פתחים צדדיים ומעברי סולם תואמים בין שכנים", () => {
  for (const F of C.FLOORS) for (let r = 0; r < C.GRID_R; r++) for (let c = 0; c < C.GRID_C; c++) {
    const ROOMS = F.rooms;
    const m = ROOMS[r][c].map;
    assert.equal(m.length, C.ROWS, `${r},${c} rows`);
    m.forEach((row, i) => assert.equal(row.length, C.COLS, `${r},${c} row ${i}: "${row}"`));
    const right = ROOMS[r][c + 1]?.map;
    if (right) for (let row = 0; row < C.ROWS; row++) assert.equal(m[row][19] === "#", right[row][0] === "#", `${r},${c}↔${r},${c + 1} row ${row}`);
    else for (let row = 2; row < 20; row++) assert.ok("#".includes(m[row][19]), `קיר ימני ${r},${c}`);
    const below = ROOMS[r + 1]?.[c]?.map;
    for (let col = 0; col < C.COLS; col++) {
      const down = m[21][col] === "H";
      if (down) assert.equal(below?.[0][col], "H", `${F.name}: סולם למטה ${r},${c} col ${col}`);
      if (m[0][col] === "H") assert.equal(ROOMS[r - 1]?.[c]?.map[21][col], "H", `${F.name}: סולם למעלה ${r},${c} col ${col}`);
    }
  }
});

test("הליכה, קפיצה מעל פער ונחיתה", () => {
  const g = C.newGame(); g.enemies.forEach((r) => r.forEach((e) => (e.dead = true))); place(g, 1, 0, 7, 20);
  const x0 = g.player.x; run(g, 0.5, 1); assert.ok(g.player.x > x0 + 30);
  C.pressJump(g); const ev = run(g, 0.05, 1); assert.ok(ev.includes("jump")); assert.equal(g.player.state, "air");
  run(g, 1, 1); assert.equal(g.player.state, "ground"); assert.equal(g.player.y, 20 * C.T);
});

test("סולם: עולים, עומדים בראש הסולם, ויורדים", () => {
  const g = C.newGame(); place(g, 1, 0, 4, 20);
  run(g, 0.05, 0, -1); assert.equal(g.player.state, "climb");
  run(g, 6, 0, -1); assert.equal(g.player.state, "ground"); assert.equal(g.player.y, 5 * C.T, "עומד על ראש הסולם בשורה 5");
  run(g, 0.4, 1); assert.equal(g.player.y, 5 * C.T, "הולך על המדף");
  place(g, 1, 0, 4, 5); run(g, 0.05, 0, 1); assert.equal(g.player.state, "climb");
  run(g, 6, 0, 1); assert.equal(g.player.state, "ground"); assert.equal(g.player.y, 20 * C.T);
});

test("נפילה מגובה רב — מוות; נפילה קצרה — בסדר", () => {
  const g = C.newGame(); g.enemies.forEach((r) => r.forEach((e) => (e.dead = true))); place(g, 0, 0, 3, 7); // מדף החרב בשורה 7
  const fell = run(g, 1.5, -1); // הולכים שמאלה מהקצה ונופלים 13 שורות
  assert.ok(fell.includes("die"), "מוות מנפילה");
  const h = C.newGame(); place(h, 1, 1, 6, 9); run(h, 1.2, 1); // מהמדף (שורה 9) לסולם התחתון — 4 שורות
  assert.notEqual(h.player.state, "dead");
});

test("מפתח צהוב פותח את הדלת הצהובה; בלי מפתח — הדלת חוסמת", () => {
  const g = C.newGame(); place(g, 3, 0, 4, 20);
  run(g, 1.5, 1); assert.ok(g.player.x < 8 * C.T, "הדלת חוסמת");
  g.keys.push("y"); const ev = run(g, 2, 1);
  assert.ok(ev.includes("door")); assert.ok(g.player.x > 9 * C.T); assert.equal(g.keys.length, 0);
});

test("לייזר דולק הורג, כבוי — אפשר לעבור; קוצים ולבה הורגים", () => {
  const g = C.newGame(); place(g, 2, 0, 3, 20);
  while (C.laserOn(g)) C.step(g, 1 / 120);
  while (!C.laserOn(g)) C.step(g, 1 / 120); // תחילת מחזור "דולק"
  g.enemies.forEach((r) => r.forEach((e) => (e.dead = true)));
  const ev = run(g, 1.2, 1); assert.ok(ev.includes("die"), "לייזר");
  const s = C.newGame(); s.enemies.forEach((r) => r.forEach((e) => (e.dead = true))); place(s, 1, 1, 4, 20); assert.ok(run(s, 1, 1).includes("die"), "קוצים");
});

test("רצפה מתפוררת נשברת אחרי עמידה קצרה וחוזרת", () => {
  const g = C.newGame(); g.enemies.forEach((r) => r.forEach((e) => (e.dead = true))); place(g, 2, 1, 6, 20);
  const ev = run(g, 0.8); assert.ok(ev.includes("crumble")); assert.ok(ev.includes("die"), "נופלים ללבה");
  run(g, 4); assert.equal(C.tileAt(g, 6, 20), "c", "חזרה");
});

test("חרב הורגת אויב אחד", () => {
  const g = C.newGame(); g.sword = true; place(g, 1, 0, 12, 20);
  const e = g.enemies[1][0]; e.p = 12; e.dir = 1;
  const ev = run(g, 0.3); assert.ok(ev.includes("kill")); assert.equal(g.sword, false); assert.ok(e.dead);
});

test("מעבר חדר ימינה ושמירה/טעינה", () => {
  const g = C.newGame(); g.enemies.forEach((r) => r.forEach((e) => (e.dead = true))); place(g, 1, 0, 17, 20);
  const ev = run(g, 1.2, 1); assert.ok(ev.includes("room")); assert.deepEqual(g.room, { c: 2, r: 0 });
  const back = C.deserialize(C.serialize(g))!; assert.deepEqual(back.room, g.room); assert.equal(back.tiles[0][6][3], "S");
  assert.equal(C.deserialize("{bad"), null);
});

/* ---------------- פותר: חיפוש ברוחב על המנוע האמיתי ---------------- */
type Act = { x: number; y: number; jump?: boolean; t: number };
const ACTS: Act[] = [
  { x: 1, y: 0, t: 0.12 }, { x: -1, y: 0, t: 0.12 }, { x: 0, y: -1, t: 0.15 }, { x: 0, y: 1, t: 0.15 },
  { x: 1, y: 0, jump: true, t: 0.9 }, { x: -1, y: 0, jump: true, t: 0.9 }, { x: 0, y: 0, jump: true, t: 0.9 },
];
const clone = (g: C.Game): C.Game => C.deserialize(C.serialize(g))!;
function solve(g0: C.Game, goal: (g: C.Game) => boolean, limit = 60000): C.Game | null {
  const key = (g: C.Game) => `${g.room.c},${g.room.r}|${Math.round(g.player.x / 4)}|${Math.round(g.player.y / 4)}|${g.player.state}|${g.keys.join("")}`;
  const seen = new Set([key(g0)]); let q = [g0], n = 0;
  while (q.length && n < limit) {
    const next: C.Game[] = [];
    for (const g of q) for (const a of ACTS) {
      if (++n > limit) break;
      const h = clone(g);
      if (a.jump) C.pressJump(h);
      let dead = false;
      for (let i = 0; i < Math.round(a.t * 120); i++) {
        C.setInput(h, a.x, a.y);
        const ev = C.step(h, 1 / 120);
        if (ev.includes("die")) { dead = true; break; }
        if (a.jump && i > 6 && h.player.state !== "air") break;
      }
      if (dead) continue;
      if (goal(h)) return h;
      const k = key(h);
      if (!seen.has(k)) { seen.add(k); next.push(h); }
    }
    q = next;
  }
  return null;
}

test("פותר: אפשר לעבור את הקומה — מפתח צהוב → דלת צהובה → מפתח אדום → דלת אדומה → גביע הזהב", { timeout: 240000 }, () => {
  let g = C.newGame(); g.invuln = 0;
  g.enemies.forEach((r) => r.forEach((e) => (e.dead = true))); // אויבים ולייזרים תלויי תזמון — בודקים את מבנה החדרים
  g.tiles.forEach((m) => m.forEach((row) => row.forEach((ch, i) => { if (ch === "L") row[i] = "."; })));
  const steps: [string, (h: C.Game) => boolean][] = [
    ["מפתח צהוב", (h) => h.keys.includes("y")],
    ["דלת צהובה", (h) => h.tiles[3][17][8] === "."],
    ["מפתח אדום", (h) => h.keys.includes("r")],
    ["דלת אדומה", (h) => h.tiles[10][17][18] === "."],
    ["גביע", (h) => h.level === 2],
  ];
  for (const [name, goal] of steps) {
    const found = solve(g, goal);
    assert.ok(found, `לא נמצאה דרך אל: ${name}`);
    g = found!;
  }
});

test("פותר: המפתח הכחול, הלפיד והחרב נגישים", { timeout: 240000 }, () => {
  for (const [name, goal] of [["כחול", (h: C.Game) => h.keys.includes("b")], ["לפיד", (h: C.Game) => h.torch], ["חרב", (h: C.Game) => h.sword]] as const) {
    const g = C.newGame(); g.invuln = 0;
    g.enemies.forEach((r) => r.forEach((e) => (e.dead = true)));
    g.tiles.forEach((m) => m.forEach((row) => row.forEach((ch, i) => { if (ch === "L") row[i] = "."; })));
    g.keys.push("y");
    assert.ok(solve(g, goal, 120000), `לא נמצאה דרך אל: ${name}`);
  }
});

test("חגורה נעה דוחפת את החוקר כשהוא עומד עליה", () => {
  const g = C.newGame(2); g.invuln = 0; g.enemies.forEach((r) => r.forEach((e) => (e.dead = true)));
  place(g, 2, 0, 4, 5); // על החגורה ">" בחדר הפתיחה של מערות הקרח
  const x0 = g.player.x; run(g, 0.3); assert.ok(g.player.x > x0 + 10, `נדחף ימינה ${g.player.x - x0}`);
});

test("פותר: קומה 2 (מערות הקרח) עבירה — צהוב → דלת → כחול → דלת → אדום → דלת → גביע", { timeout: 400000 }, () => {
  let g = C.newGame(2); g.invuln = 0;
  g.enemies.forEach((r) => r.forEach((e) => (e.dead = true)));
  g.tiles.forEach((m) => m.forEach((row) => row.forEach((ch, i) => { if (ch === "L") row[i] = "."; })));
  const steps: [string, (h: C.Game) => boolean][] = [
    ["מפתח צהוב", (h) => h.keys.includes("y")],
    ["דלת צהובה", (h) => h.tiles[1][17][18] === "."],
    ["מפתח כחול", (h) => h.keys.includes("b")],
    ["דלת כחולה", (h) => h.tiles[5][17][1] === "."],
    ["מפתח אדום", (h) => h.keys.includes("r")],
    ["דלת אדומה", (h) => h.tiles[9][17][1] === "."],
    ["גביע", (h) => h.level === 3],
  ];
  for (const [name, goal] of steps) {
    const found = solve(g, goal, 120000);
    assert.ok(found, `קומה 2 — לא נמצאה דרך אל: ${name}`);
    g = found!;
  }
});

test("פותר: בקומה 2 הלפיד, החרב והלב נגישים", { timeout: 400000 }, () => {
  for (const [name, goal] of [["לפיד", (h: C.Game) => h.torch], ["חרב", (h: C.Game) => h.sword], ["לב", (h: C.Game) => h.lives > 4]] as const) {
    const g = C.newGame(2); g.invuln = 0;
    g.enemies.forEach((r) => r.forEach((e) => (e.dead = true)));
    g.tiles.forEach((m) => m.forEach((row) => row.forEach((ch, i) => { if (ch === "L") row[i] = "."; })));
    g.keys.push("y", "b");
    assert.ok(solve(g, goal, 150000), `קומה 2 — לא נמצאה דרך אל: ${name}`);
  }
});
