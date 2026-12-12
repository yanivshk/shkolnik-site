/**
 * "גאלגאל" — משחק יריות מקורי בסגנון ארקייד של שנות ה-80:
 * להקות חייזרים נכנסות במסלולים מתעקלים, נעמדות במערך שמתנדנד, וצוללות לעבר התותח במסלולי תקיפה.
 * חייזר מפקד צריך שתי פגיעות ויוצא לצלילה עם מלווים. כל שלב רביעי (3, 7, 11…) הוא שלב בונוס בלי סכנה.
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

export type Kind = 0 | 1 | 2; // 0 — מפקד (2 פגיעות), 1 — עש, 2 — חץ
export type Pt = { x: number; y: number };
export type EnemyState = "wait" | "enter" | "toSlot" | "form" | "dive" | "return" | "dead";
export type Enemy = {
  id: number; kind: Kind; hp: number; r: number; c: number;
  x: number; y: number; state: EnemyState;
  delay: number; // זמן עד הכניסה (שניות)
  path: Pt[] | null; dist: number; // מסלול מדוגם ומרחק שעבר עליו
  shots: number; // כמה יריות עוד מותר לו בתקיפה הנוכחית
  escape?: boolean; // בשלב בונוס: יוצא מהמסך בסוף המסלול
};
export type Shot = { x: number; y: number; vx: number; vy: number };
export type Blast = { x: number; y: number; until: number; text?: string; big?: boolean };
export type Event = "shoot" | "hit" | "armor" | "kill" | "dive" | "enemy-shot" | "player-hit" | "level" | "bonus-start" | "bonus-end" | "perfect" | "extra-life" | "over";

export type Game = {
  level: number; score: number; lives: number; t: number;
  state: "ready" | "play" | "hit" | "cleared" | "bonus-result" | "over"; stateT: number;
  bonus: boolean; bonusHits: number; bonusTotal: number;
  player: { x: number; move: number };
  fireHeld: boolean; cooldown: number;
  shots: Shot[]; enemyShots: Shot[];
  enemies: Enemy[];
  diveClock: number;
  blasts: Blast[];
  extraGiven: boolean;
};

/* ---------------- מערך ---------------- */
const ROWS: { kind: Kind; cols: number }[] = [
  { kind: 0, cols: 4 },
  { kind: 1, cols: 8 },
  { kind: 1, cols: 8 },
  { kind: 2, cols: 10 },
  { kind: 2, cols: 10 },
];
export const TOTAL = ROWS.reduce((s, r) => s + r.cols, 0);
const COL_GAP = 18, ROW_GAP = 16, TOP = 34;

/** מיקום המשבצת במערך, כולל נדנוד צדדי איטי */
export function slotPos(g: Game, e: Enemy): Pt {
  const cols = ROWS[e.r].cols;
  const sway = Math.sin(g.t * 0.9) * 9;
  return { x: W / 2 + (e.c - (cols - 1) / 2) * COL_GAP + sway, y: TOP + e.r * ROW_GAP };
}

/* ---------------- מסלולים ---------------- */
/** קטמול-רום דרך נקודות הבקרה → קו שבור צפוף (נקודות ביחידות מסך) */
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

/** תבניות כניסה (מקוריות): לולאה מלמעלה, קשת מהצד, ונחיתה בזיגזג */
const ENTRY: Pt[][] = [
  [P(0.46, -0.06), P(0.34, 0.2), P(0.18, 0.46), P(0.26, 0.64), P(0.44, 0.56), P(0.36, 0.34)],
  [P(-0.06, 0.86), P(0.2, 0.74), P(0.46, 0.6), P(0.4, 0.4), P(0.22, 0.42), P(0.3, 0.3)],
  [P(0.1, -0.06), P(0.2, 0.18), P(0.08, 0.36), P(0.3, 0.5), P(0.52, 0.42), P(0.42, 0.26)],
];
/** בשלב בונוס: מסלולים שחוצים את המסך ויוצאים */
const PASS: Pt[][] = [
  [P(0.5, -0.06), P(0.3, 0.3), P(0.18, 0.6), P(0.4, 0.78), P(0.7, 0.6), P(0.8, 0.3), P(1.1, 0.1)],
  [P(-0.08, 0.2), P(0.3, 0.32), P(0.6, 0.5), P(0.5, 0.72), P(0.3, 0.6), P(0.5, 0.36), P(1.08, 0.5)],
  [P(0.2, -0.06), P(0.22, 0.4), P(0.5, 0.7), P(0.78, 0.4), P(0.8, -0.08)],
];

/* ---------------- הכנת שלב ---------------- */
export const isBonusLevel = (level: number) => level % 4 === 3;

export function newGame(): Game {
  const g = { level: 1, score: 0, lives: 3, extraGiven: false, t: 0 } as Game;
  setupLevel(g);
  return g;
}

export function setupLevel(g: Game) {
  g.bonus = isBonusLevel(g.level);
  g.bonusHits = 0;
  g.enemies = [];
  let id = 0;
  ROWS.forEach((row, r) => { for (let c = 0; c < row.cols; c++) g.enemies.push({ id: id++, kind: row.kind, hp: row.kind === 0 ? 2 : 1, r, c, x: -40, y: -40, state: "wait", delay: 0, path: null, dist: 0, shots: 0 }); });
  // חלוקה ל-5 להקות של 8: כל להקה נכנסת במסלול אחר, זוגות מתחלפים בין צד ימין לשמאל
  const order = [...g.enemies].sort((a, b) => (a.r === 0 ? -1 : 0) - (b.r === 0 ? -1 : 0) || a.r - b.r || a.c - b.c);
  order.forEach((e, i) => {
    const group = Math.floor(i / 8), k = i % 8;
    const lib = g.bonus ? PASS : ENTRY;
    const base = lib[(group + g.level) % lib.length];
    const pts = (k % 2 === 1) !== (group % 2 === 1) ? mirror(base) : base;
    e.path = spline(pts);
    e.delay = 0.6 + group * (g.bonus ? 2.6 : 2.4) + Math.floor(k / 2) * 0.17;
    e.escape = g.bonus;
  });
  g.bonusTotal = g.enemies.length;
  resetRound(g);
}

function resetRound(g: Game) {
  g.player = { x: W / 2, move: 0 };
  g.fireHeld = false; g.cooldown = 0;
  g.shots = []; g.enemyShots = []; g.blasts = [];
  g.diveClock = 0;
  g.state = "ready"; g.stateT = 0;
}

export const alive = (g: Game) => g.enemies.filter((e) => e.state !== "dead");
export const points = (e: Enemy) => {
  const diving = e.state === "dive" || e.state === "enter" || e.state === "toSlot";
  return [diving ? 400 : 150, diving ? 160 : 80, diving ? 100 : 50][e.kind];
};

export function movePlayerBy(g: Game, dx: number) {
  g.player.x = Math.max(PLAYER_W / 2 + 3, Math.min(W - PLAYER_W / 2 - 3, g.player.x + dx));
}

export function fire(g: Game): boolean {
  if (g.state !== "play" || g.cooldown > 0 || g.shots.length >= 2) return false;
  g.shots.push({ x: g.player.x, y: PLAYER_Y - 8, vx: 0, vy: -SHOT_SPEED });
  g.cooldown = 0.2;
  return true;
}

/* ---------------- צלילה ---------------- */
function divePath(from: Pt, px: number, side: number): Pt[] {
  return spline([
    from,
    { x: from.x + side * 16, y: from.y - 14 },
    { x: from.x + side * 30, y: from.y + 8 },
    { x: Math.max(14, Math.min(W - 14, px + side * 34)), y: H * 0.5 },
    { x: Math.max(14, Math.min(W - 14, px - side * 24)), y: H * 0.76 },
    { x: px + side * 10, y: H + 24 },
  ], 12);
}

function startDive(g: Game, rnd: () => number): boolean {
  const inForm = g.enemies.filter((e) => e.state === "form");
  if (!inForm.length) return false;
  // לרוב חייזר מהשורות התחתונות; לפעמים מפקד עם עד שני מלווים
  const commanders = inForm.filter((e) => e.kind === 0);
  const lead = commanders.length && rnd() < 0.3 ? commanders[Math.floor(rnd() * commanders.length)] : inForm[Math.floor(rnd() * inForm.length)];
  const side = lead.c < (ROWS[lead.r].cols - 1) / 2 ? -1 : 1;
  const squad = [lead];
  if (lead.kind === 0) {
    const escorts = inForm.filter((e) => e.r === 1 && Math.abs(e.c - (lead.c * 2 + 0.5)) <= 1.5).slice(0, 2);
    squad.push(...escorts);
  }
  const shotsLeft = Math.min(3, 1 + Math.floor(g.level / 2));
  squad.forEach((e, i) => {
    const off = i === 0 ? 0 : i === 1 ? -14 : 14;
    e.state = "dive"; e.dist = 0; e.shots = shotsLeft;
    e.path = divePath({ x: e.x, y: e.y }, g.player.x + off, side);
  });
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
  }

  // יריות השחקן
  for (const s of g.shots) s.y += s.vy * dt;
  g.shots = g.shots.filter((s) => s.y > -8);

  // חייזרים
  const allInPlace = g.enemies.every((e) => e.state === "dead" || e.state === "form");
  for (const e of g.enemies) {
    if (e.state === "dead") continue;
    if (e.state === "wait") { e.delay -= dt; if (e.delay <= 0) { e.state = "enter"; e.dist = 0; } else continue; }
    if (e.state === "enter" || e.state === "dive") {
      e.dist += FLY_SPEED * (e.state === "dive" ? 1 + Math.min(0.5, g.level * 0.05) : 1) * dt;
      const pt = along(e.path!, e.dist);
      if (pt) { e.x = pt.x; e.y = pt.y; }
      else if (e.escape) { e.state = "dead"; } // בונוס: יצא מהמסך
      else if (e.state === "enter") e.state = "toSlot";
      else { const s = slotPos(g, e); e.x = s.x; e.y = -12; e.state = "return"; } // סיים צלילה — חוזר מלמעלה
      // ירי בזמן תקיפה (לא בשלב בונוס): פעם-פעמיים באמצע המסך
      if (!g.bonus && e.state === "dive" && e.shots > 0 && e.y > H * 0.28 && e.y < H * 0.62 && rnd() < dt * 1.6) {
        e.shots--;
        const vx = Math.max(-45, Math.min(45, (p.x - e.x) * 0.5));
        g.enemyShots.push({ x: e.x, y: e.y + 5, vx, vy: ENEMY_SHOT_SPEED + g.level * 4 });
        ev.push("enemy-shot");
      }
      // ירי בזמן כניסה, משלב 2
      if (!g.bonus && e.state === "enter" && g.level >= 2 && e.y > 40 && e.y < H * 0.5 && rnd() < dt * 0.12) {
        g.enemyShots.push({ x: e.x, y: e.y + 5, vx: 0, vy: ENEMY_SHOT_SPEED }); ev.push("enemy-shot");
      }
    }
    if (e.state === "toSlot" || e.state === "return") {
      const s = slotPos(g, e), dx = s.x - e.x, dy = s.y - e.y, d = Math.hypot(dx, dy), stepLen = FLY_SPEED * 1.15 * dt;
      if (d <= stepLen) { e.x = s.x; e.y = s.y; e.state = "form"; } else { e.x += (dx / d) * stepLen; e.y += (dy / d) * stepLen; }
    }
    if (e.state === "form") { const s = slotPos(g, e); e.x = s.x; e.y = s.y; }
  }

  // צלילות: רק אחרי שכל הלהקות נכנסו (ולא בשלב בונוס)
  if (!g.bonus && g.state === "play" && allInPlace) {
    g.diveClock += dt;
    const every = Math.max(1.1, 3.2 - g.level * 0.22);
    const maxDiving = Math.min(5, 2 + Math.floor(g.level / 2));
    const diving = g.enemies.filter((e) => e.state === "dive" || e.state === "return").length;
    if (g.diveClock >= every && diving < maxDiving) { g.diveClock = 0; if (startDive(g, rnd)) ev.push("dive"); }
  } else if (!g.bonus && g.state === "play") {
    // גם בזמן שהמערך נבנה — מדי פעם צלילה של חייזר בודד (משלב 2)
    g.diveClock += dt;
    if (g.level >= 2 && g.diveClock > 5) { g.diveClock = 0; if (startDive(g, rnd)) ev.push("dive"); }
  }

  // פגיעות ביריות השחקן
  for (const s of g.shots) {
    for (const e of g.enemies) {
      if (e.state === "dead" || e.state === "wait") continue;
      if (Math.abs(s.x - e.x) <= HIT_R && Math.abs(s.y - e.y) <= HIT_R) {
        s.y = -100;
        if (e.hp > 1) { e.hp--; ev.push("armor"); break; }
        const pts = points(e);
        e.state = "dead"; g.score += pts;
        if (g.bonus) g.bonusHits++;
        g.blasts.push({ x: e.x, y: e.y, until: g.t + 0.35, big: e.kind === 0 });
        if (e.kind === 0 && pts >= 400) g.blasts.push({ x: e.x, y: e.y - 8, until: g.t + 0.9, text: String(pts) });
        ev.push(e.kind === 0 ? "kill" : "hit");
        break;
      }
    }
  }
  g.shots = g.shots.filter((s) => s.y > -50);

  // יריות האויב
  for (const s of g.enemyShots) { s.x += s.vx * dt; s.y += s.vy * dt; }
  g.enemyShots = g.enemyShots.filter((s) => s.y < H + 6 && s.x > -6 && s.x < W + 6);

  // פגיעה בתותח: ירייה או התנגשות עם חייזר צולל
  if (g.state === "play") {
    const hitShot = g.enemyShots.find((s) => Math.abs(s.x - p.x) <= PLAYER_W / 2 && s.y >= PLAYER_Y - 6 && s.y <= PLAYER_Y + 6);
    const crash = g.enemies.find((e) => (e.state === "dive" || e.state === "enter") && !g.bonus && Math.abs(e.x - p.x) < 10 && Math.abs(e.y - PLAYER_Y) < 9);
    if (hitShot || crash) {
      if (crash) { crash.state = "dead"; g.score += points(crash); }
      g.lives--; g.state = "hit"; g.stateT = 0;
      g.blasts.push({ x: p.x, y: PLAYER_Y, until: g.t + 1.4, big: true });
      g.enemyShots = []; g.shots = [];
      ev.push("player-hit");
    }
  }
  if (g.state === "hit" && g.stateT > 2) {
    if (g.lives <= 0) { g.state = "over"; g.stateT = 0; ev.push("over"); }
    else {
      // תותח חדש — מחכים שהחייזרים הצוללים יחזרו למערך
      const busy = g.enemies.some((e) => e.state === "dive");
      if (!busy) { g.state = "play"; g.stateT = 0; p.x = W / 2; }
    }
  }

  if (!g.extraGiven && g.score >= 20000) { g.extraGiven = true; g.lives++; ev.push("extra-life"); }

  // סוף שלב
  if (g.state === "play" && g.enemies.every((e) => e.state === "dead")) {
    g.stateT = 0; g.shots = []; g.enemyShots = [];
    if (g.bonus) {
      const perfect = g.bonusHits === g.bonusTotal;
      const bonus = perfect ? 10000 : g.bonusHits * 100;
      g.score += bonus;
      g.state = "bonus-result";
      ev.push(perfect ? "perfect" : "bonus-end");
    } else { g.state = "cleared"; ev.push("level"); }
  }
  return ev;
}
