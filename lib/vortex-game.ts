/**
 * "מערבולת" — משחק יריות מקורי בתוך מנהרה תלת-ממדית.
 * החללית נעה סביב שפת המנהרה (גרירה ימינה/שמאלה) ויורה פנימה לעומק; אויבים יוצאים מהליבה
 * ומסתחררים החוצה, חלקם יורים לעבר השפה, ומי שמגיע לשפה זוחל לעבר החללית.
 * בכל שלב רביעי: "שומר הליבה" — מגן מסתובב עם פרצות שרק דרכן אפשר לפגוע בו.
 * עומק z: 0 = הליבה, 1 = השפה. מנוע טהור — נבדק ב-tests/vortex-game.test.mts.
 */

export const W = 400, H = 600;
export const CX = W / 2, CY = 300, R = 182;
export const SAVE_VERSION = 2;
const TAU = Math.PI * 2;
const SHOT_SPEED = 1.9; // יחידות עומק לשנייה
const KEY_SPEED = 2.8; // רדיאנים לשנייה
export const SEGMENTS = 8; // מגן הבוס

export type Kind = "spinner" | "chaser" | "shooter" | "splitter" | "crawler" | "boss" | "orbiter" | "phantom";
export type Enemy = { id: number; kind: Kind; a: number; z: number; va: number; vz: number; hp: number; max: number; t: number; fireT: number; dead: boolean; hitT: number };
export type Shot = { a: number; z: number; dmg: number };
export type EBullet = { a: number; z: number; vz: number };
export type PickKind = "D" | "R" | "S";
export type Pickup = { a: number; z: number; kind: PickKind };
export type Fx = { a: number; z: number; t: number; kind: "boom" | "big" | "spark" | "pick"; color: number };
export type Event = "shot" | "boom" | "bigboom" | "power" | "shield" | "shieldhit" | "die" | "over" | "stage" | "boss" | "bosskill" | "life" | "chain" | "block" | "rage" | "flawless";

export type Game = {
  v: number; t: number; stage: number; score: number; lives: number; nextLife: number;
  state: "play" | "dead" | "warp" | "over"; stateT: number;
  player: { a: number; move: number; shield: boolean; double: number; rapid: number; invuln: number };
  firing: boolean; fireT: number; keys: { l: boolean; r: boolean };
  shots: Shot[]; ebullets: EBullet[]; enemies: Enemy[]; pickups: Pickup[]; fx: Fx[];
  toSpawn: number; spawnT: number; bossUp: boolean; nextId: number;
  chain: number; chainT: number; flight: number; banner: { text: string; until: number } | null; seed: number;
  /** שלב בלי אף פגיעה — בונוס */ flawless: boolean; /** הבוס מתחת ל-40% */ rage: boolean;
};

function rnd(g: Game) { g.seed = (g.seed * 16807) % 2147483647; return g.seed / 2147483647; }
/** הפרש זוויתי מינימלי (-π..π) */
export const dAng = (a: number, b: number) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const isBossStage = (s: number) => s % 4 === 0;
/** רוח: נעלמת ונחשפת לסירוגין — פגיעה רק כשהיא גלויה */
export const phased = (e: Enemy) => e.kind === "phantom" && Math.sin(e.t * 2.6 + e.id) > 0.15;
export const multiplier = (g: Game) => Math.min(8, 1 + Math.floor(g.chain / 5));
/** הקרנה: עומק → רדיוס על המסך (פרספקטיבה) */
export const proj = (z: number) => R * (0.06 + 0.94 * Math.pow(Math.max(0, z), 1.65));
export const toXY = (a: number, z: number) => { const r = proj(z); return { x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r, s: 0.25 + 0.75 * Math.pow(Math.max(0, z), 1.2) }; };

export function newGame(): Game {
  const g: Game = {
    v: SAVE_VERSION, t: 0, stage: 1, score: 0, lives: 3, nextLife: 40000, state: "play", stateT: 0,
    player: { a: Math.PI / 2, move: 0, shield: false, double: 0, rapid: 0, invuln: 2 },
    firing: false, fireT: 0, keys: { l: false, r: false },
    shots: [], ebullets: [], enemies: [], pickups: [], fx: [],
    toSpawn: 0, spawnT: 1.2, bossUp: false, nextId: 1, chain: 0, chainT: 0, flight: 0, banner: null, seed: 777, flawless: true, rage: false,
  };
  startStage(g, 1);
  return g;
}

function startStage(g: Game, s: number) {
  g.stage = s; g.bossUp = false; g.spawnT = 1.4; g.flawless = true; g.rage = false;
  g.toSpawn = isBossStage(s) ? 8 : 14 + s * 3;
  g.banner = { text: isBossStage(s) ? `שלב ${s} · שומר הליבה` : `שלב ${s}`, until: g.t + 1.8 };
}
const speedK = (g: Game) => 1.05 + 0.12 * (g.stage - 1);

function add(g: Game, e: Partial<Enemy> & { kind: Kind }): Enemy {
  const base: Record<Kind, number> = { spinner: 1, chaser: 1, shooter: 3, splitter: 3, crawler: 2, boss: 64, orbiter: 2, phantom: 2 };
  const hp = e.hp ?? Math.round(base[e.kind] * (e.kind === "boss" ? 1 + 0.6 * (g.stage / 4 - 1) : 1 + 0.06 * (g.stage - 1)));
  const en: Enemy = { id: g.nextId++, a: rnd(g) * TAU, z: 0.02, va: 0, vz: 0.13, t: 0, fireT: 1.5 + rnd(g), dead: false, hitT: 0, ...e, hp, max: hp };
  g.enemies.push(en);
  return en;
}

function spawnOne(g: Game) {
  const k = speedK(g), r = rnd(g);
  const pool: Kind[] = g.stage < 2 ? ["spinner", "spinner", "chaser"] : g.stage < 3 ? ["spinner", "chaser", "shooter", "spinner", "orbiter"] : ["spinner", "chaser", "shooter", "splitter", "chaser", "orbiter"];
  if (g.stage >= 5) pool.push("phantom", "phantom");
  const kind = pool[Math.floor(r * pool.length)];
  const dir = rnd(g) < 0.5 ? -1 : 1;
  if (kind === "spinner") add(g, { kind, va: dir * (0.7 + rnd(g) * 0.5), vz: 0.13 * k });
  else if (kind === "chaser") add(g, { kind, vz: 0.15 * k });
  else if (kind === "shooter") add(g, { kind, vz: 0.16 * k, va: dir * 0.3 });
  else if (kind === "orbiter") add(g, { kind, va: dir * 1.7, vz: 0.15 * k, fireT: 2 });
  else if (kind === "phantom") add(g, { kind, va: dir * 0.4, vz: 0.12 * k });
  else add(g, { kind, va: dir * 0.5, vz: 0.1 * k });
}

/* ---------------- קלט ---------------- */
export function movePlayerBy(g: Game, dx: number) { g.player.a = (g.player.a - dx / 140 + TAU) % TAU; g.player.move = dx; }
export function setFiring(g: Game, on: boolean) { g.firing = on; }

/* ---------------- צעד ---------------- */
export function step(g: Game, dt: number): Event[] {
  const ev: Event[] = [];
  if (g.state === "over") return ev;
  g.t += dt; g.flight += dt * (g.state === "warp" ? 2.6 : 0.35);
  if (g.banner && g.banner.until < g.t) g.banner = null;
  g.fx = g.fx.filter((f) => g.t - f.t < 0.9);
  const p = g.player;
  if (g.keys.l !== g.keys.r) { p.a = (p.a + (g.keys.l ? 1 : -1) * KEY_SPEED * dt + TAU) % TAU; }
  if (p.invuln > 0) p.invuln -= dt;
  if (p.double > 0) p.double -= dt;
  if (p.rapid > 0) p.rapid -= dt;
  if (g.chainT > 0) { g.chainT -= dt; if (g.chainT <= 0) g.chain = 0; }

  if (g.state === "dead") {
    g.stateT -= dt;
    if (g.stateT <= 0) { if (g.lives <= 0) { g.state = "over"; ev.push("over"); return ev; } g.state = "play"; p.invuln = 2.2; }
  } else if (g.state === "warp") {
    g.stateT -= dt;
    if (g.stateT <= 0) { g.state = "play"; startStage(g, g.stage + 1); ev.push("stage"); }
  }

  // ירי פנימה
  if (g.state === "play" && g.firing) {
    g.fireT -= dt;
    if (g.fireT <= 0) {
      g.fireT = p.rapid > 0 ? 0.075 : 0.14;
      if (p.double > 0) { g.shots.push({ a: p.a - 0.07, z: 0.97, dmg: 1 }, { a: p.a + 0.07, z: 0.97, dmg: 1 }); }
      else g.shots.push({ a: p.a, z: 0.97, dmg: 1 });
      ev.push("shot");
    }
  } else g.fireT = Math.min(g.fireT, 0);
  for (const s of g.shots) s.z -= SHOT_SPEED * dt * (0.55 + s.z);
  g.shots = g.shots.filter((s) => s.z > 0.05 && s.dmg > 0);

  // שיגור אויבים
  if (g.state === "play") {
    const alive = g.enemies.filter((e) => !e.dead).length;
    if (g.toSpawn > 0) {
      g.spawnT -= dt;
      if (g.spawnT <= 0 && alive < 7 + g.stage) { spawnOne(g); g.toSpawn--; g.spawnT = Math.max(0.45, 1.3 - g.stage * 0.07); }
    } else if (isBossStage(g.stage) && !g.bossUp && alive === 0) {
      g.bossUp = true; add(g, { kind: "boss", a: 0, z: 0.22, vz: 0, va: 0.5 }); ev.push("boss");
      g.banner = { text: "אזהרה · שומר הליבה", until: g.t + 2 };
    } else if (alive === 0) {
      g.state = "warp"; g.stateT = 2.2; g.ebullets = [];
      if (g.flawless) { const bonus = 1000 * g.stage; g.score += bonus; g.banner = { text: `ללא פגע! +${bonus.toLocaleString("he-IL")}`, until: g.t + 2 }; ev.push("flawless"); }
      else g.banner = { text: `שלב ${g.stage} הושלם`, until: g.t + 2 };
    }
  }

  // אויבים
  const k = speedK(g);
  for (const e of g.enemies) {
    if (e.dead) continue;
    e.t += dt; if (e.hitT > 0) e.hitT -= dt;
    if (e.kind === "boss") { const dir = Math.floor(e.t / 5) % 2 ? -1 : 1; e.a = (e.a + dir * e.va * (g.rage ? 1.8 : 1) * dt + TAU) % TAU; }
    else if (e.kind === "crawler") { e.z = 1; const d = dAng(p.a, e.a); e.a += Math.sign(d) * Math.min(Math.abs(d), (e.t > 4 ? 0.62 : 0.42) * k * dt); } // אחרי 4 שניות בשפה — מאיץ
    else {
      if (e.kind === "chaser") { const d = dAng(p.a, e.a); e.a += Math.sign(d) * Math.min(Math.abs(d), 0.75 * k * dt); }
      else e.a += e.va * dt;
      if (e.kind === "shooter" && e.z > 0.55 && e.t < 10) e.z += e.vz * 0.08 * dt; // מרחף ויורה
      else if (e.kind === "orbiter" && e.z > 0.5 && e.t < 9) { /* מקיף במהירות בעומק בינוני */ }
      else e.z += e.vz * dt * (0.6 + e.z);
      if (e.z >= 1) { e.z = 1; e.kind = "crawler"; e.hp = e.max = 1; e.t = 0; } // בשפה: חלש אבל רודף
    }
    e.a = (e.a + TAU) % TAU;
    if ((e.kind === "shooter" || e.kind === "boss" || e.kind === "orbiter" || (e.kind === "spinner" && g.stage >= 2)) && g.state === "play") {
      e.fireT -= dt;
      if (e.fireT <= 0) fire(g, e);
    }
  }
  g.enemies = g.enemies.filter((e) => !e.dead);

  // פגיעות
  for (const s of g.shots) for (const e of g.enemies) {
    if (e.dead || s.dmg <= 0 || e.kind === "boss" || (e.kind === "phantom" && phased(e))) continue; // הבוס — בלולאה הבאה; רוח בשלב שקוף לא נפגעת
    const tol = 0.12 + 0.05 * (1 - e.z);
    if (Math.abs(s.z - e.z) < 0.055 && Math.abs(dAng(s.a, e.a)) < tol) { hit(g, e, s.dmg, ev); s.dmg = 0; }
  }
  // הבוס בליבה מכסה את כל הזוויות; מגן מסתובב — רק דרך פרצה (כל מקטע שני פתוח) אפשר לפגוע
  for (const s of g.shots) if (s.dmg > 0) {
    const b = g.enemies.find((e) => e.kind === "boss" && !e.dead);
    if (b && s.z < b.z + 0.03) {
      const rel = ((s.a - b.a) % TAU + TAU) % TAU, seg = Math.floor((rel / TAU) * SEGMENTS);
      if (seg % 2 === 0) { s.dmg = 0; g.fx.push({ a: s.a, z: s.z, t: g.t, kind: "spark", color: 1 }); ev.push("block"); }
      else { hit(g, b, s.dmg, ev); s.dmg = 0; }
    }
  }

  const boss = g.enemies.find((e) => e.kind === "boss" && !e.dead);
  if (boss && !g.rage && boss.hp < boss.max * 0.4) { g.rage = true; g.banner = { text: "השומר משתולל!", until: g.t + 1.6 }; ev.push("rage"); }

  // כדורי אויב נעים החוצה
  for (const b of g.ebullets) b.z += b.vz * dt * (0.6 + b.z);
  g.ebullets = g.ebullets.filter((b) => b.z < 1.04);

  // שדרוגים נסחפים החוצה
  for (const u of g.pickups) u.z += 0.18 * dt * (0.6 + u.z);
  g.pickups = g.pickups.filter((u) => {
    if (u.z > 1.05) return false;
    if (u.z > 0.92 && Math.abs(dAng(u.a, p.a)) < 0.17 && g.state === "play") {
      if (u.kind === "D") { p.double = 15; ev.push("power"); }
      else if (u.kind === "R") { p.rapid = 10; ev.push("power"); }
      else { p.shield = true; ev.push("shield"); }
      g.score += 500; g.fx.push({ a: u.a, z: u.z, t: g.t, kind: "pick", color: 2 });
      return false;
    }
    return true;
  });

  // פגיעה בשחקן
  if (g.state === "play" && p.invuln <= 0) {
    const hb = g.ebullets.find((b) => b.z > 0.94 && Math.abs(dAng(b.a, p.a)) < 0.075);
    const he = g.enemies.find((e) => e.kind !== "boss" && e.z > 0.95 && Math.abs(dAng(e.a, p.a)) < 0.1);
    if (hb || he) {
      g.flawless = false;
      if (hb) g.ebullets = g.ebullets.filter((b) => b !== hb);
      if (he) { he.dead = true; g.fx.push({ a: he.a, z: he.z, t: g.t, kind: "boom", color: 0 }); }
      if (p.shield) { p.shield = false; p.invuln = 1.5; ev.push("shieldhit"); }
      else { g.lives--; g.state = "dead"; g.stateT = 1.4; g.chain = 0; p.double = 0; p.rapid = 0; g.ebullets = []; g.fx.push({ a: p.a, z: 1, t: g.t, kind: "big", color: 0 }); ev.push("die"); }
    }
  }
  if (g.score >= g.nextLife) { g.nextLife += 40000; g.lives = Math.min(6, g.lives + 1); ev.push("life"); }
  return ev;
}

function fire(g: Game, e: Enemy) {
  const k = speedK(g);
  if (e.kind === "boss") {
    const n = g.rage ? 14 : 10, phase = Math.floor(e.t / 4) % 2;
    if (phase === 0) { for (let i = 0; i < n; i++) g.ebullets.push({ a: e.a + (i / n) * TAU, z: e.z + 0.02, vz: 0.36 * k }); e.fireT = g.rage ? 1.1 : 1.6; }
    else { g.ebullets.push({ a: g.player.a + (rnd(g) - 0.5) * 0.5, z: e.z + 0.02, vz: 0.52 * k }); e.fireT = g.rage ? 0.24 : 0.35; }
  } else if (e.kind === "orbiter") {
    // צרור של 3 כדורים לכיוון החללית
    for (const d of [-0.16, 0, 0.16]) g.ebullets.push({ a: g.player.a + d, z: e.z + 0.02, vz: 0.46 * k });
    e.fireT = Math.max(1.4, 2.6 - g.stage * 0.1);
  } else { g.ebullets.push({ a: e.a, z: e.z + 0.02, vz: 0.5 * k }); e.fireT = e.kind === "spinner" ? 3.5 + rnd(g) * 2 : Math.max(0.9, 2.2 - g.stage * 0.1); }
}

function hit(g: Game, e: Enemy, d: number, ev: Event[]) {
  e.hp -= d; e.hitT = 0.08;
  if (e.hp > 0) return;
  e.dead = true;
  const base: Record<Kind, number> = { spinner: 100, chaser: 150, shooter: 300, splitter: 250, crawler: 200, boss: 8000, orbiter: 280, phantom: 350 };
  g.chain++; g.chainT = 1.5; g.score += base[e.kind] * multiplier(g);
  if (g.chain % 5 === 0) ev.push("chain");
  const big = e.kind === "boss";
  g.fx.push({ a: e.a, z: e.z, t: g.t, kind: big ? "big" : "boom", color: e.kind === "shooter" ? 2 : e.kind === "splitter" ? 1 : 0 });
  ev.push(big ? "bigboom" : "boom");
  if (big) { ev.push("bosskill"); g.ebullets = []; g.pickups.push({ a: g.player.a, z: 0.5, kind: "D" }); }
  if (e.kind === "splitter") for (const s of [-1, 1]) add(g, { kind: "spinner", a: e.a + s * 0.2, z: e.z, va: s * 0.9, vz: 0.14 * speedK(g), hp: 1 });
  const chance = e.kind === "shooter" || e.kind === "splitter" || e.kind === "orbiter" || e.kind === "phantom" ? 0.3 : 0.05;
  if (!big && rnd(g) < chance) { const r = rnd(g); g.pickups.push({ a: e.a, z: e.z, kind: r < 0.45 ? "D" : r < 0.8 ? "R" : "S" }); }
}

export function serialize(g: Game): string { return JSON.stringify(g); }
export function deserialize(s: string | null): Game | null {
  if (!s) return null;
  try { const o = JSON.parse(s); return o?.v === SAVE_VERSION && Array.isArray(o.enemies) ? (o as Game) : null; } catch { return null; }
}
