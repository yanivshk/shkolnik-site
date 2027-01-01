/**
 * "סערת ניאון" — משחק יריות מקורי בגלילה אנכית מעל עיר ניאון.
 * שליטה: גרירה ימינה/שמאלה מזיזה את החללית; כל עוד האצבע על המסך — יורים.
 * גלים של אויבים גאומטריים (מזל"טים, חצים, צריחים, מתפצלים), שדרוגי נשק (פיזור, לייזר, מגן),
 * מכפיל רצף פגיעות, ובוס "ליבה" בכל שלב שלישי. מנוע טהור — בלי DOM — נבדק ב-tests/neon-game.test.mts.
 */

export const W = 400, H = 600;
export const PLAYER_Y = 528;
export const SAVE_VERSION = 2;
const FIRE_EVERY = 0.1;
const KEY_SPEED = 280;

export type EnemyKind = "drone" | "dart" | "turret" | "splitter" | "mini" | "boss" | "pod" | "seeker" | "mine";
export type Enemy = {
  id: number; kind: EnemyKind; x: number; y: number; vx: number; vy: number; hp: number; max: number;
  t: number; fireT: number; a: number; b: number; wave: number; enter: number; hitT: number; dead: boolean;
};
export type Shot = { x: number; y: number; vx: number; vy: number; dmg: number };
export type EBullet = { x: number; y: number; vx: number; vy: number; r: number };
export type PickKind = "P" | "S" | "L";
export type Pickup = { x: number; y: number; kind: PickKind; t: number };
export type Fx = { x: number; y: number; t: number; kind: "boom" | "big" | "spark" | "pick"; color: number };
export type Event = "shot" | "boom" | "bigboom" | "hit" | "power" | "shield" | "shieldhit" | "laser" | "die" | "over" | "stage" | "boss" | "bosskill" | "life" | "chain" | "rage" | "flawless" | "lock";

export type Game = {
  v: number; t: number; stage: number; score: number; lives: number; nextLife: number;
  state: "play" | "dead" | "clear" | "over"; stateT: number;
  player: { x: number; tilt: number; power: number; shield: boolean; laser: number; invuln: number; move: number };
  firing: boolean; fireT: number; keys: { l: boolean; r: boolean };
  shots: Shot[]; ebullets: EBullet[]; enemies: Enemy[]; pickups: Pickup[]; fx: Fx[];
  wave: number; waves: number; waveT: number; bossUp: boolean; nextId: number;
  chain: number; chainT: number; scroll: number; banner: { text: string; until: number } | null;
  seed: number;
  /** שלב בלי אף פגיעה (כולל במגן) — בונוס בסוף השלב */ flawless: boolean;
  /** הבוס ירד מתחת ל-40% ומשתולל */ rage: boolean;
};

/** פסאודו-אקראי דטרמיניסטי (לשמירה/טעינה ובדיקות) */
function rnd(g: Game) { g.seed = (g.seed * 16807) % 2147483647; return g.seed / 2147483647; }

export const isBossStage = (s: number) => s % 3 === 0;
export const multiplier = (g: Game) => Math.min(5, 1 + Math.floor(g.chain / 6));

export function newGame(): Game {
  const g: Game = {
    v: SAVE_VERSION, t: 0, stage: 1, score: 0, lives: 3, nextLife: 30000,
    state: "play", stateT: 0,
    player: { x: W / 2, tilt: 0, power: 1, shield: false, laser: 0, invuln: 2, move: 0 },
    firing: false, fireT: 0, keys: { l: false, r: false },
    shots: [], ebullets: [], enemies: [], pickups: [], fx: [],
    wave: 0, waves: 0, waveT: 1.2, bossUp: false, nextId: 1, flawless: true, rage: false,
    chain: 0, chainT: 0, scroll: 0, banner: { text: "שלב 1", until: 1.8 }, seed: 12345,
  };
  startStage(g, 1);
  return g;
}

function startStage(g: Game, s: number) {
  g.stage = s; g.wave = 0; g.waves = 5 + Math.floor(s / 2); g.waveT = 1.4; g.bossUp = false; g.flawless = true; g.rage = false;
  g.banner = { text: isBossStage(s) ? `שלב ${s} · בוס` : `שלב ${s}`, until: g.t + 1.8 };
}

const speedK = (g: Game) => 1.06 + 0.13 * (g.stage - 1);

function add(g: Game, e: Partial<Enemy> & { kind: EnemyKind; x: number; y: number }): Enemy {
  const base: Record<EnemyKind, number> = { drone: 1, dart: 1, turret: 6, splitter: 4, mini: 1, boss: 150, pod: 24, seeker: 2, mine: 3 };
  const hp = e.hp ?? Math.round(base[e.kind] * (e.kind === "boss" ? 1 + 0.5 * (g.stage / 3 - 1) : 1 + 0.08 * (g.stage - 1)));
  const en: Enemy = { id: g.nextId++, vx: 0, vy: 0, t: 0, fireT: 1 + rnd(g) * 1.5, a: 0, b: 0, wave: g.wave, enter: 0, hitT: 0, dead: false, ...e, hp, max: hp };
  g.enemies.push(en);
  return en;
}

/** גל חדש — תבנית לפי מספר הגל והשלב */
function spawnWave(g: Game) {
  const w = g.wave, k = speedK(g);
  const kinds = ["line", "v", "side", "splitter", "turret", "line", "v", "side"];
  if (g.stage >= 2) kinds.push("seekers", "seekers");
  if (g.stage >= 3) kinds.push("mines");
  const pat = kinds[(w * 3 + g.stage) % kinds.length];
  // משלב 4: לפעמים זוג "ציידים" מצטרף לגל — אין רגע שקט
  if (g.stage >= 4 && pat !== "seekers" && rnd(g) < 0.35) for (const sx of [0.25, 0.75]) add(g, { kind: "seeker", x: W * sx, y: -40, vy: 120, b: 110 + rnd(g) * 60 });
  if (pat === "seekers") {
    for (let i = 0; i < 3; i++) add(g, { kind: "seeker", x: 80 + i * 120, y: -40 - i * 70, vy: 120, b: 90 + rnd(g) * 80 });
    return;
  }
  if (pat === "mines") {
    for (let i = 0; i < 4; i++) add(g, { kind: "mine", x: 60 + i * 93 + (rnd(g) - 0.5) * 30, y: -30 - i * 50, vy: 42 * k, a: rnd(g) * 6 });
    return;
  }
  if (pat === "line") {
    for (let i = 0; i < 6; i++) add(g, { kind: "drone", x: 70 + i * 52, y: -30 - i * 26, vy: 70 * k, a: rnd(g) * 6, b: 30 + rnd(g) * 20 });
  } else if (pat === "v") {
    for (let i = 0; i < 7; i++) { const off = i - 3; add(g, { kind: "dart", x: W / 2 + off * 38, y: -40 - Math.abs(off) * 26, vy: 90 * k, a: 0 }); }
  } else if (pat === "side") {
    const left = rnd(g) < 0.5;
    for (let i = 0; i < 6; i++) add(g, { kind: "drone", x: left ? -30 - i * 40 : W + 30 + i * 40, y: 80 + (i % 2) * 30, vx: (left ? 1 : -1) * 110 * k, vy: 18 * k, a: 0, b: 0 });
  } else if (pat === "splitter") {
    for (let i = 0; i < 3; i++) add(g, { kind: "splitter", x: 100 + i * 100, y: -40 - i * 40, vy: 55 * k, a: rnd(g) * 6 });
  } else {
    const n = 2 + (g.stage > 3 ? 1 : 0);
    for (let i = 0; i < n; i++) add(g, { kind: "turret", x: (W / (n + 1)) * (i + 1), y: -40, vy: 60, b: 120 + rnd(g) * 70 });
  }
}

function spawnBoss(g: Game) {
  g.bossUp = true;
  const b = add(g, { kind: "boss", x: W / 2, y: -90, vy: 60 });
  add(g, { kind: "pod", x: W / 2 - 70, y: -80, a: -70, b: b.id });
  add(g, { kind: "pod", x: W / 2 + 70, y: -80, a: 70, b: b.id });
  g.banner = { text: "אזהרה · ליבת אויב", until: g.t + 2 };
}

/* ---------------- קלט ---------------- */
export function movePlayerBy(g: Game, dx: number) {
  const p = g.player;
  p.x = Math.max(24, Math.min(W - 24, p.x + dx));
  p.move = dx;
}
export function setFiring(g: Game, on: boolean) { g.firing = on; }

/* ---------------- צעד ---------------- */
export function step(g: Game, dt: number): Event[] {
  const ev: Event[] = [];
  if (g.state === "over") return ev;
  g.t += dt; g.scroll += dt * (60 + 8 * g.stage);
  if (g.banner && g.banner.until < g.t) g.banner = null;
  g.fx = g.fx.filter((f) => g.t - f.t < 0.9);
  const p = g.player;

  // תזוזה במקלדת + הטיה
  if (g.keys.l !== g.keys.r) movePlayerBy(g, (g.keys.r ? 1 : -1) * KEY_SPEED * dt);
  p.tilt += (Math.max(-1, Math.min(1, p.move / (KEY_SPEED * dt + 0.001))) - p.tilt) * Math.min(1, dt * 10);
  p.move = 0;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.laser > 0) p.laser -= dt;
  if (g.chainT > 0) { g.chainT -= dt; if (g.chainT <= 0) g.chain = 0; }

  if (g.state === "dead") {
    g.stateT -= dt;
    if (g.stateT <= 0) {
      if (g.lives <= 0) { g.state = "over"; ev.push("over"); return ev; }
      g.state = "play"; p.x = W / 2; p.invuln = 2.2;
    }
  } else if (g.state === "clear") {
    g.stateT -= dt;
    if (g.stateT <= 0) { g.state = "play"; startStage(g, g.stage + 1); ev.push("stage"); }
  }

  // ירי
  if (g.state === "play" && g.firing) {
    g.fireT -= dt;
    if (p.laser > 0) {
      // לייזר רציף: נזק לכל מי שבעמודה
      for (const e of g.enemies) if (!e.dead && Math.abs(e.x - p.x) < 14 + radius(e) && e.y < PLAYER_Y) damage(g, e, 34 * dt, ev);
      if (g.fireT <= 0) { g.fireT = 0.25; ev.push("laser"); }
    } else if (g.fireT <= 0) {
      g.fireT = p.power >= 4 ? FIRE_EVERY * 0.8 : FIRE_EVERY;
      const y = PLAYER_Y - 18, v = -620;
      const add2 = (dx: number, ang: number) => g.shots.push({ x: p.x + dx, y, vx: Math.sin(ang) * -v, vy: Math.cos(ang) * v, dmg: 1 });
      add2(-6, 0); add2(6, 0);
      if (p.power >= 2) { add2(-10, -0.12); add2(10, 0.12); }
      if (p.power >= 3) { add2(-12, -0.26); add2(12, 0.26); }
      ev.push("shot");
    }
  } else g.fireT = Math.min(g.fireT, 0);

  // יריות שחקן
  for (const s of g.shots) { s.x += s.vx * dt; s.y += s.vy * dt; }
  g.shots = g.shots.filter((s) => s.y > -20 && s.x > -20 && s.x < W + 20 && s.dmg > 0);

  // גלים ובוס
  if (g.state === "play") {
    const alive = g.enemies.filter((e) => !e.dead).length;
    if (g.wave < g.waves) {
      g.waveT -= dt;
      if (g.waveT <= 0 || (alive === 0 && g.waveT < 5)) { spawnWave(g); g.wave++; g.waveT = Math.max(4.5, 8 - g.stage * 0.3); }
    } else if (isBossStage(g.stage) && !g.bossUp && alive === 0) { spawnBoss(g); ev.push("boss"); }
    else if (alive === 0 && (!isBossStage(g.stage) || g.bossUp)) {
      g.state = "clear"; g.stateT = 2.2; g.ebullets = [];
      if (g.flawless) { const bonus = 1000 * g.stage; g.score += bonus; g.banner = { text: `ללא פגע! +${bonus.toLocaleString("he-IL")}`, until: g.t + 2 }; ev.push("flawless"); }
      else g.banner = { text: `שלב ${g.stage} הושלם`, until: g.t + 2 };
    }
  }

  // אויבים
  const k = speedK(g);
  for (const e of g.enemies) {
    if (e.dead) continue;
    e.t += dt; if (e.hitT > 0) e.hitT -= dt;
    if (e.kind === "drone") {
      if (e.vx) { e.x += e.vx * dt; e.y += e.vy * dt + Math.sin(e.t * 3) * 0.6; }
      else { e.y += e.vy * dt; e.x += Math.cos(e.t * 2 + e.a) * e.b * dt; }
    } else if (e.kind === "dart") {
      if (e.y < 180 || e.a) { e.y += e.vy * dt; if (e.y > 180 && !e.a) { e.a = 1; const dx = p.x - e.x; e.vx = Math.max(-160, Math.min(160, dx * 1.2)); e.vy = 230 * k; } e.x += e.vx * dt; }
    } else if (e.kind === "turret") {
      if (e.y < e.b && e.t < 9) e.y += e.vy * dt; else if (e.t > 9) e.y += 80 * dt;
    } else if (e.kind === "splitter" || e.kind === "mini") {
      e.y += e.vy * dt; e.x += Math.sin(e.t * 2.4 + e.a) * 60 * dt + e.vx * dt;
    } else if (e.kind === "seeker") {
      // ננעל על השחקן: מרחף, עוקב אחרי ה-x, מסמן קו — ואז צולל ישר למטה
      if (!e.a) {
        if (e.y < e.b) e.y += e.vy * dt;
        e.x += Math.max(-150, Math.min(150, (p.x - e.x) * 2.2)) * dt;
        if (e.t > Math.max(1.1, 1.9 - g.stage * 0.06) && e.y >= e.b - 1) { e.a = 1; e.vy = 360 * k; ev.push("lock"); }
      } else e.y += e.vy * dt;
    } else if (e.kind === "mine") {
      e.y += e.vy * dt; e.x += Math.sin(e.t * 1.3 + e.a) * 28 * dt;
    } else if (e.kind === "boss") {
      if (e.y < 130) e.y += e.vy * dt; else e.x = W / 2 + Math.sin(e.t * (g.rage ? 1.1 : 0.6)) * (g.rage ? 120 : 90);
    } else if (e.kind === "pod") {
      const boss = g.enemies.find((b) => b.id === e.b && !b.dead);
      if (!boss) { e.dead = true; continue; }
      e.x = boss.x + e.a + Math.sin(e.t * 2) * 6; e.y = boss.y + 24 + Math.cos(e.t * 2) * 6;
    }
    // ירי אויבים
    if ((e.kind === "turret" || e.kind === "boss" || e.kind === "pod" || e.kind === "drone") && e.y > 20 && g.state === "play") {
      e.fireT -= dt;
      if (e.fireT <= 0) enemyFire(g, e);
    }
    if (e.y > H + 60 || (e.t > 3 && (e.x < -60 || e.x > W + 60))) e.dead = true; // יצא מהמסך (לא נחשב כהרג)
  }
  g.enemies = g.enemies.filter((e) => !e.dead); // ניקוי

  // פגיעות יריות באויבים
  for (const s of g.shots) for (const e of g.enemies) {
    if (e.dead || s.dmg <= 0) continue;
    if (Math.abs(s.x - e.x) < radius(e) && Math.abs(s.y - e.y) < radius(e) + 6) {
      if (e.kind === "boss" && g.enemies.some((q) => q.kind === "pod" && !q.dead)) { s.dmg = 0; g.fx.push({ x: s.x, y: s.y, t: g.t, kind: "spark", color: 1 }); continue; } // הבוס מוגן כל עוד התרמילים חיים
      damage(g, e, s.dmg, ev); s.dmg = 0;
    }
  }

  // הבוס משתולל מתחת ל-40%
  const boss = g.enemies.find((e) => e.kind === "boss" && !e.dead);
  if (boss && !g.rage && boss.hp < boss.max * 0.4) { g.rage = true; boss.fireT = 0.6; g.banner = { text: "הליבה משתוללת!", until: g.t + 1.6 }; ev.push("rage"); }

  // כדורי אויב
  for (const b of g.ebullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
  g.ebullets = g.ebullets.filter((b) => b.y < H + 20 && b.y > -30 && b.x > -30 && b.x < W + 30);

  // שדרוגים
  for (const u of g.pickups) { u.t += dt; u.y += 70 * dt; u.x += Math.sin(u.t * 3) * 20 * dt; }
  g.pickups = g.pickups.filter((u) => {
    if (u.y > H + 20) return false;
    if (g.state === "play" && Math.abs(u.x - p.x) < 22 && Math.abs(u.y - PLAYER_Y) < 24) {
      if (u.kind === "P") { p.power = Math.min(4, p.power + 1); ev.push("power"); }
      else if (u.kind === "S") { p.shield = true; ev.push("shield"); }
      else { p.laser = 6; ev.push("power"); }
      g.score += 500; g.fx.push({ x: u.x, y: u.y, t: g.t, kind: "pick", color: 2 });
      return false;
    }
    return true;
  });

  // פגיעה בשחקן
  if (g.state === "play" && p.invuln <= 0) {
    const hitB = g.ebullets.find((b) => Math.hypot(b.x - p.x, b.y - PLAYER_Y) < b.r + 5);
    const hitE = g.enemies.find((e) => !e.dead && e.kind !== "boss" && Math.abs(e.x - p.x) < radius(e) * 0.7 + 8 && Math.abs(e.y - PLAYER_Y) < radius(e) * 0.7 + 10);
    if (hitB || hitE) {
      g.flawless = false;
      if (hitB) g.ebullets = g.ebullets.filter((b) => b !== hitB);
      if (hitE && hitE.kind !== "pod") kill(g, hitE, ev, false);
      if (p.shield) { p.shield = false; p.invuln = 1.5; ev.push("shieldhit"); }
      else {
        g.lives--; g.state = "dead"; g.stateT = 1.4; p.power = Math.max(1, p.power - 1); p.laser = 0; g.chain = 0;
        g.fx.push({ x: p.x, y: PLAYER_Y, t: g.t, kind: "big", color: 0 }); g.ebullets = []; ev.push("die");
      }
    }
  }

  if (g.score >= g.nextLife) { g.nextLife += 30000; g.lives = Math.min(6, g.lives + 1); ev.push("life"); }
  return ev;
}

export const radius = (e: Enemy) => ({ drone: 13, dart: 12, turret: 17, splitter: 16, mini: 9, boss: 46, pod: 16, seeker: 12, mine: 14 })[e.kind];

function enemyFire(g: Game, e: Enemy) {
  const p = g.player, k = speedK(g), sp = 165 * Math.min(1.9, k);
  const aim = (spread = 0, speed = sp) => { const a = Math.atan2(PLAYER_Y - e.y, p.x - e.x) + spread; g.ebullets.push({ x: e.x, y: e.y + 10, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 5 }); };
  if (e.kind === "drone") { if (rnd(g) < (g.stage < 2 ? 0.22 : 0.4)) aim(); e.fireT = 2.4 + rnd(g) * 2; }
  else if (e.kind === "turret") { aim(-0.14); aim(0); aim(0.14); e.fireT = Math.max(1, 2.1 - g.stage * 0.09); }
  else if (e.kind === "pod") { aim(0, sp * 1.1); e.fireT = 1.3; }
  else if (e.kind === "boss") {
    const phase = Math.floor(e.t / (g.rage ? 3.5 : 5)) % 3;
    if (phase === 0) { const n = g.rage ? 16 : 12; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + e.t; g.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp * 0.8, vy: Math.sin(a) * sp * 0.8, r: 6 }); } e.fireT = 1.4; }
    else if (phase === 1) { aim(-0.2); aim(-0.07); aim(0.07); aim(0.2); e.fireT = 0.9; }
    else { for (let i = 0; i < 3; i++) { const a = e.t * 3 + (i * Math.PI * 2) / 3; g.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp * 0.9, vy: Math.abs(Math.sin(a)) * sp * 0.9 + 40, r: 5 }); } e.fireT = 0.16; }
    if (g.rage) e.fireT *= 0.72;
  }
}

function damage(g: Game, e: Enemy, d: number, ev: Event[]) {
  e.hp -= d; e.hitT = 0.08;
  if (e.hp <= 0) kill(g, e, ev, true);
}

function kill(g: Game, e: Enemy, ev: Event[], byPlayer: boolean) {
  if (e.dead) return;
  e.dead = true;
  const base: Record<EnemyKind, number> = { drone: 50, dart: 75, turret: 200, splitter: 150, mini: 40, boss: 5000, pod: 750, seeker: 120, mine: 100 };
  if (byPlayer) {
    g.chain++; g.chainT = 1.4;
    g.score += base[e.kind] * multiplier(g);
    if (g.chain % 5 === 0) ev.push("chain");
  }
  const big = e.kind === "boss";
  g.fx.push({ x: e.x, y: e.y, t: g.t, kind: big ? "big" : "boom", color: e.kind === "turret" || e.kind === "pod" ? 2 : e.kind === "splitter" ? 1 : 0 });
  ev.push(big ? "bigboom" : "boom");
  if (e.kind === "mine") { const sp = 115 * Math.min(1.6, speedK(g)); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + e.t; g.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 5 }); } }
  if (e.kind === "splitter") for (const s of [-1, 1]) add(g, { kind: "mini", x: e.x + s * 10, y: e.y, vx: s * 60, vy: 90 * speedK(g), a: s });
  if (big) { ev.push("bosskill"); g.ebullets = []; for (const q of g.enemies) if (!q.dead && q.kind === "pod") q.dead = true; g.pickups.push({ x: e.x, y: e.y, kind: "P", t: 0 }); }
  // שדרוג: צריחים ומתפצלים מפילים יותר
  const chance = e.kind === "turret" || e.kind === "splitter" || e.kind === "pod" ? 0.35 : e.kind === "mine" || e.kind === "seeker" ? 0.12 : 0.05;
  if (byPlayer && !big && rnd(g) < chance) {
    const r = rnd(g), kind: PickKind = r < 0.55 ? "P" : r < 0.8 ? "S" : "L";
    g.pickups.push({ x: e.x, y: e.y, kind, t: 0 });
  }
}

/* ---------------- שמירה ---------------- */
export function serialize(g: Game): string { return JSON.stringify(g); }
export function deserialize(s: string | null): Game | null {
  if (!s) return null;
  try { const o = JSON.parse(s); return o?.v === SAVE_VERSION && Array.isArray(o.enemies) ? (o as Game) : null; } catch { return null; }
}
