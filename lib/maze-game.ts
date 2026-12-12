/**
 * "מבוך הזלילה" — משחק מבוך מקורי: אוספים נקודות, נמנעים מהרודפים, ואבני כוח הופכות אותם לפגיעים לזמן קצר.
 * מחזור של 4 שלבים: שני שלבים רגילים → "מרוץ מטבעות" (בונוס על זמן, בלי רודפים) → "חושך" (רואים רק סביב הזוללון, ורודף חמישי).
 * פריטים מופיעים במבוך לזמן קצר: טורבו, קפאון, מגנט ומגן. משלב 5 מצטרף "צל" — רודף חמישי שמאיץ כשהוא רחוק.
 * מנוע טהור (בלי ציור ובלי סאונד): תזוזה על רשת, בינה של הרודפים, שלבים, ניקוד וחיים. נבדק ב-tests/maze-game.test.mts.
 */

export const MAZE = [
  "###################",
  "#o.......#.......o#",
  "#.##.###.#.###.##.#",
  "#.##.#.......#.##.#",
  "#....#.#####.#....#",
  "##.#...#...#...#.##",
  "##.#.###.#.###.#.##",
  "#.................#",
  "#.##..###-###..##.#",
  "......#     #......",
  "#.##..#######..##.#",
  "#.................#",
  "##.#.###.#.###.#.##",
  "#..#.....#.....#..#",
  "#.##.###.#.###.##.#",
  "#....#...P...#....#",
  "#.##.#.#####.#.##.#",
  "#.##...#...#...##.#",
  "#.####.#.#.#.####.#",
  "#o.......#.......o#",
  "###################",
];

/** מבוך "גבעות" — מקורי */
const MAZE_B = [
  "###################",
  "#o...............o#",
  "#.##.####.####.##.#",
  "#.##...........##.#",
  "#....##.###.##....#",
  "##.#.##.....##.#.##",
  "##.#....#.#....#.##",
  "#.................#",
  "#.##..###-###..##.#",
  "......#     #......",
  "#.##..#######..##.#",
  "#.................#",
  "##.#.###.#.###.#.##",
  "#....#.......#....#",
  "#.##.#.##.##.#.##.#",
  "#.##.....P.....##.#",
  "#....#.#####.#....#",
  "#.##.#.......#.##.#",
  "#.##...##.##...##.#",
  "#o...#.......#...o#",
  "###################",
];

/** מבוך "מגדלים" — מקורי */
const MAZE_C = [
  "###################",
  "#o..#.........#..o#",
  "#.#.#.###.###.#.#.#",
  "#.#.#.#.....#.#.#.#",
  "#.......#.#.......#",
  "###.###.#.#.###.###",
  "#.......#.#.......#",
  "#.................#",
  "#.##..###-###..##.#",
  "......#     #......",
  "#.##..#######..##.#",
  "#.................#",
  "#.#.##.#####.##.#.#",
  "#.#....#...#....#.#",
  "#.##.#.#.#.#.#.##.#",
  "#....#...P...#....#",
  "##.#.####.####.#.##",
  "#..#...........#..#",
  "#.##.###.#.###.##.#",
  "#o.......#.......o#",
  "###################",
];

/** מבוך "יהלום" — מקורי */
const MAZE_D = [
  "###################",
  "#o...............o#",
  "#.##.#.##.##.#.##.#",
  "#.##.#.##.##.#.##.#",
  "#....#.......#....#",
  "#.##.###.#.###.##.#",
  "#.#......#......#.#",
  "#.................#",
  "#.##..###-###..##.#",
  "......#     #......",
  "#.##..#######..##.#",
  "#.................#",
  "#.#.###.###.###.#.#",
  "#........#........#",
  "###.##.#.#.#.##.###",
  "#...#..#.P.#..#...#",
  "#.#.#.##.#.##.#.#.#",
  "#.#......#......#.#",
  "#.####.#.#.#.####.#",
  "#o.......#.......o#",
  "###################",
];

/**
 * המבוכים מתחלפים כל שני שלבים: 1–2 קלאסי, 3–4 גבעות, 5–6 מגדלים, 7–8 יהלום, ואז חוזר חלילה.
 * לכולם אותו בית, שער, נקודת התחלה ומנהרה, וכולם נבדקים (הכל נגיש, בלי מבוי סתום).
 */
export const MAZES = [MAZE, MAZE_B, MAZE_C, MAZE_D];
export const MAZE_NAMES = ["קלאסי", "גבעות", "מגדלים", "יהלום"];
export const mazeIndex = (level: number) => Math.floor((level - 1) / 2) % MAZES.length;
/** המבוך הפעיל של המשחק שרץ כרגע (נקבע בתחילת כל step ובהכנת שלב) */
let CUR: string[] = MAZE;
export const mazeOf = (g: { maze?: number }) => MAZES[g.maze ?? 0] ?? MAZE;
export const COLS = MAZE[0].length;
export const ROWS = MAZE.length;
const GATE = { r: 8, c: 9 };
const HOUSE = { r: 9, c: 9 };
const PLAYER_START = { r: 15, c: 9 };
const BONUS_SPOT = { r: 11, c: 9 };

export type Dir = "up" | "down" | "left" | "right" | "none";
const V: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], none: [0, 0] };
const OPP: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left", none: "none" };
const ORDER: Dir[] = ["up", "left", "down", "right"];

export type Mover = { x: number; y: number; dir: Dir };
export type ChaserMode = "house" | "leaving" | "chase" | "scatter" | "fright" | "eyes";
export type Chaser = Mover & { id: number; name: string; color: string; mode: ChaserMode; releaseAt: number; corner: { r: number; c: number } };
export type Event = "pellet" | "power" | "eat-chaser" | "death" | "level" | "bonus" | "extra-life" | "coin" | "item" | "shield-break" | "all-four" | "bonus-end" | "perfect";
export type Stage = "normal" | "coins" | "dark";
export type ItemType = "speed" | "freeze" | "magnet" | "shield";
export const ITEM_TIME: Record<ItemType, number> = { speed: 8, freeze: 5, magnet: 10, shield: 0 };
export const COIN_TIME = 32;
/** שלב 3, 7, 11… — מרוץ מטבעות; 4, 8, 12… — חושך */
export const stageOf = (level: number): Stage => (level % 4 === 3 ? "coins" : level % 4 === 0 ? "dark" : "normal");

export type Game = {
  level: number;
  maze: number; // אינדקס ב-MAZES
  score: number;
  lives: number;
  pellets: Set<string>;
  powers: Set<string>;
  player: Mover & { want: Dir; mouth: number };
  chasers: Chaser[];
  t: number; // זמן בשלב (שניות)
  modeClock: number;
  fright: number; // שניות שנותרו
  chain: number; // רודפים שנאכלו באותה אבן כוח
  state: "ready" | "play" | "dying" | "cleared" | "bonus-result" | "over";
  stateT: number;
  bonus: { x: number; y: number; until: number; value: number } | null;
  bonusSpawned: number;
  extraGiven: number;
  stage: Stage;
  hunter: boolean; // רודף חמישי
  timer: number; // מרוץ מטבעות: שניות שנותרו
  coinsTotal: number;
  item: { r: number; c: number; type: ItemType; until: number } | null;
  itemClock: number;
  effects: { speed: number; freeze: number; magnet: number };
  shield: boolean;
  popups: { x: number; y: number; text: string; until: number }[];
};

const key = (r: number, c: number) => `${r},${c}`;
export const isWall = (r: number, c: number, m: string[] = CUR) => {
  if (r < 0 || r >= ROWS) return true;
  const ch = m[r][((c % COLS) + COLS) % COLS];
  return ch === "#";
};
const isGate = (r: number, c: number) => r === GATE.r && c === GATE.c;

/** אפשר לעבור לתא? שער הבית — רק לרודפים שיוצאים או חוזרים */
function open(r: number, c: number, throughGate: boolean) {
  if (isWall(r, c)) return false;
  if (isGate(r, c)) return throughGate;
  // הבית סגור לשחקן
  if (!throughGate && r === HOUSE.r && c >= 7 && c <= 11) return false;
  return true;
}

const CHASERS = [
  { name: "להבה", color: "#ef5350", corner: { r: -2, c: COLS - 2 } },
  { name: "ורדה", color: "#f06292", corner: { r: -2, c: 1 } },
  { name: "טורקיז", color: "#26c6da", corner: { r: ROWS + 1, c: COLS - 1 } },
  { name: "ענבר", color: "#ffb74d", corner: { r: ROWS + 1, c: 0 } },
  { name: "צל", color: "#a78bfa", corner: { r: ROWS + 1, c: 9 } },
];

export function newGame(): Game {
  const g = { level: 1, score: 0, lives: 3, extraGiven: 0, shield: false } as Game;
  setupLevel(g);
  return g;
}

export function setupLevel(g: Game) {
  g.maze = mazeIndex(g.level);
  g.stage = stageOf(g.level);
  g.hunter = g.stage === "dark" || (g.stage === "normal" && g.level >= 5);
  CUR = mazeOf(g);
  g.pellets = new Set();
  g.powers = new Set();
  CUR.forEach((row, r) => [...row].forEach((ch, c) => {
    // במרוץ המטבעות: מטבע בכל תא שני (בדוגמת שחמט) ובמקום אבני הכוח
    if (g.stage === "coins") { if ((ch === "." && (r + c) % 2 === 0) || ch === "o") g.pellets.add(key(r, c)); return; }
    if (ch === ".") g.pellets.add(key(r, c));
    if (ch === "o") g.powers.add(key(r, c));
  }));
  g.coinsTotal = g.pellets.size;
  g.timer = COIN_TIME;
  g.bonusSpawned = 0;
  resetPositions(g);
}

export function resetPositions(g: Game) {
  g.player = { x: PLAYER_START.c + 0.5, y: PLAYER_START.r + 0.5, dir: "left", want: "left", mouth: 0 };
  g.item = null; g.itemClock = 0;
  g.effects = { speed: 0, freeze: 0, magnet: 0 };
  g.chasers = CHASERS.slice(0, g.hunter ? 5 : 4).map((d, i) => ({
    id: i, ...d,
    x: (i === 0 && g.stage !== "coins" ? GATE.c : 7 + i) + 0.5,
    y: (i === 0 && g.stage !== "coins" ? GATE.r - 1 : HOUSE.r) + 0.5,
    dir: i === 0 ? "left" : "up",
    mode: g.stage === "coins" ? "house" : i === 0 ? "scatter" : "house",
    releaseAt: g.stage === "coins" ? Infinity : [0, 4, 9, 14, 18][i] / Math.min(2, 1 + (g.level - 1) * 0.15),
  }));
  g.t = 0; g.modeClock = 0; g.fright = 0; g.chain = 0;
  g.state = "ready"; g.stateT = 0; g.bonus = null; g.popups = [];
}

/* ---------------- מהירויות (תאים לשנייה) — מכוונות לרמה נוחה: השחקן מהיר בבירור מהרודפים ---------------- */
const lv = (g: Game) => Math.min(g.level - 1, 8);
/** מקדם מהירות כללי למשחק (0.8 = איטי ב-20% מהגרסה הקודמת) */
const PACE = 0.8;
export const playerSpeed = (g: Game) => (7.6 + lv(g) * 0.2) * PACE * (g.effects?.speed > 0 ? 1.35 : 1);
const chaserSpeed = (g: Game, ch: Chaser) => chaserBase(g, ch) * PACE;
const chaserBase = (g: Game, ch: Chaser) => {
  if (ch.mode === "eyes") return 14;
  if (ch.mode === "fright") return 3.8;
  if (ch.mode === "house" || ch.mode === "leaving") return 3.5;
  const inTunnel = Math.floor(ch.y) === 9 && (ch.x < 4 || ch.x > COLS - 4);
  if (inTunnel) return 3.6;
  const base = 5.7 + lv(g) * 0.3;
  // כשנשארו מעט נקודות — כולם מאיצים; "צל" מאיץ כשהוא רחוק מהזוללון
  const few = g.pellets.size + g.powers.size < 25 ? 1.12 : 1;
  const far = ch.id === 4 && Math.hypot(ch.x - g.player.x, ch.y - g.player.y) > 8 ? 1.3 : 1;
  return base * few * far;
};
export const frightTime = (g: Game) => Math.max(3, 9 - (g.level - 1) * 0.5);

/** לוח זמנים: פיזור/מרדף מתחלפים, ואחרי כ-60 שניות — מרדף בלבד */
const SCHEDULE: [ChaserMode, number][] = [["scatter", 9], ["chase", 16], ["scatter", 9], ["chase", 16], ["scatter", 7], ["chase", Infinity]];
function scheduledMode(t: number): ChaserMode {
  let acc = 0;
  for (const [m, d] of SCHEDULE) { acc += d; if (t < acc) return m; }
  return "chase";
}

/* ---------------- תזוזה על הרשת ---------------- */

const cell = (v: number) => Math.floor(v);
const center = (v: number) => Math.floor(v) + 0.5;

/** מקדם את התנועה; בכל מרכז תא — קורא ל-decide לבחירת כיוון. מחזיר את התאים שבמרכזם עבר */
function advance(m: Mover, dist: number, gate: boolean, decide: (r: number, c: number) => Dir) {
  const passed: [number, number][] = [];
  let left = dist;
  let guard = 0;
  while (left >= 0 && guard++ < 20) {
    const [dx, dy] = V[m.dir];
    if (m.dir === "none") {
      // עומד במרכז תא — נסה לבחור כיוון
      const nd = decide(cell(m.y), cell(m.x));
      if (nd === "none" || left <= 1e-6) { if (nd !== "none") m.dir = nd; return passed; }
      m.dir = nd; continue;
    }
    // מרחק עד מרכז התא הבא בכיוון התנועה
    const cx = center(m.x), cy = center(m.y);
    let toCenter = dx ? (cx - m.x) * dx : (cy - m.y) * dy;
    if (toCenter <= 1e-6) toCenter += 1;
    // מגיעים בדיוק (או כמעט) למרכז — מחליטים שם; אחרת היינו עוברים אותו בלי לעצור
    if (left < toCenter - 1e-6) { m.x += dx * left; m.y += dy * left; break; }
    m.x += dx * toCenter; m.y += dy * toCenter; left = Math.max(0, left - toCenter);
    m.x = Math.round(m.x * 2) / 2; m.y = Math.round(m.y * 2) / 2;
    // מנהרה
    if (m.x < -0.5) m.x += COLS; if (m.x > COLS + 0.5) m.x -= COLS;
    const r = cell(m.y), c = cell(m.x);
    passed.push([r, c]);
    const nd = decide(r, c);
    m.dir = nd;
    if (nd !== "none") {
      const [ndx, ndy] = V[nd];
      if (!open(r + ndy, c + ndx, gate)) m.dir = "none";
    }
    if (left <= 1e-6) break;
  }
  return passed;
}

/* ---------------- בינה של הרודפים ---------------- */

function targetOf(g: Game, ch: Chaser): { r: number; c: number } {
  const p = g.player, pr = cell(p.y), pc = cell(p.x);
  const [pdx, pdy] = V[p.dir === "none" ? p.want : p.dir];
  if (ch.mode === "scatter") return ch.corner;
  switch (ch.id) {
    case 0: return { r: pr, c: pc }; // רודף ישירות
    case 1: return { r: pr + pdy * 4, c: pc + pdx * 4 }; // חוסם מלפנים
    case 2: { // מאגף: ההיפוך של "להבה" סביב נקודה שתי משבצות לפני השחקן
      const a = g.chasers[0], ax = cell(a.x), ay = cell(a.y);
      const px = pc + pdx * 2, py = pr + pdy * 2;
      return { r: py + (py - ay), c: px + (px - ax) };
    }
    case 4: return { r: pr, c: pc }; // צל: רודף ישירות (ומאיץ כשרחוק)
    default: { // ביישן: רודף מרחוק, נסוג כשמתקרב
      const d = Math.hypot(pr - cell(ch.y), pc - cell(ch.x));
      return d > 7 ? { r: pr, c: pc } : ch.corner;
    }
  }
}

function chooseDir(g: Game, ch: Chaser, r: number, c: number, rnd: () => number): Dir {
  const gate = ch.mode === "eyes" || ch.mode === "leaving";
  const opts = ORDER.filter((d) => d !== OPP[ch.dir] && open(r + V[d][1], c + V[d][0], gate));
  if (!opts.length) return OPP[ch.dir];
  if (ch.mode === "fright") return opts[Math.floor(rnd() * opts.length)];
  let target: { r: number; c: number };
  if (ch.mode === "eyes") target = { r: HOUSE.r, c: HOUSE.c };
  else if (ch.mode === "leaving") target = { r: GATE.r - 1, c: GATE.c };
  else target = targetOf(g, ch);
  let best = opts[0], bd = Infinity;
  for (const d of opts) {
    const nr = r + V[d][1], nc = c + V[d][0];
    const dd = (nr - target.r) ** 2 + (nc - target.c) ** 2;
    if (dd < bd) { bd = dd; best = d; }
  }
  return best;
}

/* ---------------- צעד משחק ---------------- */

export const BONUS_VALUES = [100, 300, 500, 700, 1000, 2000, 3000, 5000];

export function step(g: Game, dt: number, rnd: () => number = Math.random): Event[] {
  CUR = mazeOf(g);
  const ev: Event[] = [];
  g.stateT += dt;
  g.popups = g.popups.filter((p) => p.until > g.stateT || g.state !== "play");
  if (g.state === "ready") { if (g.stateT > 2) { g.state = "play"; g.stateT = 0; } return ev; }
  if (g.state === "dying") {
    if (g.stateT > 1.6) {
      if (g.lives <= 0) { g.state = "over"; g.stateT = 0; } else resetPositions(g);
    }
    return ev;
  }
  if (g.state === "cleared") { if (g.stateT > 2) { g.level++; setupLevel(g); } return ev; }
  if (g.state === "bonus-result") { if (g.stateT > 3.2) { g.level++; setupLevel(g); } return ev; }
  if (g.state === "over") return ev;

  g.t += dt;
  for (const k of ["speed", "freeze", "magnet"] as const) g.effects[k] = Math.max(0, g.effects[k] - dt);
  if (g.stage === "coins") {
    g.timer = Math.max(0, g.timer - dt);
    if (g.timer <= 0) { g.state = "bonus-result"; g.stateT = 0; ev.push("bonus-end"); return ev; }
  }
  if (g.fright > 0) { g.fright -= dt; if (g.fright <= 0) { g.fright = 0; g.chain = 0; for (const ch of g.chasers) if (ch.mode === "fright") ch.mode = scheduledMode(g.modeClock); } }
  else g.modeClock += dt;

  // שחקן: פנייה מוקדמת — הכיוון המבוקש נשמר ומבוצע במרכז התא הקרוב שבו אפשר
  const p = g.player;
  if (p.want !== "none" && p.want === OPP[p.dir]) p.dir = p.want; // היפוך מיידי
  const passed = advance(p, playerSpeed(g) * dt, false, (r, c) => {
    if (p.want !== "none" && open(r + V[p.want][1], c + V[p.want][0], false)) return p.want;
    if (p.dir !== "none" && open(r + V[p.dir][1], c + V[p.dir][0], false)) return p.dir;
    return "none";
  });
  if (p.dir !== "none") p.mouth += dt * 10;
  // אכילה: גם בתאים שעבר בהם בצעד הזה
  const here: [number, number] = [cell(p.y), cell(p.x)];
  const reach: [number, number][] = [...passed, here];
  // מגנט: אוסף נקודות במרחק של עד 2 תאים
  if (g.effects.magnet > 0) for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) if (Math.abs(dr) + Math.abs(dc) <= 2) reach.push([here[0] + dr, here[1] + dc]);
  for (const [r, c] of reach) {
    const k = key(r, ((c % COLS) + COLS) % COLS);
    if (g.pellets.delete(k)) { if (g.stage === "coins") { g.score += 20; ev.push("coin"); } else { g.score += 10; ev.push("pellet"); } }
    if (g.powers.delete(k)) {
      g.score += 50; ev.push("power");
      g.fright = frightTime(g); g.chain = 0;
      for (const ch of g.chasers) if (ch.mode === "chase" || ch.mode === "scatter") { ch.mode = "fright"; ch.dir = OPP[ch.dir]; }
    }
  }
  // פריטים: מופיעים בתא פנוי אקראי כל ~16 שניות, ונעלמים אחרי 10 שניות
  if (g.stage !== "coins") {
    g.itemClock += dt;
    if (g.item && g.t > g.item.until) g.item = null;
    if (!g.item && g.itemClock > 16) {
      g.itemClock = 0;
      const free: [number, number][] = [];
      CUR.forEach((row, r) => [...row].forEach((ch, c) => { if ((ch === "." || ch === " ") && r !== 9 && !(r === 8 && c === 9) && Math.hypot(r + 0.5 - p.y, c + 0.5 - p.x) > 5 && c > 0 && c < COLS - 1) free.push([r, c]); }));
      if (free.length) { const [r, c] = free[Math.floor(rnd() * free.length)]; g.item = { r, c, type: (["speed", "freeze", "magnet", "shield"] as ItemType[])[Math.floor(rnd() * 4)], until: g.t + 10 }; }
    }
    if (g.item && cell(p.y) === g.item.r && cell(p.x) === g.item.c) {
      const it = g.item; g.item = null;
      g.score += 100; ev.push("item");
      if (it.type === "shield") g.shield = true; else g.effects[it.type] = ITEM_TIME[it.type];
      g.popups.push({ x: it.c + 0.5, y: it.r + 0.5, text: ITEM_NAMES[it.type], until: g.stateT + 1.2 });
    }
  }
  // בונוס: מופיע אחרי 70 ו-150 נקודות שנאספו
  const eaten = 197 - g.pellets.size - g.powers.size;
  if (g.stage !== "coins" && (eaten >= 70 && g.bonusSpawned === 0) || (eaten >= 150 && g.bonusSpawned === 1)) {
    g.bonusSpawned++;
    g.bonus = { x: BONUS_SPOT.c + 0.5, y: BONUS_SPOT.r + 0.5, until: g.t + 9, value: BONUS_VALUES[Math.min(g.level - 1, BONUS_VALUES.length - 1)] };
  }
  if (g.bonus) {
    if (g.t > g.bonus.until) g.bonus = null;
    else if (Math.hypot(p.x - g.bonus.x, p.y - g.bonus.y) < 0.6) {
      g.score += g.bonus.value; ev.push("bonus");
      g.popups.push({ x: g.bonus.x, y: g.bonus.y, text: String(g.bonus.value), until: g.stateT + 1.2 });
      g.bonus = null;
    }
  }
  if (g.score >= 10000 + g.extraGiven * 30000) { g.extraGiven++; g.lives++; ev.push("extra-life"); }

  // רודפים
  const sched = scheduledMode(g.modeClock);
  for (const ch of g.chasers) {
    if (ch.mode === "house") {
      if (g.t >= ch.releaseAt) ch.mode = "leaving";
      else { ch.y = HOUSE.r + 0.5 + Math.sin(g.t * 6 + ch.id) * 0.15; continue; }
    }
    if (ch.mode === "leaving") {
      // יציאה מהבית: קודם למרכז, ואז דרך השער למעלה
      const tx = GATE.c + 0.5;
      if (Math.abs(ch.x - tx) > 0.05) { ch.x += Math.sign(tx - ch.x) * Math.min(Math.abs(tx - ch.x), 3.5 * dt); continue; }
      ch.x = tx; ch.y -= 3.5 * dt;
      if (ch.y <= GATE.r - 0.5) { ch.y = GATE.r - 0.5; ch.dir = "left"; ch.mode = g.fright > 0 ? "fright" : sched; }
      continue;
    }
    if ((ch.mode === "chase" || ch.mode === "scatter") && ch.mode !== sched) { ch.mode = sched; ch.dir = OPP[ch.dir]; }
    if (ch.mode === "eyes" && Math.abs(ch.x - (HOUSE.c + 0.5)) < 0.3 && Math.abs(ch.y - (HOUSE.r + 0.5)) < 0.3) {
      ch.x = HOUSE.c + 0.5; ch.y = HOUSE.r + 0.5; ch.mode = "leaving"; continue;
    }
    if (ch.dir === "none") ch.dir = "left";
    if (g.effects.freeze > 0 && ch.mode !== "eyes") continue; // קפאון
    advance(ch, chaserSpeed(g, ch) * dt, ch.mode === "eyes", (r, c) => chooseDir(g, ch, r, c, rnd));
  }

  // התנגשויות
  for (const ch of g.chasers) {
    if (ch.mode === "house" || ch.mode === "leaving" || ch.mode === "eyes") continue;
    if (Math.hypot(p.x - ch.x, p.y - ch.y) < 0.55) {
      if (ch.mode === "fright") {
        const pts = 200 * 2 ** Math.min(3, g.chain); g.chain++;
        g.score += pts; ch.mode = "eyes"; ev.push("eat-chaser");
        g.popups.push({ x: ch.x, y: ch.y, text: String(pts), until: g.stateT + 1 });
        if (g.chain === 4) { g.score += 2000; ev.push("all-four"); g.popups.push({ x: ch.x, y: ch.y - 1, text: "כולם! 2000", until: g.stateT + 1.6 }); }
      } else if (g.effects.freeze > 0) {
        continue; // רודף קפוא לא מזיק
      } else if (g.shield) {
        g.shield = false; ch.mode = "eyes"; ev.push("shield-break");
        g.popups.push({ x: p.x, y: p.y, text: "המגן הציל!", until: g.stateT + 1.2 });
      } else {
        g.lives--; g.state = "dying"; g.stateT = 0; ev.push("death");
        return ev;
      }
    }
  }

  if (g.pellets.size === 0 && g.powers.size === 0) {
    g.stateT = 0;
    if (g.stage === "coins") { g.score += 5000 + Math.ceil(g.timer) * 100; g.state = "bonus-result"; ev.push("perfect"); }
    else { g.state = "cleared"; ev.push("level"); }
  }
  return ev;
}

export const ITEM_NAMES: Record<ItemType, string> = { speed: "טורבו!", freeze: "קפאון!", magnet: "מגנט!", shield: "מגן!" };

export const setWant = (g: Game, d: Dir) => { g.player.want = d; };

/** שמירת משחק (למשל כשיוצאים מהדף) — Set-ים הופכים למערכים */
export function serializeGame(g: Game): string {
  return JSON.stringify({ v: 2, ...g, pellets: [...g.pellets], powers: [...g.powers], chasers: g.chasers.map((c) => ({ ...c, releaseAt: Number.isFinite(c.releaseAt) ? c.releaseAt : 1e9 })) });
}

/** שחזור משחק שמור; מחזיר null אם המידע פגום, ישן או שהמשחק כבר נגמר */
export function deserializeGame(s: string | null): Game | null {
  if (!s) return null;
  try {
    const o = JSON.parse(s);
    if (o?.v !== 2 || !Array.isArray(o.pellets) || !Array.isArray(o.powers) || !Array.isArray(o.chasers) || o.chasers.length < 4 || !o.player || !o.effects) return null;
    if (!Number.isFinite(o.score) || !Number.isFinite(o.level) || !(o.lives > 0) || o.state === "over") return null;
    delete o.v;
    return { ...o, maze: o.maze ?? mazeIndex(o.level), pellets: new Set(o.pellets), powers: new Set(o.powers) } as Game;
  } catch {
    return null;
  }
}
