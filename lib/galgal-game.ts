/**
 * "גאלגאל" — משחק יריות מקורי בסגנון ארקייד של שנות ה-80:
 * להקות חייזרים נכנסות במסלולים מתעקלים, נעמדות במערך (שצורתו משתנה בכל שלב) וצוללות לעבר התותח.
 * מחזור של 4 שלבים: שני שלבי קרב → שלב בונוס (לא יורים) → שלב ספינת-אם (בוס עם מד חיים).
 * חייזרים מיוחדים: מפקד (2 פגיעות, צולל עם מלווים), מתפצל (נפגע → שני רסיסים צוללים).
 * קפסולות שדרוג נופלות מחייזרים: ירייה כפולה, מניפה, ירי מהיר, מגן, פצצה.
 * הדמויות, המסלולים והחוקים המדויקים מקוריים. מנוע טהור — בלי DOM — נבדק ב-tests/galgal-game.test.mts.
 */

export const W = 224;
export const H = 260;
export const PLAYER_Y = H - 20;
export const PLAYER_W = 15;
const PLAYER_SPEED = 110;
const SHOT_SPEED = 300;
const ENEMY_SHOT_SPEED = 120;
const FLY_SPEED = 96;
export const HIT_R = 7;
export const SAVE_VERSION = 2;
export const WEAPON_TIME = 14;

/** 0 — מפקד (2 פגיעות), 1 — עש, 2 — חץ, 3 — מתפצל, 4 — רסיס */
export type Kind = 0 | 1 | 2 | 3 | 4;
export type Pt = { x: number; y: number };
export type EnemyState = "wait" | "enter" | "toSlot" | "form" | "dive" | "return" | "dead";
export type Enemy = {
  id: number; kind: Kind; hp: number;
  sx: number; sy: number; // משבצת במערך (יחסית למרכז, ביחידות של עמודה/שורה)
  x: number; y: number; state: EnemyState;
  delay: number;
  path: Pt[] | null; dist: number;
  shots: number;
  speed?: number; // מכפיל מהירות למסלול הנוכחי
  escape?: boolean; // יוצא מהמסך בסוף המסלול (בונוס, רסיסים, מלווי בוס)
  squad?: number;
};
export type Shot = { x: number; y: number; vx: number; vy: number };
export type Blast = { x: number; y: number; until: number; text?: string; big?: boolean; ring?: boolean };
export type Power = "double" | "spread" | "rapid" | "shield" | "bomb";
export type Weapon = "single" | "double" | "spread" | "rapid";
export type Drop = { x: number; y: number; type: Power };
export type Boss = { x: number; y: number; hp: number; max: number; t: number; attackT: number; attack: number; flash: number; delay: number; dropped: boolean };
export type Event =
  | "shoot" | "hit" | "armor" | "kill" | "dive" | "enemy-shot" | "player-hit" | "level" | "bonus-start" | "bonus-end" | "perfect" | "extra-life" | "over"
  | "powerup" | "shield-break" | "bomb" | "squad" | "split" | "boss-start" | "boss-hit" | "boss-down";

export type Game = {
  v: number;
  level: number; score: number; lives: number; t: number;
  state: "ready" | "play" | "hit" | "cleared" | "bonus-result" | "over"; stateT: number;
  bonus: boolean; bonusHits: number; bonusTotal: number;
  player: { x: number; move: number };
  fireHeld: boolean; cooldown: number;
  shots: Shot[]; enemyShots: Shot[];
  enemies: Enemy[]; nextId: number;
  diveClock: number; formClock: number;
  blasts: Blast[];
  extraGiven: number; // כמה חיים נוספים כבר ניתנו (20,000 ואז כל 60,000)
  weapon: Weapon; weaponT: number; shield: boolean;
  drops: Drop[]; killsSinceDrop: number;
  boss: Boss | null;
  squads: Record<number, number>; nextSquad: number;
};

/* ---------------- מערכים: צורה אחרת בכל שלב קרב ---------------- */
type Row = { kind: Kind; cols: number[] };
const span = (n: number, step = 1) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);
export const LAYOUTS: Row[][] = [
  // בלוק
  [{ kind: 0, cols: span(4) }, { kind: 1, cols: span(8) }, { kind: 1, cols: span(8) }, { kind: 2, cols: span(10) }, { kind: 2, cols: span(10) }],
  // כנפיים — שתי קבוצות עם מעבר באמצע, ומתפצלים במרכז
  [{ kind: 0, cols: [-3.5, -2.5, 2.5, 3.5] }, { kind: 3, cols: [-1, 0, 1] }, { kind: 1, cols: [-4.5, -3.5, -2.5, -1.5, 1.5, 2.5, 3.5, 4.5] }, { kind: 1, cols: [-4, -3, -2, 2, 3, 4] }, { kind: 2, cols: span(10) }, { kind: 2, cols: span(8) }],
  // יהלום
  [{ kind: 0, cols: [-0.5, 0.5] }, { kind: 0, cols: [-2, 2] }, { kind: 3, cols: span(5) }, { kind: 1, cols: span(8) }, { kind: 2, cols: span(10) }, { kind: 3, cols: [-4, 4] }, { kind: 2, cols: span(6) }],
  // חץ מכוון למטה
  [{ kind: 0, cols: span(4, 1.4) }, { kind: 3, cols: [-4.5, -3.5, 3.5, 4.5] }, { kind: 1, cols: span(10) }, { kind: 1, cols: span(8) }, { kind: 2, cols: span(6) }, { kind: 3, cols: span(4) }, { kind: 2, cols: span(2) }],
];
/** בשלב ספינת-האם: מלווים מתחת לספינה */
const BOSS_LAYOUT: Row[] = [{ kind: 1, cols: span(6) }, { kind: 2, cols: span(8) }];
const COL_GAP = 18, ROW_GAP = 15, TOP = 30;

/** מיקום המשבצת במערך, כולל נדנוד צדדי; משלב 5 גם "גל" שעובר בין העמודות */
export function slotPos(g: Game, e: Enemy): Pt {
  const sway = Math.sin(g.t * 0.9) * 9;
  const wave = g.level >= 5 ? Math.sin(g.t * 2.2 + e.sx * 0.7) * 2.5 : 0;
  return { x: W / 2 + e.sx * COL_GAP + sway, y: TOP + e.sy * ROW_GAP + wave };
}

/* ---------------- מסלולים ---------------- */
/** קטמול-רום דרך נקודות הבקרה → קו שבור צפוף */
function spline(ctrl: Pt[], per = 14): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}
/** נקודה על הקו השבור לפי מרחק; מחזיר null בסוף המסלול */
export function along(path: Pt[], dist: number): Pt | null {
  let left = dist;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len) { const k = len ? left / len : 0; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; }
    left -= len;
  }
  return null;
}
const P = (fx: number, fy: number): Pt => ({ x: fx * W, y: fy * H });
const mirror = (pts: Pt[]) => pts.map((p) => ({ x: W - p.x, y: p.y }));
const clampX = (x: number) => Math.max(12, Math.min(W - 12, x));

/** תבניות כניסה מקוריות */
const ENTRY: Pt[][] = [
  [P(0.46, -0.06), P(0.34, 0.2), P(0.18, 0.46), P(0.26, 0.64), P(0.44, 0.56), P(0.36, 0.34)], // לולאה מלמעלה
  [P(-0.06, 0.86), P(0.2, 0.74), P(0.46, 0.6), P(0.4, 0.4), P(0.22, 0.42), P(0.3, 0.3)], // קשת מהצד התחתון
  [P(0.1, -0.06), P(0.2, 0.18), P(0.08, 0.36), P(0.3, 0.5), P(0.52, 0.42), P(0.42, 0.26)], // זיגזג
  [P(-0.06, 0.3), P(0.3, 0.36), P(0.6, 0.5), P(0.7, 0.7), P(0.5, 0.78), P(0.34, 0.6), P(0.4, 0.4)], // חוצה ומסתובב
  [P(0.3, -0.06), P(0.5, 0.3), P(0.7, 0.5), P(0.5, 0.66), P(0.3, 0.5), P(0.5, 0.34), P(0.4, 0.24)], // שמונה
  [P(-0.06, 0.62), P(0.14, 0.5), P(0.1, 0.3), P(0.3, 0.16), P(0.5, 0.3), P(0.4, 0.42)], // ספירלה עולה
];
/** שלבי בונוס: מסלולים שחוצים את המסך ויוצאים, ונעשים מסובכים יותר */
const PASS: Pt[][] = [
  [P(0.5, -0.06), P(0.3, 0.3), P(0.18, 0.6), P(0.4, 0.78), P(0.7, 0.6), P(0.8, 0.3), P(1.1, 0.1)],
  [P(-0.08, 0.2), P(0.3, 0.32), P(0.6, 0.5), P(0.5, 0.72), P(0.3, 0.6), P(0.5, 0.36), P(1.08, 0.5)],
  [P(0.2, -0.06), P(0.22, 0.4), P(0.5, 0.7), P(0.78, 0.4), P(0.8, -0.08)],
  [P(-0.08, 0.7), P(0.3, 0.5), P(0.5, 0.2), P(0.7, 0.5), P(0.5, 0.75), P(0.3, 0.5), P(0.5, 0.2), P(1.08, 0.3)],
  [P(0.9, -0.06), P(0.6, 0.25), P(0.2, 0.3), P(0.15, 0.55), P(0.5, 0.62), P(0.85, 0.55), P(1.1, 0.75)],
  [P(0.5, -0.06), P(0.5, 0.5), P(0.25, 0.7), P(0.1, 0.5), P(0.3, 0.32), P(0.7, 0.32), P(0.9, 0.5), P(0.75, 0.7), P(0.5, 0.5), P(0.5, -0.08)],
];

/* ---------------- הכנת שלב ---------------- */
export const isBonusLevel = (level: number) => level % 4 === 3;
export const isBossLevel = (level: number) => level % 4 === 0;
/** איזה מערך בשלב קרב: 1 → 0, 2 → 1, 5 → 2, 6 → 3, 9 → 0 … */
export const layoutIndex = (level: number) => (Math.floor((level - 1) / 4) * 2 + ((level - 1) % 4)) % LAYOUTS.length;
export const bossHp = (level: number) => 26 + level * 3;

export function newGame(): Game {
  const g = { v: SAVE_VERSION, level: 1, score: 0, lives: 3, extraGiven: 0, t: 0, weapon: "single", weaponT: 0, shield: false } as Game;
  setupLevel(g);
  return g;
}

export function setupLevel(g: Game) {
  g.bonus = isBonusLevel(g.level);
  g.bonusHits = 0;
  g.enemies = []; g.nextId = 0; g.squads = {}; g.nextSquad = 1;
  g.drops = []; g.killsSinceDrop = 0;
  const boss = isBossLevel(g.level);
  const rows = g.bonus ? LAYOUTS[0] : boss ? BOSS_LAYOUT : LAYOUTS[layoutIndex(g.level)];
  rows.forEach((row, r) => row.cols.forEach((c) => {
    // בבונוס מערבבים סוגים כדי שיהיה צבעוני, אבל כולם בפגיעה אחת
    const kind: Kind = g.bonus ? ([0, 1, 3, 2] as Kind[])[(r + Math.round(c + 10)) % 4] : row.kind;
    g.enemies.push({ id: g.nextId++, kind, hp: kind === 0 && !g.bonus ? 2 : 1, sx: c, sy: r + (boss ? 3.4 : 0), x: -40, y: -40, state: "wait", delay: 0, path: null, dist: 0, shots: 0 });
  }));
  // להקות של 8: מפקדים ראשונים, כל להקה במסלול אחר, זוגות מתחלפים בין ימין לשמאל
  const order = [...g.enemies].sort((a, b) => (a.kind === 0 ? 0 : 1) - (b.kind === 0 ? 0 : 1) || a.sy - b.sy || a.sx - b.sx);
  const bonusRound = Math.floor(g.level / 4);
  const enterSpeed = 1 + Math.min(0.45, (g.level - 1) * 0.04);
  order.forEach((e, i) => {
    const group = Math.floor(i / 8), k = i % 8;
    const lib = g.bonus ? PASS : ENTRY;
    const base = lib[(group + g.level * 2 + (g.bonus ? bonusRound : 0)) % lib.length];
    const pts = (k % 2 === 1) !== (group % 2 === 1) ? mirror(base) : base;
    e.path = spline(pts);
    e.speed = g.bonus ? 1 + Math.min(0.5, bonusRound * 0.12) : enterSpeed;
    e.delay = 0.6 + group * (g.bonus ? 2.6 : Math.max(1.5, 2.4 - g.level * 0.06)) + Math.floor(k / 2) * 0.17;
    e.escape = g.bonus;
  });
  g.bonusTotal = g.enemies.length;
  g.boss = boss ? { x: W / 2, y: -30, hp: bossHp(g.level), max: bossHp(g.level), t: 0, attackT: 2, attack: 0, flash: 0, delay: 5.5, dropped: false } : null;
  resetRound(g);
}

function resetRound(g: Game) {
  g.player = { x: W / 2, move: 0 };
  g.fireHeld = false; g.cooldown = 0;
  g.shots = []; g.enemyShots = []; g.blasts = [];
  g.diveClock = 0; g.formClock = 0;
  g.state = "ready"; g.stateT = 0;
}

export const alive = (g: Game) => g.enemies.filter((e) => e.state !== "dead");
const DIVE_PTS = [400, 160, 100, 200, 120];
const FORM_PTS = [150, 80, 50, 100, 60];
export const points = (e: Enemy) => {
  const diving = e.state === "dive" || e.state === "enter" || e.state === "toSlot";
  return (diving ? DIVE_PTS : FORM_PTS)[e.kind];
};

export function movePlayerBy(g: Game, dx: number) {
  g.player.x = Math.max(PLAYER_W / 2 + 3, Math.min(W - PLAYER_W / 2 - 3, g.player.x + dx));
}

/** ירי לפי הנשק הפעיל: יחיד (2 יריות), כפול (שני קנים), מניפה (3 לכיוונים), מהיר */
export function fire(g: Game): boolean {
  if (g.state !== "play" || g.cooldown > 0) return false;
  const x = g.player.x, y = PLAYER_Y - 8;
  const w = g.weapon;
  const max = w === "single" ? 2 : w === "spread" ? 6 : 4;
  if (g.shots.length >= max) return false;
  if (w === "double") g.shots.push({ x: x - 5, y: y + 3, vx: 0, vy: -SHOT_SPEED }, { x: x + 5, y: y + 3, vx: 0, vy: -SHOT_SPEED });
  else if (w === "spread") g.shots.push({ x: x - 2, y, vx: -75, vy: -SHOT_SPEED * 0.95 }, { x, y, vx: 0, vy: -SHOT_SPEED }, { x: x + 2, y, vx: 75, vy: -SHOT_SPEED * 0.95 });
  else g.shots.push({ x, y, vx: 0, vy: w === "rapid" ? -SHOT_SPEED * 1.3 : -SHOT_SPEED });
  g.cooldown = w === "rapid" ? 0.1 : w === "spread" ? 0.26 : 0.2;
  return true;
}

/* ---------------- צלילה ---------------- */
function divePath(from: Pt, px: number, side: number): Pt[] {
  return spline([
    from,
    { x: from.x + side * 16, y: from.y - 14 },
    { x: from.x + side * 30, y: from.y + 8 },
    { x: clampX(px + side * 34), y: H * 0.5 },
    { x: clampX(px - side * 24), y: H * 0.76 },
    { x: px + side * 10, y: H + 24 },
  ], 12);
}
/** צלילה עם לולאה מלאה באמצע המסך (משלב 3) */
function loopPath(from: Pt, px: number, side: number): Pt[] {
  const cx = clampX(px + side * 20), cy = H * 0.5, r = 26;
  const ring = Array.from({ length: 7 }, (_, i) => { const a = -Math.PI / 2 + (i / 6) * Math.PI * 2; return { x: clampX(cx + Math.cos(a) * r * side), y: cy + Math.sin(a) * r + r }; });
  return spline([from, { x: from.x + side * 18, y: from.y - 12 }, { x: from.x + side * 26, y: from.y + 20 }, ...ring, { x: clampX(px), y: H * 0.8 }, { x: px - side * 20, y: H + 24 }], 10);
}
/** זיגזג חד לעבר התותח (משלב 6) */
function zigPath(from: Pt, px: number, side: number): Pt[] {
  const pts: Pt[] = [from, { x: from.x + side * 14, y: from.y - 10 }];
  for (let i = 1; i <= 4; i++) pts.push({ x: clampX(px + (i % 2 ? side : -side) * 40 * (1 - i * 0.15)), y: from.y + (H - from.y) * (i / 4.6) });
  pts.push({ x: px, y: H + 24 });
  return spline(pts, 8);
}

function startDive(g: Game, rnd: () => number): boolean {
  const inForm = g.enemies.filter((e) => e.state === "form");
  if (!inForm.length) return false;
  const commanders = inForm.filter((e) => e.kind === 0);
  const lead = commanders.length && rnd() < 0.32 ? commanders[Math.floor(rnd() * commanders.length)] : inForm[Math.floor(rnd() * inForm.length)];
  const side = lead.sx < 0 ? -1 : 1;
  const squad = [lead];
  if (lead.kind === 0) {
    const near = (e: Enemy) => Math.abs(e.sx - lead.sx) + Math.abs(e.sy - lead.sy);
    squad.push(...inForm.filter((e) => e !== lead && e.kind !== 0 && near(e) <= 3).sort((a, b) => near(a) - near(b)).slice(0, 2));
  }
  const shotsLeft = Math.min(4, 1 + Math.floor(g.level / 2));
  const id = squad.length > 1 ? g.nextSquad++ : undefined;
  if (id) g.squads[id] = squad.length;
  const style = g.level >= 6 && rnd() < 0.3 ? "zig" : g.level >= 3 && rnd() < 0.35 ? "loop" : "dive";
  squad.forEach((e, i) => {
    const off = i === 0 ? 0 : i === 1 ? -14 : 14;
    e.state = "dive"; e.dist = 0; e.shots = shotsLeft; e.squad = id;
    e.speed = 1 + Math.min(0.6, g.level * 0.05);
    const from = { x: e.x, y: e.y }, px = g.player.x + off;
    e.path = style === "loop" ? loopPath(from, px, side) : style === "zig" ? zigPath(from, px, side) : divePath(from, px, side);
  });
  return true;
}

/** מתפצל שנפגע: שני רסיסים קטנים שצוללים באלכסון לעבר התותח */
function split(g: Game, e: Enemy) {
  for (const side of [-1, 1]) {
    const path = spline([{ x: e.x, y: e.y }, { x: clampX(e.x + side * 30), y: e.y + 26 }, { x: clampX(g.player.x + side * 26), y: H * 0.7 }, { x: g.player.x + side * 8, y: H + 20 }], 10);
    g.enemies.push({ id: g.nextId++, kind: 4, hp: 1, sx: e.sx, sy: e.sy, x: e.x, y: e.y, state: "dive", delay: 0, path, dist: 0, shots: 0, escape: true, speed: 1.25 + Math.min(0.4, g.level * 0.03) });
  }
}

function enemyShot(g: Game, x: number, y: number, vx: number, speedUp = 1) {
  g.enemyShots.push({ x, y, vx, vy: (ENEMY_SHOT_SPEED + g.level * 4) * speedUp });
}

const POWERS: Power[] = ["double", "spread", "rapid", "shield", "bomb", "double", "spread", "shield"];
function maybeDrop(g: Game, e: Enemy, rnd: () => number) {
  if (g.bonus || g.drops.length > 0) return;
  g.killsSinceDrop++;
  if ((e.kind === 0 && rnd() < 0.45) || g.killsSinceDrop >= 13) {
    g.killsSinceDrop = 0;
    g.drops.push({ x: e.x, y: e.y, type: POWERS[Math.floor(rnd() * POWERS.length)] });
  }
}

/** פצצה: פגיעה אחת בכל חייזר שעל המסך, ניקוי יריות האויב ופגיעה בבוס */
function bomb(g: Game, ev: Event[]) {
  g.enemyShots = [];
  for (const e of g.enemies) {
    if (e.state === "dead" || e.state === "wait" || e.y < -4) continue;
    if (e.hp > 1) { e.hp--; continue; }
    g.score += Math.round(points(e) / 2);
    e.state = "dead";
    if (g.bonus) g.bonusHits++;
    g.blasts.push({ x: e.x, y: e.y, until: g.t + 0.35 });
  }
  if (g.boss && g.boss.hp > 0 && g.boss.delay <= 0) { g.boss.hp = Math.max(1, g.boss.hp - 6); g.boss.flash = 0.2; }
  g.blasts.push({ x: g.player.x, y: PLAYER_Y - 20, until: g.t + 0.7, ring: true, big: true });
  ev.push("bomb");
}

function kill(g: Game, e: Enemy, ev: Event[], rnd: () => number) {
  const pts = points(e);
  const wasDiving = e.state === "dive";
  e.state = "dead"; g.score += pts;
  if (g.bonus) g.bonusHits++;
  g.blasts.push({ x: e.x, y: e.y, until: g.t + 0.35, big: e.kind === 0 });
  if (e.kind === 0 && pts >= 400) g.blasts.push({ x: e.x, y: e.y - 8, until: g.t + 0.9, text: String(pts) });
  ev.push(e.kind === 0 ? "kill" : "hit");
  // להקה שהושמדה כולה בזמן צלילה — בונוס
  if (wasDiving && e.squad && g.squads[e.squad]) {
    if (--g.squads[e.squad] === 0) {
      const size = g.enemies.filter((x) => x.squad === e.squad).length;
      const bonus = size >= 3 ? 1600 : 800;
      g.score += bonus; delete g.squads[e.squad];
      g.blasts.push({ x: e.x, y: e.y - 12, until: g.t + 1.1, text: `להקה! ${bonus}` });
      ev.push("squad");
    }
  }
  if (e.kind === 3 && !g.bonus) { split(g, e); ev.push("split"); }
  maybeDrop(g, e, rnd);
}

/* ---------------- ספינת-האם ---------------- */
export const BOSS_W = 44, BOSS_H = 22;
function stepBoss(g: Game, dt: number, ev: Event[]) {
  const b = g.boss!;
  b.flash = Math.max(0, b.flash - dt);
  if (b.delay > 0) { b.delay -= dt; if (b.delay <= 0) ev.push("boss-start"); return; }
  b.t += dt * (b.hp < b.max / 2 ? 1.5 : 1);
  if (b.y < 50) { b.y = Math.min(50, b.y + 34 * dt); return; }
  b.x = W / 2 + Math.sin(b.t * 0.7) * (W / 2 - 32);
  b.y = 50 + Math.sin(b.t * 1.3) * 8;
  if (g.state !== "play") return;
  b.attackT -= dt;
  if (b.attackT > 0) return;
  const angry = b.hp < b.max / 2;
  b.attackT = Math.max(0.75, 1.7 - g.level * 0.04) * (angry ? 0.75 : 1);
  const a = b.attack++ % 3;
  const px = g.player.x;
  const aim = (x: number) => Math.max(-60, Math.min(60, (px - x) * 0.55));
  if (a === 0) { // צרור מכוון משני התותחים
    for (const dx of [-14, 14]) enemyShot(g, b.x + dx, b.y + 8, aim(b.x + dx), 1.1);
    if (angry) enemyShot(g, b.x, b.y + 10, aim(b.x), 1.25);
  } else if (a === 1) { // מניפה
    const n = angry ? 7 : 5;
    for (let i = 0; i < n; i++) enemyShot(g, b.x, b.y + 10, (i - (n - 1) / 2) * 32, 0.9);
  } else if (g.enemies.filter((e) => e.state !== "dead").length < 8) { // משגר מלווים צוללים
    for (const side of [-1, 1]) {
      const from = { x: b.x + side * 16, y: b.y + 6 };
      g.enemies.push({ id: g.nextId++, kind: 2, hp: 1, sx: 0, sy: 0, x: from.x, y: from.y, state: "dive", delay: 0, path: divePath(from, px, side), dist: 0, shots: 1, escape: true, speed: 1.2 });
    }
    ev.push("dive");
  } else enemyShot(g, b.x, b.y + 10, 0, 1.2);
  ev.push("enemy-shot");
}
function hitBoss(g: Game, s: Shot, ev: Event[], rnd: () => number): boolean {
  const b = g.boss;
  if (!b || b.hp <= 0 || b.delay > 0 || b.y < 0) return false;
  if (Math.abs(s.x - b.x) > BOSS_W / 2 || Math.abs(s.y - b.y) > BOSS_H / 2) return false;
  s.y = -100;
  b.hp--; b.flash = 0.08;
  if (!b.dropped && b.hp <= b.max / 2) { b.dropped = true; g.drops.push({ x: b.x, y: b.y + 10, type: rnd() < 0.5 ? "shield" : "spread" }); }
  if (b.hp <= 0) {
    const pts = 2000 + g.level * 250;
    g.score += pts;
    for (let i = 0; i < 6; i++) g.blasts.push({ x: b.x + (i - 2.5) * 8, y: b.y + (i % 2 ? -5 : 5), until: g.t + 0.9 + i * 0.12, big: true });
    g.blasts.push({ x: b.x, y: b.y - 16, until: g.t + 1.6, text: pts.toLocaleString("en-US") });
    ev.push("boss-down");
  } else ev.push("boss-hit");
  return true;
}

/* ---------------- צעד ---------------- */
export function step(g: Game, dt: number, rnd: () => number = Math.random): Event[] {
  const ev: Event[] = [];
  g.t += dt; g.stateT += dt;
  g.blasts = g.blasts.filter((b) => b.until > g.t);
  if (g.state === "over") return ev;
  if (g.state === "ready") { if (g.stateT > 1.8) { g.state = "play"; g.stateT = 0; if (g.bonus) ev.push("bonus-start"); } return ev; }
  if (g.state === "cleared") { if (g.stateT > 1.8) { g.level++; setupLevel(g); } return ev; }
  if (g.state === "bonus-result") { if (g.stateT > 3) { g.level++; setupLevel(g); } return ev; }

  const p = g.player;
  if (g.state === "play") {
    if (p.move) movePlayerBy(g, p.move * PLAYER_SPEED * dt);
    g.cooldown = Math.max(0, g.cooldown - dt);
    if (g.fireHeld && fire(g)) ev.push("shoot");
    if (g.weapon !== "single") { g.weaponT -= dt; if (g.weaponT <= 0) { g.weapon = "single"; g.weaponT = 0; } }
  }

  for (const s of g.shots) { s.x += s.vx * dt; s.y += s.vy * dt; }
  g.shots = g.shots.filter((s) => s.y > -8 && s.x > -6 && s.x < W + 6);

  if (g.boss && g.boss.hp > 0) stepBoss(g, dt, ev);

  // חייזרים
  const allInPlace = g.enemies.every((e) => e.state === "dead" || e.state === "form");
  for (const e of g.enemies) {
    if (e.state === "dead") continue;
    if (e.state === "wait") { e.delay -= dt; if (e.delay <= 0) { e.state = "enter"; e.dist = 0; } else continue; }
    if (e.state === "enter" || e.state === "dive") {
      e.dist += FLY_SPEED * (e.speed ?? 1) * dt;
      const pt = along(e.path!, e.dist);
      if (pt) { e.x = pt.x; e.y = pt.y; }
      else if (e.escape) { e.state = "dead"; if (e.squad) delete g.squads[e.squad]; }
      else if (e.state === "enter") e.state = "toSlot";
      else { const s = slotPos(g, e); e.x = s.x; e.y = -12; e.state = "return"; if (e.squad) { delete g.squads[e.squad]; e.squad = undefined; } }
      if (!g.bonus && e.state === "dive" && e.shots > 0 && e.y > H * 0.25 && e.y < H * 0.64 && rnd() < dt * 1.7) {
        e.shots--;
        const vx = Math.max(-45, Math.min(45, (p.x - e.x) * 0.5));
        enemyShot(g, e.x, e.y + 5, vx);
        // מפקד משלב 4 יורה שלוש יריות במניפה
        if (e.kind === 0 && g.level >= 4) { enemyShot(g, e.x, e.y + 5, vx - 38); enemyShot(g, e.x, e.y + 5, vx + 38); }
        ev.push("enemy-shot");
      }
      if (!g.bonus && e.state === "enter" && g.level >= 2 && e.y > 40 && e.y < H * 0.5 && rnd() < dt * (0.1 + g.level * 0.02)) {
        enemyShot(g, e.x, e.y + 5, 0); ev.push("enemy-shot");
      }
    }
    if (e.state === "toSlot" || e.state === "return") {
      const s = slotPos(g, e), dx = s.x - e.x, dy = s.y - e.y, d = Math.hypot(dx, dy), stepLen = FLY_SPEED * 1.15 * (e.speed ?? 1) * dt;
      if (d <= stepLen) { e.x = s.x; e.y = s.y; e.state = "form"; } else { e.x += (dx / d) * stepLen; e.y += (dy / d) * stepLen; }
    }
    if (e.state === "form") { const s = slotPos(g, e); e.x = s.x; e.y = s.y; }
  }

  // צלילות — יותר תכופות ויותר בו-זמנית ככל שהשלב עולה
  if (!g.bonus && g.state === "play") {
    g.diveClock += dt;
    if (allInPlace) {
      const every = Math.max(0.8, 3 - g.level * 0.2);
      const maxDiving = Math.min(8, 2 + Math.floor(g.level / 2));
      const diving = g.enemies.filter((e) => e.state === "dive" || e.state === "return").length;
      const formLeft = g.enemies.filter((e) => e.state === "form").length;
      const fast = formLeft > 0 && formLeft <= 5 ? 0.5 : 1; // כשנשארו מעט — תוקפים בקצב כפול
      if (g.diveClock >= every * fast && diving < maxDiving) { g.diveClock = 0; if (startDive(g, rnd)) ev.push("dive"); }
    } else if (g.level >= 2 && g.diveClock > Math.max(2.5, 5 - g.level * 0.2)) { g.diveClock = 0; if (startDive(g, rnd)) ev.push("dive"); }
    // משלב 5: יריות גם מהמערך עצמו
    if (g.level >= 5) {
      g.formClock += dt;
      if (g.formClock > Math.max(0.9, 2.6 - g.level * 0.1)) {
        g.formClock = 0;
        const shooters = g.enemies.filter((e) => e.state === "form");
        if (shooters.length) { const s = shooters[Math.floor(rnd() * shooters.length)]; enemyShot(g, s.x, s.y + 5, Math.max(-25, Math.min(25, (p.x - s.x) * 0.25)), 0.85); ev.push("enemy-shot"); }
      }
    }
  }

  // פגיעות ביריות השחקן
  for (const s of g.shots) {
    if (hitBoss(g, s, ev, rnd)) continue;
    for (const e of g.enemies) {
      if (e.state === "dead" || e.state === "wait") continue;
      if (Math.abs(s.x - e.x) <= (e.kind === 4 ? 5 : HIT_R) && Math.abs(s.y - e.y) <= HIT_R) {
        s.y = -100;
        if (e.hp > 1) { e.hp--; ev.push("armor"); break; }
        kill(g, e, ev, rnd);
        break;
      }
    }
  }
  g.shots = g.shots.filter((s) => s.y > -50);

  // קפסולות שדרוג
  for (const d of g.drops) d.y += 42 * dt;
  if (g.state === "play") {
    const got = g.drops.find((d) => Math.abs(d.x - p.x) < 11 && Math.abs(d.y - PLAYER_Y) < 9);
    if (got) {
      g.drops = g.drops.filter((d) => d !== got);
      g.score += 100;
      if (got.type === "shield") g.shield = true;
      else if (got.type === "bomb") bomb(g, ev);
      else { g.weapon = got.type; g.weaponT = WEAPON_TIME; }
      ev.push("powerup");
    }
  }
  g.drops = g.drops.filter((d) => d.y < H + 8);

  for (const s of g.enemyShots) { s.x += s.vx * dt; s.y += s.vy * dt; }
  g.enemyShots = g.enemyShots.filter((s) => s.y < H + 6 && s.x > -6 && s.x < W + 6);

  // פגיעה בתותח: ירייה או התנגשות; מגן סופג פגיעה אחת
  if (g.state === "play") {
    const hitShot = g.enemyShots.find((s) => Math.abs(s.x - p.x) <= PLAYER_W / 2 && s.y >= PLAYER_Y - 6 && s.y <= PLAYER_Y + 6);
    const crash = g.bonus ? undefined : g.enemies.find((e) => (e.state === "dive" || e.state === "enter") && Math.abs(e.x - p.x) < 10 && Math.abs(e.y - PLAYER_Y) < 9);
    if (hitShot || crash) {
      if (crash) kill(g, crash, ev, rnd);
      if (g.shield) {
        g.shield = false;
        if (hitShot) g.enemyShots = g.enemyShots.filter((s) => s !== hitShot);
        g.blasts.push({ x: p.x, y: PLAYER_Y, until: g.t + 0.5, ring: true });
        ev.push("shield-break");
      } else {
        g.lives--; g.state = "hit"; g.stateT = 0;
        g.weapon = "single"; g.weaponT = 0;
        g.blasts.push({ x: p.x, y: PLAYER_Y, until: g.t + 1.4, big: true });
        g.enemyShots = []; g.shots = []; g.drops = [];
        ev.push("player-hit");
      }
    }
  }
  if (g.state === "hit" && g.stateT > 2) {
    if (g.lives <= 0) { g.state = "over"; g.stateT = 0; ev.push("over"); }
    else if (!g.enemies.some((e) => e.state === "dive")) { g.state = "play"; g.stateT = 0; p.x = W / 2; g.enemyShots = []; }
  }

  // חיים נוספים: ב-20,000 ואז כל 60,000
  if (g.score >= 20000 + g.extraGiven * 60000) { g.extraGiven++; g.lives++; ev.push("extra-life"); }

  // סוף שלב
  if (g.state === "play" && g.enemies.every((e) => e.state === "dead") && (!g.boss || g.boss.hp <= 0)) {
    g.stateT = 0; g.shots = []; g.enemyShots = []; g.drops = [];
    if (g.bonus) {
      const perfect = g.bonusHits === g.bonusTotal;
      g.score += perfect ? 10000 : g.bonusHits * 100;
      g.state = "bonus-result";
      ev.push(perfect ? "perfect" : "bonus-end");
    } else { g.state = "cleared"; ev.push("level"); }
  }
  return ev;
}
