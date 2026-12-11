/**
 * "פלישת חלל" — משחק יריות מקורי בסגנון ארקייד של שנות ה-80:
 * שורות של חייזרים צועדות יחד ויורדות, תותח בתחתית, מחסות שנשחקות וחללית בונוס.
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
export const SHIELD_CELL = 2; // כל "פיקסל" של מחסה
export const SHIELD_COLS = 11;
export const SHIELD_ROWS = 8;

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
export type Shot = { x: number; y: number };
export type Bomb = { x: number; y: number; wiggle: number };
export type Ufo = { x: number; dir: 1 | -1; value: number } | null;
export type Blast = { x: number; y: number; until: number; text?: string };
export type Event = "shoot" | "hit" | "armor" | "ufo-hit" | "player-hit" | "step" | "level" | "ufo" | "extra-life" | "over";

export type Game = {
  level: number;
  theme: number; // אינדקס ב-THEMES — מתחלף כל שני שלבים
  total: number; // כמה חייזרים היו בתחילת השלב
  score: number;
  lives: number;
  t: number;
  state: "ready" | "play" | "hit" | "cleared" | "over";
  stateT: number;
  player: { x: number; move: number }; // move: -1/0/1 (מקלדת)
  aliens: Alien[];
  fx: number; // היסט אופקי של המערך
  fy: number; // היסט אנכי של המערך
  dir: 1 | -1;
  stepClock: number;
  frame: 0 | 1;
  shot: Shot | null;
  bombs: Bomb[];
  bombClock: number;
  ufo: Ufo;
  ufoClock: number;
  shields: boolean[][][]; // [מחסה][שורה][עמודה]
  blasts: Blast[];
  extraGiven: boolean;
  fireHeld: boolean;
};

/**
 * כל שני שלבים — מבנה וחוקים קצת אחרים, כדי שיהיה עניין ואתגר:
 * 1–2 קלאסי · 3–4 "חץ" (השורה העליונה משוריינת — צריך שתי פגיעות) ·
 * 5–6 "גל" (המערך מתנדנד בגל והפצצות מהירות יותר) · 7–8 "יהלום" (שורה משוריינת באמצע וספינות אם תכופות). ואז חוזר חלילה.
 */
export const THEMES = [
  { name: "קלאסי", mask: ["########", "########", "########", "########", "########"], armorRow: -1, wave: false, bombSpeed: 1, ufoEvery: 18 },
  { name: "מבנה חץ", mask: ["##....##", "###..###", "########", ".######.", "..####.."], armorRow: 0, wave: false, bombSpeed: 1.1, ufoEvery: 16 },
  { name: "גל", mask: ["########", "########", "########", "########", "########"], armorRow: -1, wave: true, bombSpeed: 1.25, ufoEvery: 16 },
  { name: "יהלום", mask: ["...##...", "..####..", ".######.", "########", ".######."], armorRow: 2, wave: false, bombSpeed: 1.15, ufoEvery: 9 },
];
export const themeOf = (level: number) => Math.floor((level - 1) / 2) % THEMES.length;

export const shieldX = (i: number) => Math.round(((i + 1) * W) / 5 - (SHIELD_COLS * SHIELD_CELL) / 2);
export const alienPoints = (k: AlienKind) => [30, 20, 10][k];
export const alienX = (g: Game, a: Alien) => 16 + g.fx + a.c * CELL_W;
export const alienY = (g: Game, a: Alien) => 34 + g.fy + a.r * CELL_H + (THEMES[g.theme ?? 0].wave ? Math.round(Math.sin(g.t * 3 + a.c * 0.9) * 3) : 0);

export function newGame(): Game {
  const g = { level: 1, score: 0, lives: 3, extraGiven: false } as Game;
  setupLevel(g);
  return g;
}

export function setupLevel(g: Game) {
  g.theme = themeOf(g.level);
  const th = THEMES[g.theme];
  g.aliens = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) g.aliens.push({ r, c, kind: (r === 0 ? 0 : r < 3 ? 1 : 2) as AlienKind, alive: th.mask[r][c] === "#", hp: r === th.armorRow ? 2 : 1 });
  g.total = aliveCount(g);
  g.fx = 0;
  g.fy = Math.min(5, g.level - 1) * 6; // כל שלב מתחיל קצת נמוך יותר (עד גבול)
  g.dir = 1;
  g.stepClock = 0;
  g.frame = 0;
  g.shields = Array.from({ length: 4 }, () => SHIELD_SHAPE.map((row) => [...row].map((ch) => ch === "#")));
  g.ufo = null;
  g.ufoClock = 0;
  resetRound(g);
}

function resetRound(g: Game) {
  g.player = { x: W / 2, move: 0 };
  g.shot = null;
  g.bombs = [];
  g.bombClock = 0;
  g.blasts = [];
  g.t = 0;
  g.state = "ready";
  g.stateT = 0;
  g.fireHeld = false;
}

export const aliveCount = (g: Game) => g.aliens.reduce((n, a) => n + (a.alive ? 1 : 0), 0);

/** מרווח בין צעדי המערך: מתקצר ככל שנשארים פחות חייזרים ובשלבים מתקדמים */
export function stepInterval(g: Game) {
  const left = aliveCount(g) / (g.total || ROWS * COLS);
  return Math.max(0.05, (0.08 + 0.62 * left) * Math.max(0.6, 1 - (g.level - 1) * 0.07));
}

/** מזיזים את התותח למיקום (למשל לפי גרירה בקוביית המגע) */
export function movePlayerBy(g: Game, dx: number) {
  g.player.x = Math.max(PLAYER_W / 2 + 3, Math.min(W - PLAYER_W / 2 - 3, g.player.x + dx));
}

export function fire(g: Game): boolean {
  if (g.state !== "play" || g.shot) return false;
  g.shot = { x: g.player.x, y: PLAYER_Y - 6 };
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

export function step(g: Game, dt: number, rnd: () => number = Math.random): Event[] {
  const ev: Event[] = [];
  g.stateT += dt;
  g.blasts = g.blasts.filter((b) => b.until > g.t);
  if (g.state === "over") return ev;
  if (g.state === "ready") { if (g.stateT > 1.6) { g.state = "play"; g.stateT = 0; } return ev; }
  if (g.state === "hit") {
    g.t += dt;
    if (g.stateT > 1.6) {
      if (g.lives <= 0) { g.state = "over"; g.stateT = 0; ev.push("over"); }
      else { g.shot = null; g.bombs = []; g.state = "play"; g.stateT = 0; g.player.x = W / 2; }
    }
    return ev;
  }
  if (g.state === "cleared") { if (g.stateT > 1.8) { g.level++; setupLevel(g); } return ev; }

  g.t += dt;
  const p = g.player;
  if (p.move) movePlayerBy(g, p.move * PLAYER_SPEED * dt);
  if (g.fireHeld && fire(g)) ev.push("shoot");

  // צעידת המערך
  g.stepClock += dt;
  const iv = stepInterval(g);
  if (g.stepClock >= iv) {
    g.stepClock -= iv;
    g.frame = g.frame ? 0 : 1;
    const alive = g.aliens.filter((a) => a.alive);
    const minX = Math.min(...alive.map((a) => alienX(g, a)));
    const maxX = Math.max(...alive.map((a) => alienX(g, a) + ALIEN_W));
    if ((g.dir > 0 && maxX + 3 > W - 4) || (g.dir < 0 && minX - 3 < 4)) { g.fy += 6; g.dir = g.dir > 0 ? -1 : 1; }
    else g.fx += 3 * g.dir;
    ev.push("step");
    // הגיעו לגובה המחסות — מוחקים את מה שהם דורסים
    for (const a of alive) {
      const ay = alienY(g, a);
      if (ay + ALIEN_H >= SHIELD_Y) for (let x = alienX(g, a); x < alienX(g, a) + ALIEN_W; x += SHIELD_CELL) for (let y = ay; y < ay + ALIEN_H; y += SHIELD_CELL) hitShield(g, x, y, true, () => 0);
    }
    // הגיעו לתותח — המשחק נגמר
    if (alive.some((a) => alienY(g, a) + ALIEN_H >= PLAYER_Y - 4)) { g.lives = 0; g.state = "hit"; g.stateT = 0; g.blasts.push({ x: p.x, y: PLAYER_Y, until: g.t + 1.4 }); ev.push("player-hit"); return ev; }
  }

  // יריית השחקן
  if (g.shot) {
    g.shot.y -= SHOT_SPEED * dt;
    const s = g.shot;
    if (s.y < 14) g.shot = null;
    else if (hitShield(g, s.x, s.y, false, rnd)) g.shot = null;
    else {
      for (const a of g.aliens) {
        if (!a.alive) continue;
        const ax = alienX(g, a), ay = alienY(g, a);
        if (s.x >= ax - 1 && s.x <= ax + ALIEN_W + 1 && s.y >= ay && s.y <= ay + ALIEN_H) {
          g.shot = null;
          if ((a.hp ?? 1) > 1) { a.hp--; ev.push("armor"); break; } // שריון: הפגיעה הראשונה רק מורידה אותו
          a.alive = false;
          g.score += alienPoints(a.kind) * (a.r === THEMES[g.theme ?? 0].armorRow ? 2 : 1);
          g.blasts.push({ x: ax + ALIEN_W / 2, y: ay + ALIEN_H / 2, until: g.t + 0.25 });
          ev.push("hit");
          break;
        }
      }
      if (g.shot && g.ufo && s.y < 30 && s.y > 16 && Math.abs(s.x - g.ufo.x) < 10) {
        g.score += g.ufo.value;
        g.blasts.push({ x: g.ufo.x, y: 22, until: g.t + 1, text: String(g.ufo.value) });
        g.ufo = null; g.shot = null; ev.push("ufo-hit");
      }
      if (g.shot) for (const b of g.bombs) if (Math.abs(b.x - s.x) < 3 && Math.abs(b.y - s.y) < 5) { b.y = H + 10; g.shot = null; break; }
    }
  }

  // פצצות החייזרים: נופלות מהחייזר התחתון בעמודה
  g.bombClock += dt;
  const bombEvery = Math.max(0.45, 1.5 - (g.level - 1) * 0.12);
  const maxBombs = Math.min(4, 2 + Math.floor((g.level - 1) / 2));
  if (g.bombClock >= bombEvery && g.bombs.length < maxBombs) {
    g.bombClock = 0;
    const bottoms = new Map<number, Alien>();
    for (const a of g.aliens) if (a.alive && (!bottoms.get(a.c) || bottoms.get(a.c)!.r < a.r)) bottoms.set(a.c, a);
    const list = [...bottoms.values()];
    // חצי מהפעמים — מהעמודה הקרובה לתותח
    const pick = rnd() < 0.5 ? list.reduce((b, a) => (Math.abs(alienX(g, a) + ALIEN_W / 2 - p.x) < Math.abs(alienX(g, b) + ALIEN_W / 2 - p.x) ? a : b)) : list[Math.floor(rnd() * list.length)];
    if (pick) g.bombs.push({ x: alienX(g, pick) + ALIEN_W / 2, y: alienY(g, pick) + ALIEN_H, wiggle: rnd() * 6 });
  }
  for (const b of g.bombs) {
    b.y += BOMB_SPEED * THEMES[g.theme ?? 0].bombSpeed * dt;
    if (hitShield(g, b.x, b.y + 3, true, rnd)) b.y = H + 10;
    else if (b.y + 3 >= PLAYER_Y - 3 && b.y <= PLAYER_Y + 5 && Math.abs(b.x - p.x) <= PLAYER_W / 2) {
      b.y = H + 10;
      g.lives--; g.state = "hit"; g.stateT = 0;
      g.blasts.push({ x: p.x, y: PLAYER_Y, until: g.t + 1.4 });
      ev.push("player-hit");
    }
  }
  g.bombs = g.bombs.filter((b) => b.y < H - 6);

  // חללית בונוס
  g.ufoClock += dt;
  if (!g.ufo && g.ufoClock > THEMES[g.theme ?? 0].ufoEvery && aliveCount(g) > 6) {
    g.ufoClock = 0;
    const dir = rnd() < 0.5 ? 1 : -1;
    g.ufo = { x: dir > 0 ? -12 : W + 12, dir, value: [50, 100, 150, 300][Math.floor(rnd() * 4)] };
    ev.push("ufo");
  }
  if (g.ufo) { g.ufo.x += g.ufo.dir * 38 * dt; if (g.ufo.x < -16 || g.ufo.x > W + 16) g.ufo = null; }

  if (!g.extraGiven && g.score >= 1500) { g.extraGiven = true; g.lives++; ev.push("extra-life"); }
  if (g.state === "play" && aliveCount(g) === 0) { g.state = "cleared"; g.stateT = 0; g.shot = null; g.bombs = []; g.ufo = null; ev.push("level"); }
  return ev;
}
