/** בדיקות ל"מערבולת": הקרנה, ירי לעומק, אויבים יוצאים החוצה, זוחלים בשפה, מגן הבוס — ובוט שמתקדם */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as V from "../lib/vortex-game.ts";

const run = (g: V.Game, sec: number, fn?: (g: V.Game) => void) => { const ev: string[] = []; for (let i = 0; i < Math.round(sec * 120); i++) { fn?.(g); ev.push(...V.step(g, 1 / 120)); } return ev; };
const E = (o: Partial<V.Enemy> & { kind: V.Kind }): V.Enemy => ({ id: Math.random(), a: 0, z: 0.5, va: 0, vz: 0, hp: 1, max: 1, t: 0, fireT: 99, dead: false, hitT: 0, ...o });

test("הקרנה: העומק 0 במרכז, 1 בשפה; הפרש זוויות נכון", () => {
  assert.ok(V.proj(0) < 15); assert.ok(Math.abs(V.proj(1) - V.R) < 0.01); assert.ok(V.proj(0.5) < V.proj(0.8));
  assert.ok(Math.abs(V.dAng(0.1, Math.PI * 2 - 0.1) - 0.2) < 1e-9);
});

test("ירייה נוסעת פנימה ופוגעת באויב באותה זווית", () => {
  const g = V.newGame(); g.toSpawn = 0; g.enemies = [E({ kind: "spinner", a: g.player.a, z: 0.5 })]; g.spawnT = 99; g.toSpawn = 1;
  V.setFiring(g, true); const ev = run(g, 0.8); assert.ok(ev.includes("boom")); assert.ok(g.score >= 100);
});

test("גרירה מזיזה את החללית סביב השפה", () => {
  const g = V.newGame(); const a0 = g.player.a; V.movePlayerBy(g, 70); assert.ok(Math.abs(V.dAng(g.player.a, a0) + 0.5) < 1e-9);
});

test("אויב שמגיע לשפה הופך לזוחל ורודף אחרי החללית; מגע מוריד חיים", () => {
  const g = V.newGame(); g.player.invuln = 0; g.spawnT = 99; g.toSpawn = 1;
  g.enemies = [E({ kind: "spinner", a: g.player.a + 0.8, z: 0.99, vz: 0.2 })];
  run(g, 0.1); assert.equal(g.enemies[0].kind, "crawler");
  const ev = run(g, 3); assert.ok(ev.includes("die")); assert.equal(g.lives, 2);
});

test("מגן: סופג פגיעה אחת; שדרוגים D ו-R", () => {
  const g = V.newGame(); g.player.invuln = 0; g.spawnT = 99; g.toSpawn = 1;
  g.pickups.push({ a: g.player.a, z: 0.95, kind: "S" }, { a: g.player.a, z: 0.95, kind: "D" }, { a: g.player.a, z: 0.95, kind: "R" });
  run(g, 0.05); assert.ok(g.player.shield && g.player.double > 0 && g.player.rapid > 0);
  g.ebullets.push({ a: g.player.a, z: 0.97, vz: 0.1 }); const ev = run(g, 0.05);
  assert.ok(ev.includes("shieldhit")); assert.equal(g.lives, 3);
});

test("שומר הליבה: חלק מהיריות נחסמות במגן, אחרות עוברות בפרצות; הריגה → שלב 5", () => {
  const g = V.newGame(); g.stage = 4; g.toSpawn = 0; g.enemies = []; V.setFiring(g, true);
  const ev = run(g, 90, (h) => { h.player.invuln = 1e9; V.movePlayerBy(h, 1.2); });
  assert.ok(ev.includes("boss")); assert.ok(ev.includes("block")); assert.ok(ev.includes("bosskill")); assert.ok(g.stage >= 5, `stage ${g.stage}`);
});

test("בוט שמשחק מתקדם לפחות לשלב 3", () => {
  const g = V.newGame(); V.setFiring(g, true);
  run(g, 240, (h) => {
    if (h.state === "over") return;
    const p = h.player;
    const threat = [...h.ebullets.filter((b) => b.z > 0.8).map((b) => b.a), ...h.enemies.filter((e) => e.z > 0.85 && e.kind !== "boss").map((e) => e.a)].find((a) => Math.abs(V.dAng(a, p.a)) < 0.16);
    if (threat != null) { V.movePlayerBy(h, V.dAng(p.a, threat) > 0 ? -5 : 5); return; }
    const t = h.enemies.filter((e) => !e.dead && e.kind !== "boss").sort((a, b) => b.z - a.z)[0];
    if (t) { const d = V.dAng(t.a, p.a); V.movePlayerBy(h, -Math.max(-4, Math.min(4, d * 140))); }
  });
  assert.ok(g.stage >= 3, `הבוט הגיע לשלב ${g.stage}, ניקוד ${g.score}`);
});

test("שמירה וטעינה", () => { const g = V.newGame(); run(g, 3); const h = V.deserialize(V.serialize(g))!; assert.equal(h.enemies.length, g.enemies.length); assert.equal(V.deserialize(null), null); });

test("רוח בשלב שקוף — היריות עוברות דרכה; כשהיא גלויה — נפגעת", () => {
  const g = V.newGame(); g.spawnT = 99; g.toSpawn = 1;
  const e = E({ kind: "phantom", a: g.player.a, z: 0.6, hp: 1 });
  e.t = (Math.PI / 2 - e.id) / 2.6; // sin = 1 → שקופה
  g.enemies = [e]; assert.ok(V.phased(e));
  g.shots = [{ a: g.player.a, z: 0.61, dmg: 1 }]; V.step(g, 1 / 120); assert.ok(!e.dead);
  e.t = (-Math.PI / 2 - e.id) / 2.6; assert.ok(!V.phased(e));
  g.shots = [{ a: g.player.a, z: 0.61, dmg: 1 }]; V.step(g, 1 / 120); assert.ok(e.dead);
});

test("מקיף יורה צרור של 3 כדורים לעבר החללית", () => {
  const g = V.newGame(); g.spawnT = 99; g.toSpawn = 1; g.enemies = [E({ kind: "orbiter", a: 0, z: 0.55, va: 1.7, fireT: 0.01 })];
  run(g, 0.05); assert.equal(g.ebullets.length, 3);
});

test("שלב בלי פגיעה מזכה בבונוס; השומר משתולל מתחת ל-40%", () => {
  const g = V.newGame(); g.toSpawn = 0; g.enemies = []; const s0 = g.score;
  const ev = run(g, 0.05); assert.ok(ev.includes("flawless")); assert.equal(g.score - s0, 1000);
  const h = V.newGame(); h.stage = 4; h.toSpawn = 0; h.bossUp = true; h.enemies = [E({ kind: "boss", a: 0, z: 0.22, hp: 20, max: 60, fireT: 99 })];
  const ev2 = run(h, 0.05); assert.ok(ev2.includes("rage")); assert.ok(h.rage);
});
