/** בדיקות ל"סערת ניאון": ירי, פגיעות, שדרוגים, מוות, שלבים ובוס — ובוט שמשחק ומתקדם */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as N from "../lib/neon-game.ts";

const run = (g: N.Game, sec: number, fn?: (g: N.Game) => void) => { const ev: string[] = []; for (let i = 0; i < Math.round(sec * 120); i++) { fn?.(g); ev.push(...N.step(g, 1 / 120)); } return ev; };

test("ירי רק כשהאצבע על המסך; היריות עולות למעלה", () => {
  const g = N.newGame();
  run(g, 0.5); assert.equal(g.shots.length, 0);
  N.setFiring(g, true); const ev = run(g, 0.5);
  assert.ok(ev.includes("shot")); assert.ok(g.shots.length > 0); assert.ok(g.shots.every((s) => s.vy < 0));
});

test("תזוזה בגרירה ובמקלדת, בתוך גבולות המסך", () => {
  const g = N.newGame(); N.movePlayerBy(g, 999); assert.equal(g.player.x, N.W - 24);
  g.keys.l = true; run(g, 0.5); assert.ok(g.player.x < N.W - 100);
});

test("פגיעה הורגת אויב ומוסיפה ניקוד; רצף מעלה מכפיל", () => {
  const g = N.newGame(); g.enemies = []; g.waveT = 99;
  for (let i = 0; i < 6; i++) g.enemies.push({ id: 900 + i, kind: "drone", x: N.W / 2, y: 300 - i * 30, vx: 0, vy: 0, hp: 1, max: 1, t: 5, fireT: 99, a: 0, b: 0, wave: 0, enter: 0, hitT: 0, dead: false });
  N.setFiring(g, true); const ev = run(g, 1.2);
  assert.ok(ev.filter((e) => e === "boom").length >= 6); assert.ok(g.score > 300); assert.ok(N.multiplier(g) >= 2);
});

test("שדרוג P מגביר נשק, S נותן מגן שסופג פגיעה, L לייזר", () => {
  const g = N.newGame(); g.player.invuln = 0;
  g.pickups.push({ x: g.player.x, y: N.PLAYER_Y - 5, kind: "P", t: 0 }); run(g, 0.1); assert.equal(g.player.power, 2);
  g.pickups.push({ x: g.player.x, y: N.PLAYER_Y - 5, kind: "S", t: 0 }); run(g, 0.1); assert.equal(g.player.shield, true);
  g.enemies = []; g.waveT = 99; g.ebullets.push({ x: g.player.x, y: N.PLAYER_Y, vx: 0, vy: 0, r: 5 });
  const ev = run(g, 0.05); assert.ok(ev.includes("shieldhit")); assert.equal(g.player.shield, false); assert.equal(g.lives, 3);
  g.pickups.push({ x: g.player.x, y: N.PLAYER_Y - 5, kind: "L", t: 0 }); run(g, 0.1); assert.ok(g.player.laser > 5);
});

test("פגיעה בלי מגן מורידה חיים; שלוש — סוף משחק", () => {
  const g = N.newGame(); g.enemies = []; g.waveT = 99;
  for (let k = 0; k < 3; k++) { g.player.invuln = 0; g.state = "play"; g.ebullets.push({ x: g.player.x, y: N.PLAYER_Y, vx: 0, vy: 0, r: 5 }); run(g, 2); }
  assert.equal(g.lives, 0); assert.equal(g.state, "over");
});

test("שלב 3 מסתיים בבוס מוגן בתרמילים; הריגתו מעבירה לשלב 4", () => {
  const g = N.newGame(); g.stage = 3; g.wave = g.waves; g.enemies = []; g.player.invuln = 1e9; N.setFiring(g, true);
  const ev = run(g, 60, (h) => { h.player.invuln = 1e9; const b = h.enemies.find((e) => e.kind === "pod" && !e.dead) ?? h.enemies.find((e) => e.kind === "boss" && !e.dead); if (b) N.movePlayerBy(h, (b.x - h.player.x) * 0.2); });
  assert.ok(ev.includes("boss")); assert.ok(ev.includes("bosskill")); assert.ok(g.stage >= 4, `stage ${g.stage}`);
});

test("בוט שמשחק (מתחמק ויורה) מתקדם לפחות לשלב 3", () => {
  const g = N.newGame(); N.setFiring(g, true);
  run(g, 240, (h) => {
    if (h.state === "over") return;
    const p = h.player;
    const danger = h.ebullets.filter((b) => b.y > N.PLAYER_Y - 90 && b.y < N.PLAYER_Y + 10 && Math.abs(b.x - p.x) < 26);
    if (danger.length) { const d = danger[0]; N.movePlayerBy(h, (p.x >= d.x ? 1 : -1) * 4); return; }
    const t = h.enemies.filter((e) => !e.dead).sort((a, b) => b.y - a.y)[0];
    if (t) N.movePlayerBy(h, Math.max(-3, Math.min(3, t.x - p.x)));
  });
  assert.ok(g.stage >= 3, `הבוט הגיע לשלב ${g.stage}, ניקוד ${g.score}`);
});

test("שמירה וטעינה", () => {
  const g = N.newGame(); run(g, 2); const h = N.deserialize(N.serialize(g))!;
  assert.equal(h.stage, g.stage); assert.equal(h.enemies.length, g.enemies.length); assert.equal(N.deserialize("x"), null);
});

const En = (g: N.Game, o: Partial<N.Enemy> & { kind: N.EnemyKind }): N.Enemy => ({ id: 800 + g.enemies.length, x: 200, y: 100, vx: 0, vy: 0, hp: 1, max: 1, t: 0, fireT: 99, a: 0, b: 100, wave: 0, enter: 0, hitT: 0, dead: false, ...o });

test("צייד עוקב אחרי השחקן, ננעל ואז צולל ישר למטה", () => {
  const g = N.newGame(); g.stage = 2; g.waveT = 99; g.player.x = 300;
  g.enemies = [En(g, { kind: "seeker", x: 100, y: 100, vy: 120, b: 100, hp: 2, max: 2 })];
  const ev = run(g, 2.2); const e = g.enemies[0];
  assert.ok(ev.includes("lock")); assert.equal(e.a, 1); assert.ok(e.x > 220, `x=${e.x}`); assert.ok(e.vy > 300);
});

test("מוקש שמתפוצץ מפזר 8 כדורים לכל הכיוונים", () => {
  const g = N.newGame(); g.waveT = 99; g.enemies = [En(g, { kind: "mine", x: N.W / 2, y: 300, hp: 1 })];
  N.setFiring(g, true); run(g, 0.6);
  assert.ok(g.ebullets.length >= 8); assert.ok(g.ebullets.some((b) => b.vy < 0) && g.ebullets.some((b) => b.vy > 0));
});

test("שלב בלי פגיעה מזכה בבונוס; פגיעה מבטלת אותו", () => {
  const g = N.newGame(); g.wave = g.waves; g.enemies = []; const s0 = g.score;
  const ev = run(g, 0.1); assert.ok(ev.includes("flawless")); assert.equal(g.score - s0, 1000);
  const h = N.newGame(); h.player.invuln = 0; h.waveT = 99; h.enemies = []; h.ebullets = [{ x: h.player.x, y: N.PLAYER_Y, vx: 0, vy: 0, r: 5 }];
  run(h, 0.05); assert.equal(h.flawless, false);
});

test("הבוס משתולל מתחת ל-40% חיים", () => {
  const g = N.newGame(); g.stage = 3; g.wave = g.waves; g.waveT = 99;
  g.enemies = [En(g, { kind: "boss", x: 200, y: 130, hp: 100, max: 100, t: 5 })];
  g.enemies[0].hp = 39; const ev = run(g, 0.05); assert.ok(ev.includes("rage")); assert.ok(g.rage);
});
