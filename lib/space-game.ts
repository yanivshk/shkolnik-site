/**
 * "פלישת חלל" — משחק יריות מקורי בסגנון ארקייד של שנות ה-80:
 * שורות של חייזרים צועדות יחד ויורדות, תותח בתחתית, מחסות שנשחקות וחללית בונוס.
 * מחזור של 4 שלבים: שני שלבי פלישה (מבנה וחוקים מתחלפים) → "מטר חלליות" (בונוס, לא יורים) → ספינת-אם (בוס עם קרן לייזר).
 * משלב 2 חייזרים מתנתקים וצוללים, משלב 3 פצצות זיגזג ומשלב 5 פצצות מהירות.
 * קפסולות שדרוג: ירי כפול, לייזר חודר, ירי מהיר, תיקון מחסות, מגן.
 * הדמויות, הצורות והחוקים המדויקים מקוריים. מנוע טהור — בלי DOM — כדי שאפשר יהיה לבדוק אותו.
 */

export const W = 224;
export const H = 248;
export const COLS = 8;
export const ROWS = 5;
const CELL_W = 20;
const CELL_H = 16;
export const ALIEN_W = 12;
export const ALIEN_H = 8;
export const PLAYER_Y = H - 22;
export const PLAYER_W = 15;
const PLAYER_SPEED = 95; // יחידות לשנייה (מקלדת)
const SHOT_SPEED = 240;
const BOMB_SPEED = 78;
export const SHIELD_Y = H - 52;
export const SHIELD_CELL = 2;
export const SHIELD_COLS = 11;
export const SHIELD_ROWS = 8;
export const SAVE_VERSION = 2;
export const WEAPON_TIME = 15;
export const BOSS_W = 40, BOSS_H = 18, BOSS_Y = 34;

/** צורת מחסה מקורית: קשת עם פתח מקומר למטה */
const SHIELD_SHAPE = [
  "..#######..",
  ".#########.",
  "###########",
  "###########",
  "###########",
  "####...####",
  "###.....###",
  "###.....###",
];

export type AlienKind = 0 | 1 | 2; // 0 — למעלה (30), 1 — באמצע (20), 2 — למטה (10)
export type Alien = { r: number; c: number; kind: AlienKind; alive: boolean; hp: number };
export type Shot = { x: number; y: number; vx: number; vy: number; pierce: number };
export type Bomb = { x: number; y: number; wiggle: number; type?: "normal" | "zig" | "fast"; vx?: number; x0?: number };
export type Ufo = { x: number; dir: 1 | -1; value: number } | null;
export type Blast = { x: number; y: number; until: number; text?: string; big?: boolean };
export type Power = "double" | "laser" | "rapid" | "repair" | "shield";
export type Weapon = "single" | "double" | "laser" | "rapid";
export type Drop = { x: number; y: number; type: Power };
/** חייזר שהתנתק מהמערך וצולל לעבר התותח */
export type Diver = { x: number; y: number; kind: AlienKind; x0: number; t: number; dropped: boolean };
/** בשלב "מטר חלליות": חללית שעוברת במסלול קבוע לפי זמן */
export type Raider = { pattern: number; t0: number; side: 1 | -1; lane: number; x: number; y: number; state: "wait" | "fly" | "gone" | "dead" };
export type Boss = { x: number; hp: number; max: number; dir: 1 | -1; attackT: number; attack: number; flash: number; y: number; dropped: boolean };
export type Beam = { x: number; t: number }; // t<0.9 — טעינה (אזהרה), 0.9..1.35 — קרן פעילה
export type StageKind = "normal" | "bonus" | "boss";
export type Event =
  | "shoot" | "hit" | "armor" | "ufo-hit" | "player-hit" | "step" | "level" | "ufo" | "extra-life" | "over"
  | "powerup" | "shield-break" | "dive" | "bonus-start" | "bonus-end" | "perfect" | "boss-start" | "boss-hit" | "boss-down" | "beam-charge" | "beam";

export type Game = {
  v: number;
  level: number;
  stage: StageKind;
  theme: number; // אינדקס ב-THEMES
  total: number;
  score: number;
  lives: number;
  t: number;
  state: "ready" | "play" | "hit" | "cleared" | "bonus-result" | "over";
  stateT: number;
  player: { x: number; move: number };
  aliens: Alien[];
  fx: number; fy: number;
  dir: 1 | -1;
  stepClock: number;
  frame: 0 | 1;
  shots: Shot[]; cooldown: number;
  bombs: Bomb[];
  bombClock: number;
  ufo: Ufo;
  ufoClock: number;
  shields: boolean[][][];
  blasts: Blast[];
  extraGiven: number;
  fireHeld: boolean;
  weapon: Weapon; weaponT: number; shield: boolean;
  drops: Drop[]; killsSinceDrop: number;
  divers: Diver[]; diveClock: number;
  raiders: Raider[]; bonusHits: number;
  boss: Boss | null; beam: Beam | null;
};

/**
 * שלבי הפלישה מתחלפים במבנה ובחוקים:
 * קלאסי · "חץ" (השורה העליונה משוריינת) · "גל" (המערך מתנדנד והפצצות מהירות) · "יהלום" (שורה משוריינת וחלליות בונוס תכופות).
 */
export const THEMES = [
  { name: "קלאסי", mask: ["########", "########", "########", "########", "########"], armorRow: -1, wave: false, bombSpeed: 1, ufoEvery: 18 },
  { name: "מבנה חץ", mask: ["##....##", "###..###", "########", ".######.", "..####.."], armorRow: 0, wave: false, bombSpeed: 1.1, ufoEvery: 16 },
  { name: "גל", mask: ["########", "########", "########", "########", "########"], armorRow: -1, wave: true, bombSpeed: 1.25, ufoEvery: 16 },
  { name: "יהלום", mask: ["...##...", "..####..", ".######.", "########", ".######."], armorRow: 2, wave: false, bombSpeed: 1.15, ufoEvery: 9 },
];
const BOSS_MASK = ["........", "........", "........", ".######.", "########"];
export const stageOf = (level: number): StageKind => (level % 4 === 3 ? "bonus" : level % 4 === 0 ? "boss" : "normal");
/** עולם (צבעים ומבנה): 1 → 0, 2 → 1, 5 → 2, 6 → 3, 9 → 0; שלבי בונוס ובוס לוקחים את העולם של השלב שלפניהם */
export const themeOf = (level: number) => (Math.floor((level - 1) / 4) * 2 + Math.min(1, (level - 1) % 4)) % THEMES.length;
export const bossHp = (level: number) => 30 + level * 2;

export const shieldX = (i: number) => Math.round(((i + 1) * W) / 5 - (SHIELD_COLS * SHIELD_CELL) / 2);
export const alienPoints = (k: AlienKind) => [30, 20, 10][k];
export const alienX = (g: Game, a: Alien) => 16 + g.fx + a.c * CELL_W;
export const alienY = (g: Game, a: Alien) => 34 + g.fy + a.r * CELL_H + (THEMES[g.theme ?? 0].wave && g.stage === "normal" ? Math.round(Math.sin(g.t * 3 + a.c * 0.9) * 3) : 0);

export function newGame(): Game {
  const g = { v: SAVE_VERSION, level: 1, score: 0, lives: 3, extraGiven: 0, weapon: "single", weaponT: 0, shield: false } as Game;
  setupLevel(g);
  return g;
}

/* ---------------- מטר חלליות: מסלולים לפי זמן ---------------- */
const RAID_DUR = 5.2;
export function raiderPos(r: Raider, t: number): { x: number; y: number } | null {
  const k = (t - r.t0) / RAID_DUR;
  if (k < 0 || k > 1) return null;
  const s = r.side, lx = (u: number) => (s > 0 ? u : W - u);
  switch (r.pattern) {
    case 0: return { x: lx(-14 + k * (W + 28)), y: 30 + r.lane * 12 + Math.sin(k * Math.PI * 3) * 12 }; // גל לרוחב
    case 1: return { x: lx(-14 + k * (W + 28)), y: 30 + r.lane * 6 + Math.sin(k * Math.PI) * 110 }; // צלילה ועלייה
    case 2: { const a = k * Math.PI * 2.4; return { x: W / 2 + s * Math.cos(a) * (70 - r.lane * 6) * (1 - k * 0.3), y: -12 + k * 60 + Math.sin(a) * 46 }; } // ספירלה
    default: return { x: lx(W / 2 + Math.sin(k * Math.PI * 2) * 80), y: -14 + k * (SHIELD_Y + 10) * (k < 0.5 ? 1 : 2 - 2 * k) * 1.6 }; // "יו-יו"
  }
}

export function setupLevel(g: Game) {
  g.stage = stageOf(g.level);
  g.theme = themeOf(g.level);
  const th = THEMES[g.theme];
  const mask = g.stage === "boss" ? BOSS_MASK : g.stage === "bonus" ? BOSS_MASK.map(() => "........") : th.mask;
  g.aliens = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) g.aliens.push({ r, c, kind: (r === 0 ? 0 : r < 3 ? 1 : 2) as AlienKind, alive: mask[r][c] === "#", hp: g.stage === "normal" && r === th.armorRow ? 2 : 1 });
  g.total = aliveCount(g);
  g.fx = 0;
  g.fy = Math.min(5, g.level - 1) * 6;
  g.dir = 1; g.stepClock = 0; g.frame = 0;
  g.shields = Array.from({ length: 4 }, () => SHIELD_SHAPE.map((row) => [...row].map((ch) => ch === "#")));
  g.ufo = null; g.ufoClock = 0;
  g.drops = []; g.killsSinceDrop = 0;
  g.divers = []; g.diveClock = 0;
  g.bonusHits = 0;
  // מטר חלליות: 5 להקות של 6, כל להקה במסלול אחר, ובכל סבב מהיר יותר
  g.raiders = [];
  if (g.stage === "bonus") {
    for (let w = 0; w < 5; w++) for (let i = 0; i < 6; i++) g.raiders.push({ pattern: (w + Math.floor(g.level / 4)) % 4, t0: 1 + w * 4.2 + i * 0.32, side: w % 2 ? -1 : 1, lane: i % 3, x: -40, y: -40, state: "wait" });
  }
  g.boss = g.stage === "boss" ? { x: W / 2, y: -20, hp: bossHp(g.level), max: bossHp(g.level), dir: 1, attackT: 2.5, attack: 0, flash: 0, dropped: false } : null;
  g.beam = null;
  resetRound(g);
}

function resetRound(g: Game) {
  g.player = { x: W / 2, move: 0 };
  g.shots = []; g.cooldown = 0;
  g.bombs = []; g.bombClock = 0;
  g.blasts = [];
  g.t = 0;
  g.state = "ready"; g.stateT = 0;
  g.fireHeld = false;
}

export const aliveCount = (g: Game) => g.aliens.reduce((n, a) => n + (a.alive ? 1 : 0), 0);

export function stepInterval(g: Game) {
  const left = aliveCount(g) / (g.total || ROWS * COLS);
  return Math.max(0.05, (0.08 + 0.62 * left) * Math.max(0.6, 1 - (g.level - 1) * 0.07));
}

export function movePlayerBy(g: Game, dx: number) {
  g.player.x = Math.max(PLAYER_W / 2 + 3, Math.min(W - PLAYER_W / 2 - 3, g.player.x + dx));
}

/** ירי לפי הנשק: רגיל (ירייה אחת), כפול (שתיים במקביל), לייזר (חודר עד 3 חייזרים), מהיר (עד 3 יריות) */
export function fire(g: Game): boolean {
  if (g.state !== "play" || g.cooldown > 0) return false;
  const x = g.player.x, y = PLAYER_Y - 6, w = g.weapon;
  if (w === "single") { if (g.shots.length) return false; g.shots.push({ x, y, vx: 0, vy: -SHOT_SPEED, pierce: 0 }); }
  else if (w === "double") { if (g.shots.length) return false; g.shots.push({ x: x - 5, y: y + 2, vx: 0, vy: -SHOT_SPEED, pierce: 0 }, { x: x + 5, y: y + 2, vx: 0, vy: -SHOT_SPEED, pierce: 0 }); }
  else if (w === "laser") { if (g.shots.length) return false; g.shots.push({ x, y, vx: 0, vy: -SHOT_SPEED * 1.5, pierce: 3 }); }
  else { if (g.shots.length >= 3) return false; g.shots.push({ x, y, vx: 0, vy: -SHOT_SPEED * 1.35, pierce: 0 }); g.cooldown = 0.13; }
  return true;
}

/** פגיעה במחסה: מוחקים תא ועוד כמה שכנים — "שחיקה" */
function hitShield(g: Game, x: number, y: number, fromAbove: boolean, rnd: () => number): boolean {
  if (y < SHIELD_Y || y >= SHIELD_Y + SHIELD_ROWS * SHIELD_CELL) return false;
  for (let i = 0; i < 4; i++) {
    const sx = shieldX(i);
    const c = Math.floor((x - sx) / SHIELD_CELL), r = Math.floor((y - SHIELD_Y) / SHIELD_CELL);
    if (c < 0 || c >= SHIELD_COLS || r < 0 || r >= SHIELD_ROWS) continue;
    if (!g.shields[i][r][c]) continue;
    const s = g.shields[i];
    s[r][c] = false;
    const dr = fromAbove ? 1 : -1;
    for (const [rr, cc] of [[r + dr, c], [r, c - 1], [r, c + 1], [r + dr, c + (rnd() < 0.5 ? -1 : 1)]]) {
      if (rr >= 0 && rr < SHIELD_ROWS && cc >= 0 && cc < SHIELD_COLS && rnd() < 0.7) s[rr][cc] = false;
    }
    return true;
  }
  return false;
}

const POWERS: Power[] = ["double", "laser", "rapid", "repair", "shield", "double", "rapid", "shield"];
function drop(g: Game, x: number, y: number, rnd: () => number, type?: Power) {
  if (g.drops.length) return;
  g.drops.push({ x, y, type: type ?? POWERS[Math.floor(rnd() * POWERS.length)] });
}
function countKill(g: Game, x: number, y: number, rnd: () => number) {
  if (++g.killsSinceDrop >= 14) { g.killsSinceDrop = 0; drop(g, x, y, rnd); }
}

/** פגיעה בתותח (או במגן). מחזיר true אם התותח נפגע באמת */
function hurtPlayer(g: Game, ev: Event[]): boolean {
  if (g.shield) { g.shield = false; g.blasts.push({ x: g.player.x, y: PLAYER_Y, until: g.t + 0.5, big: true }); ev.push("shield-break"); return false; }
  g.lives--; g.state = "hit"; g.stateT = 0;
  g.weapon = "single"; g.weaponT = 0;
  g.blasts.push({ x: g.player.x, y: PLAYER_Y, until: g.t + 1.4 });
  ev.push("player-hit");
  return true;
}

function addBomb(g: Game, x: number, y: number, rnd: () => number, vx = 0) {
  const r = rnd();
  const type = g.level >= 5 && r < 0.25 ? "fast" : g.level >= 3 && r < 0.55 ? "zig" : "normal";
  g.bombs.push({ x, y, wiggle: rnd() * 6, type, vx, x0: x });
}

/* ---------------- ספינת-האם ---------------- */
function stepBoss(g: Game, dt: number, rnd: () => number, ev: Event[]) {
  const b = g.boss!;
  b.flash = Math.max(0, b.flash - dt);
  if (b.y < BOSS_Y) { const was = b.y; b.y = Math.min(BOSS_Y, b.y + 26 * dt); if (was < 0 && b.y >= 0) ev.push("boss-start"); return; }
  const angry = b.hp < b.max / 2;
  b.x += b.dir * (28 + g.level * 1.5) * (angry ? 1.5 : 1) * dt;
  if (b.x > W - BOSS_W / 2 - 4) { b.x = W - BOSS_W / 2 - 4; b.dir = -1; }
  if (b.x < BOSS_W / 2 + 4) { b.x = BOSS_W / 2 + 4; b.dir = 1; }
  if (g.beam) return; // בזמן הקרן — לא תוקפת בדרכים אחרות
  b.attackT -= dt;
  if (b.attackT > 0) return;
  b.attackT = Math.max(0.9, 2 - g.level * 0.05) * (angry ? 0.7 : 1);
  const a = b.attack++ % 3;
  if (a === 0) { const n = angry ? 5 : 3; for (let i = 0; i < n; i++) addBomb(g, b.x, b.y + BOSS_H / 2, () => 0.99, (i - (n - 1) / 2) * 26); }
  else if (a === 1) { g.beam = { x: Math.max(8, Math.min(W - 8, g.player.x)), t: 0 }; ev.push("beam-charge"); }
  else { for (const dx of [-12, 12]) addBomb(g, b.x + dx, b.y + BOSS_H / 2, rnd, Math.max(-40, Math.min(40, (g.player.x - b.x - dx) * 0.4))); }
}
function stepBeam(g: Game, dt: number, ev: Event[]) {
  const bm = g.beam!;
  const was = bm.t;
  bm.t += dt;
  if (was < 0.9 && bm.t >= 0.9) ev.push("beam");
  if (bm.t >= 0.9 && bm.t < 1.35) {
    // הקרן שורפת את המחסות שבעמודה שלה
    for (let i = 0; i < 4; i++) for (let r = 0; r < SHIELD_ROWS; r++) for (let c = 0; c < SHIELD_COLS; c++) {
      const cx = shieldX(i) + c * SHIELD_CELL + 1;
      if (Math.abs(cx - bm.x) < 4) g.shields[i][r][c] = false;
    }
    if (g.state === "play" && Math.abs(g.player.x - bm.x) < 6 + PLAYER_W / 2 - 3) { if (!hurtPlayer(g, ev)) bm.t = 1.35; }
  }
  if (bm.t >= 1.35) g.beam = null;
}

/* ---------------- צעד ---------------- */
export function step(g: Game, dt: number, rnd: () => number = Math.random): Event[] {
  const ev: Event[] = [];
  g.stateT += dt;
  g.blasts = g.blasts.filter((b) => b.until > g.t);
  if (g.state === "over") return ev;
  if (g.state === "ready") { if (g.stateT > 1.6) { g.state = "play"; g.stateT = 0; if (g.stage === "bonus") ev.push("bonus-start"); } return ev; }
  if (g.state === "hit") {
    g.t += dt;
    if (g.stateT > 1.6) {
      if (g.lives <= 0) { g.state = "over"; g.stateT = 0; ev.push("over"); }
      else { g.shots = []; g.bombs = []; g.divers = []; g.beam = null; g.state = "play"; g.stateT = 0; g.player.x = W / 2; }
    }
    return ev;
  }
  if (g.state === "cleared") { if (g.stateT > 1.8) { g.level++; setupLevel(g); } return ev; }
  if (g.state === "bonus-result") { if (g.stateT > 3) { g.level++; setupLevel(g); } return ev; }

  g.t += dt;
  const p = g.player;
  if (p.move) movePlayerBy(g, p.move * PLAYER_SPEED * dt);
  g.cooldown = Math.max(0, g.cooldown - dt);
  if (g.fireHeld && fire(g)) ev.push("shoot");
  if (g.weapon !== "single") { g.weaponT -= dt; if (g.weaponT <= 0) { g.weapon = "single"; g.weaponT = 0; } }

  // צעידת המערך
  const anyAlive = g.aliens.some((a) => a.alive);
  g.stepClock += dt;
  const iv = stepInterval(g);
  if (anyAlive && g.stepClock >= iv) {
    g.stepClock -= iv;
    g.frame = g.frame ? 0 : 1;
    const alive = g.aliens.filter((a) => a.alive);
    const minX = Math.min(...alive.map((a) => alienX(g, a)));
    const maxX = Math.max(...alive.map((a) => alienX(g, a) + ALIEN_W));
    if ((g.dir > 0 && maxX + 3 > W - 4) || (g.dir < 0 && minX - 3 < 4)) { g.fy += 6; g.dir = g.dir > 0 ? -1 : 1; }
    else g.fx += 3 * g.dir;
    ev.push("step");
    for (const a of alive) {
      const ay = alienY(g, a);
      if (ay + ALIEN_H >= SHIELD_Y) for (let x = alienX(g, a); x < alienX(g, a) + ALIEN_W; x += SHIELD_CELL) for (let y = ay; y < ay + ALIEN_H; y += SHIELD_CELL) hitShield(g, x, y, true, () => 0);
    }
    if (alive.some((a) => alienY(g, a) + ALIEN_H >= PLAYER_Y - 4)) { g.lives = 0; g.shield = false; g.state = "hit"; g.stateT = 0; g.blasts.push({ x: p.x, y: PLAYER_Y, until: g.t + 1.4 }); ev.push("player-hit"); return ev; }
  } else if (!anyAlive) g.stepClock = 0;

  if (g.boss && g.boss.hp > 0) stepBoss(g, dt, rnd, ev);
  if (g.beam) stepBeam(g, dt, ev);
  if (g.state !== "play") return ev;

  // חייזרים צוללים (משלב 2, בשלבי פלישה)
  if (g.stage === "normal" && g.level >= 2) {
    g.diveClock += dt;
    const every = Math.max(2.2, 7 - g.level * 0.45);
    if (g.diveClock > every && g.divers.length < Math.min(3, 1 + Math.floor(g.level / 4))) {
      g.diveClock = 0;
      const bottoms = new Map<number, Alien>();
      for (const a of g.aliens) if (a.alive && (!bottoms.get(a.c) || bottoms.get(a.c)!.r < a.r)) bottoms.set(a.c, a);
      const list = [...bottoms.values()];
      if (list.length > 2) {
        const a = list[Math.floor(rnd() * list.length)];
        a.alive = false;
        const x = alienX(g, a) + ALIEN_W / 2;
        g.divers.push({ x, y: alienY(g, a) + ALIEN_H / 2, kind: a.kind, x0: x, t: 0, dropped: false });
        ev.push("dive");
      }
    }
  }
  for (const d of g.divers) {
    d.t += dt;
    d.y += (62 + g.level * 3) * dt;
    d.x0 += Math.sign(p.x - d.x0) * Math.min(Math.abs(p.x - d.x0), 26 * dt); // מתכוונן לעבר התותח
    d.x = Math.max(8, Math.min(W - 8, d.x0 + Math.sin(d.t * 4) * 16));
    if (!d.dropped && d.y > 90) { d.dropped = true; addBomb(g, d.x, d.y + 4, rnd); }
    if (Math.abs(d.x - p.x) < 10 && Math.abs(d.y - PLAYER_Y) < 8) { d.y = H + 20; g.blasts.push({ x: d.x, y: d.y, until: g.t + 0.3 }); if (hurtPlayer(g, ev)) return ev; }
  }
  g.divers = g.divers.filter((d) => d.y < H + 8);

  // מטר חלליות
  for (const r of g.raiders) {
    if (r.state === "dead" || r.state === "gone") continue;
    const pos = raiderPos(r, g.t);
    if (!pos) { if (g.t > r.t0) r.state = "gone"; continue; }
    r.state = "fly"; r.x = pos.x; r.y = pos.y;
  }

  // יריות השחקן
  for (const s of g.shots) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.y < 12) { s.y = -100; continue; }
    if (hitShield(g, s.x, s.y, false, rnd)) { s.y = -100; continue; }
    // ספינת-האם
    const b = g.boss;
    if (b && b.hp > 0 && b.y >= BOSS_Y - 4 && Math.abs(s.x - b.x) < BOSS_W / 2 && Math.abs(s.y - b.y) < BOSS_H / 2) {
      s.y = -100; b.hp--; b.flash = 0.08;
      if (!b.dropped && b.hp <= b.max / 2) { b.dropped = true; drop(g, b.x, b.y + 10, rnd, rnd() < 0.5 ? "shield" : "repair"); }
      if (b.hp <= 0) {
        const pts = 2500 + g.level * 200; g.score += pts; g.beam = null;
        for (let i = 0; i < 6; i++) g.blasts.push({ x: b.x + (i - 2.5) * 7, y: b.y + (i % 2 ? -4 : 4), until: g.t + 0.8 + i * 0.12, big: true });
        g.blasts.push({ x: b.x, y: b.y - 14, until: g.t + 1.6, text: pts.toLocaleString("en-US") });
        ev.push("boss-down");
      } else ev.push("boss-hit");
      continue;
    }
    for (const a of g.aliens) {
      if (!a.alive) continue;
      const ax = alienX(g, a), ay = alienY(g, a);
      if (s.x >= ax - 1 && s.x <= ax + ALIEN_W + 1 && s.y >= ay && s.y <= ay + ALIEN_H) {
        if (s.pierce > 0) s.pierce--; else s.y = -100;
        if ((a.hp ?? 1) > 1) { a.hp--; ev.push("armor"); if (s.y > 0) s.y = ay - 1; break; }
        a.alive = false;
        g.score += alienPoints(a.kind) * (a.r === THEMES[g.theme ?? 0].armorRow && g.stage === "normal" ? 2 : 1);
        g.blasts.push({ x: ax + ALIEN_W / 2, y: ay + ALIEN_H / 2, until: g.t + 0.25 });
        ev.push("hit");
        countKill(g, ax + ALIEN_W / 2, ay, rnd);
        if (s.y > 0) s.y = ay - 1; // לייזר ממשיך מעל החייזר
        break;
      }
    }
    if (s.y < 0) continue;
    for (const d of g.divers) if (Math.abs(d.x - s.x) < 8 && Math.abs(d.y - s.y) < 6) {
      const pts = alienPoints(d.kind) * 3; g.score += pts;
      g.blasts.push({ x: d.x, y: d.y, until: g.t + 0.3 }, { x: d.x, y: d.y - 8, until: g.t + 0.8, text: String(pts) });
      d.y = H + 20; s.y = s.pierce > 0 ? s.y : -100; ev.push("hit"); countKill(g, d.x, d.y, rnd);
      break;
    }
    if (s.y < 0) continue;
    for (const r of g.raiders) if (r.state === "fly" && Math.abs(r.x - s.x) < 8 && Math.abs(r.y - s.y) < 6) {
      r.state = "dead"; g.bonusHits++; g.score += 100;
      g.blasts.push({ x: r.x, y: r.y, until: g.t + 0.3 });
      if (s.pierce > 0) s.pierce--; else s.y = -100;
      ev.push("hit"); break;
    }
    if (s.y < 0) continue;
    if (g.ufo && s.y < 30 && s.y > 16 && Math.abs(s.x - g.ufo.x) < 10) {
      g.score += g.ufo.value;
      g.blasts.push({ x: g.ufo.x, y: 22, until: g.t + 1, text: String(g.ufo.value) });
      drop(g, g.ufo.x, 26, rnd);
      g.ufo = null; s.y = -100; ev.push("ufo-hit");
      continue;
    }
    for (const bm of g.bombs) if (Math.abs(bm.x - s.x) < 3 && Math.abs(bm.y - s.y) < 5) { bm.y = H + 10; s.y = -100; break; }
  }
  g.shots = g.shots.filter((s) => s.y > 0);

  // פצצות החייזרים
  if (g.stage !== "bonus") {
    g.bombClock += dt;
    const bombEvery = Math.max(0.45, 1.5 - (g.level - 1) * 0.12);
    const maxBombs = Math.min(5, 2 + Math.floor((g.level - 1) / 2));
    if (g.bombClock >= bombEvery && g.bombs.length < maxBombs && anyAlive) {
      g.bombClock = 0;
      const bottoms = new Map<number, Alien>();
      for (const a of g.aliens) if (a.alive && (!bottoms.get(a.c) || bottoms.get(a.c)!.r < a.r)) bottoms.set(a.c, a);
      const list = [...bottoms.values()];
      const pick = rnd() < 0.5 ? list.reduce((b, a) => (Math.abs(alienX(g, a) + ALIEN_W / 2 - p.x) < Math.abs(alienX(g, b) + ALIEN_W / 2 - p.x) ? a : b)) : list[Math.floor(rnd() * list.length)];
      if (pick) addBomb(g, alienX(g, pick) + ALIEN_W / 2, alienY(g, pick) + ALIEN_H, rnd);
    }
  }
  for (const b of g.bombs) {
    const sp = BOMB_SPEED * (g.stage === "normal" ? THEMES[g.theme ?? 0].bombSpeed : 1.15) * (b.type === "fast" ? 1.6 : 1);
    b.y += sp * dt;
    if (b.vx) { b.x0 = (b.x0 ?? b.x) + b.vx * dt; }
    b.x = b.type === "zig" ? (b.x0 ?? b.x) + Math.sin(b.y * 0.12 + b.wiggle) * 7 : (b.x0 ?? b.x);
    if (hitShield(g, b.x, b.y + 3, true, rnd)) b.y = H + 10;
    else if (g.state === "play" && b.y + 3 >= PLAYER_Y - 3 && b.y <= PLAYER_Y + 5 && Math.abs(b.x - p.x) <= PLAYER_W / 2) {
      b.y = H + 10;
      if (hurtPlayer(g, ev)) { g.bombs = []; return ev; }
    }
  }
  g.bombs = g.bombs.filter((b) => b.y < H - 6 && b.x > -10 && b.x < W + 10);

  // קפסולות
  for (const d of g.drops) d.y += 40 * dt;
  const got = g.drops.find((d) => Math.abs(d.x - p.x) < 11 && Math.abs(d.y - PLAYER_Y) < 8);
  if (got) {
    g.drops = [];
    g.score += 50;
    if (got.type === "shield") g.shield = true;
    else if (got.type === "repair") g.shields = Array.from({ length: 4 }, () => SHIELD_SHAPE.map((row) => [...row].map((ch) => ch === "#")));
    else { g.weapon = got.type; g.weaponT = WEAPON_TIME; g.shots = []; }
    ev.push("powerup");
  }
  g.drops = g.drops.filter((d) => d.y < H - 4);

  // חללית בונוס (רק בשלבי פלישה)
  if (g.stage === "normal") {
    g.ufoClock += dt;
    if (!g.ufo && g.ufoClock > THEMES[g.theme ?? 0].ufoEvery && aliveCount(g) > 6) {
      g.ufoClock = 0;
      const dir = rnd() < 0.5 ? 1 : -1;
      g.ufo = { x: dir > 0 ? -12 : W + 12, dir, value: [50, 100, 150, 300][Math.floor(rnd() * 4)] };
      ev.push("ufo");
    }
  }
  if (g.ufo) { g.ufo.x += g.ufo.dir * 38 * dt; if (g.ufo.x < -16 || g.ufo.x > W + 16) g.ufo = null; }

  if (g.score >= 1500 + g.extraGiven * 5000) { g.extraGiven++; g.lives++; ev.push("extra-life"); }

  // סוף שלב
  const done = g.stage === "bonus"
    ? g.raiders.every((r) => r.state === "dead" || r.state === "gone")
    : aliveCount(g) === 0 && g.divers.length === 0 && (!g.boss || g.boss.hp <= 0);
  if (g.state === "play" && done) {
    g.stateT = 0; g.shots = []; g.bombs = []; g.ufo = null; g.drops = []; g.beam = null;
    if (g.stage === "bonus") {
      const perfect = g.bonusHits === g.raiders.length;
      if (perfect) g.score += 5000;
      g.state = "bonus-result"; ev.push(perfect ? "perfect" : "bonus-end");
    } else { g.state = "cleared"; ev.push("level"); }
  }
  return ev;
}
