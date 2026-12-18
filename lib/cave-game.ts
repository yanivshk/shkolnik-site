/**
 * "מערת הזהב" — משחק פלטפורמה מקורי של חקירת חדרים: 12 חדרים מחוברים (4×3), סולמות וחבלים,
 * מפתחות צבעוניים שפותחים דלתות באותו צבע, מחסומי לייזר מהבהבים, רצפות מתפוררות מעל לבה,
 * חדרים חשוכים (לפיד מאיר), חרב לאויב אחד, ונפילה מגובה רב עולה בחיים. בסוף — גביע הזהב, וקומה קשה יותר.
 * מנוע טהור — בלי DOM — נבדק ב-tests/cave-game.test.mts.
 */

export const T = 20; // גודל אריח
export const COLS = 20, ROWS = 22;
export const RW = COLS * T, RH = ROWS * T; // 400×440
export const TOP = 40; // פס המלאי מעל החדר
export const W = RW, H = RH + TOP;
export const GRID_C = 4, GRID_R = 3;
export const START_ROOM = { c: 1, r: 0 };
export const SAVE_VERSION = 1;

export const PW = 12, PH = 18; // גוף השחקן
export const WALK = 90, CLIMB = 72, JUMP_V = 255, GRAV = 1000, MAX_FALL = 92;

export type KeyColor = "y" | "b" | "r";
export type EnemyKind = "beetle" | "bat" | "spider";
export type EnemyDef = { kind: EnemyKind; a: number; b: number; at: number }; // טווח a..b (אריחים) ועמודה/שורה קבועה
export type RoomDef = { name: string; dark?: boolean; map: string[]; enemies?: EnemyDef[] };

/**
 * מקרא: # סלע · c רצפה מתפוררת · H סולם · | חבל · ^ קוצים · ~ לבה · L פולט לייזר (קרן למטה עד סלע)
 * Y/B/R דלתות · y/b/r מפתחות · $ יהלום · T לפיד · S חרב · + לב · G גביע הזהב
 * פתחים צדדיים בשורות 17–19; מעבר אנכי בסולם באותה עמודה בשני החדרים.
 */
const SOLID_ROW = "####################";
export const ROOMS: RoomDef[][] = [
  [
    { name: "אולם החרב", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#", "#..................#", "#..................#",
      "#..S........$......#",
      "#.######|.######...#",
      "#.......|..........#", "#.......|..........#", "#.......|..........#", "#.......|..........#", "#.......|..........#",
      "#.......|..........#", "#.......|..........#", "#.......|..........#", "#.......|..........#",
      "#.......|...........", "#.......|...........", "#.......|...........",
      SOLID_ROW, SOLID_ROW,
    ], enemies: [{ kind: "beetle", a: 10, b: 17, at: 19 }] },
    { name: "שער המערה", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#",
      "#.....$......$.....#",
      "#..#H####..####H#..#",
      "#...H..........H...#", "#...H..........H...#", "#...H..........H...#", "#...H..........H...#", "#...H..........H...#",
      "#...H..........H...#", "#...H..........H...#", "#...H..........H...#", "#...H..........H...#", "#...H..........H...#",
      "#...H..........H...#",
      "....H..........H....", "....H..........H....", "....H..........H....",
      "#########H##########", "#########H##########",
    ], enemies: [{ kind: "beetle", a: 11, b: 17, at: 19 }] },
    { name: "קרני האור", map: [
      SOLID_ROW, SOLID_ROW,
      "#.......L...L......#", "#..................#",
      "#.........y........#",
      "#....##########H...#",
      "#..............H...#", "#..............H...#", "#..............H...#", "#..............H...#", "#..............H...#", "#..............H...#",
      "#.....L........H...#",
      "#..............H...#", "#..............H...#", "#..............H...#", "#..............H...#",
      "...............H....", "...............H....", "...............H....",
      SOLID_ROW, SOLID_ROW,
    ], enemies: [{ kind: "bat", a: 3, b: 13, at: 9 }] },
    { name: "הדלת הצהובה", map: [
      SOLID_ROW, SOLID_ROW,
      "#.......#..........#",
      "#..T....#..........#",
      "#.####H.#..........#",
      "#.....H.#..........#", "#.....H.#..........#", "#.....H.#..........#", "#.....H.#..........#", "#.....H.#..........#", "#.....H.#..........#",
      "#.....H.#..........#", "#.....H.#..........#", "#.....H.#..........#", "#.....H.#..........#", "#.....H.#..........#", "#.....H.#..........#",
      "......H.Y..........#", "......H.Y..........#", "......H.Y.....$....#",
      "#########H##########", "#########H##########",
    ], enemies: [{ kind: "spider", a: 3, b: 15, at: 13 }] },
  ],
  [
    { name: "בור החבלים", dark: true, map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#",
      "#.b................#",
      "#####..............#",
      "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#",
      "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#",
      "#.....|..|..|..|....", "#.....|..|..|..|....", "#.....|..|..|..|....",
      "#~~~~~~~~~~~~~~~####", SOLID_ROW,
    ], enemies: [{ kind: "bat", a: 4, b: 15, at: 10 }] },
    { name: "האולם המרכזי", map: [
      "#########H##########", "#########H##########",
      "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#",
      "#....$...H...$.....#",
      "#...#####H#####....#",
      "#..|...........|...#", "#..|...........|...#", "#..|...........|...#",
      "#..|.....H.....|...#", "#..|.....H.....|...#", "#..|.....H.....|...#", "#..|.....H.....|...#",
      "...|.....H.....|....", "...|.....H.....|....",
      "...|.^^^^H^^^^.|....",
      "#########H##########", "#########H##########",
    ], enemies: [{ kind: "bat", a: 4, b: 15, at: 11 }] },
    { name: "הגשר המתפורר", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#", "#..................#",
      "#........$.........#",
      "#.......####H......#",
      "#...........H......#", "#...........H......#", "#...........H......#", "#...........H......#", "#...........H......#",
      "#...........H......#", "#...........H......#", "#...........H......#", "#...........H......#", "#...........H......#",
      "............H.....B.", "............H.....B.", "............H.....B.",
      "####cccccc####~~####",
      "####~~~~~~##########",
    ], enemies: [{ kind: "bat", a: 2, b: 16, at: 12 }] },
    { name: "מחבוא המפתח האדום", map: [
      "#########H##########", "#########H##########",
      "#........H.........#", "#........H.........#",
      "#........H.....r...#",
      "#........H....####.#",
      "#........H..|......#", "#........H..|......#", "#........H..|......#", "#........H..|......#", "#........H..|......#",
      "#........H..|......#", "#........H..|......#", "#........H..|......#", "#........H..|......#", "#........H..|......#",
      "#........H..|......#",
      ".........H..|......#", ".........H..|......#", ".........H..|...$..#",
      SOLID_ROW, SOLID_ROW,
    ], enemies: [{ kind: "beetle", a: 13, b: 18, at: 19 }] },
  ],
  [
    { name: "מעיין הלב", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#", "#..................#",
      "#...+..............#",
      "#..#####H..........#",
      "#.......H..........#", "#.......H..........#", "#.......H..........#", "#.......H..........#", "#.......H..........#",
      "#.......H..........#", "#.......H..........#", "#.......H..........#", "#.......H..........#", "#.......H..........#",
      "#.......H...........", "#.......H...........",
      "#.$.....H...........",
      "##########~~########", SOLID_ROW,
    ], enemies: [{ kind: "beetle", a: 1, b: 7, at: 19 }] },
    { name: "מסדרון הלייזרים", dark: true, map: [
      "#########H##########", "#########H##########",
      "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#",
      "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#",
      "#....L...H....L....#",
      "#........H.........#", "#........H.........#",
      ".........H..........", ".........H..........",
      "...$.....H.....$....",
      SOLID_ROW, SOLID_ROW,
    ], enemies: [{ kind: "beetle", a: 0, b: 7, at: 19 }, { kind: "beetle", a: 11, b: 18, at: 19 }] },
    { name: "הדלת האדומה", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#", "#..................#", "#..................#", "#..................#", "#..................#",
      "#..................#", "#..................#", "#..................#", "#..................#", "#..................#", "#..................#",
      "#..................#", "#..................#", "#..................#",
      "..................R.", "..................R.",
      "..........$.......R.",
      "####cccc####~~######",
      "####~~~~############",
    ], enemies: [{ kind: "spider", a: 3, b: 15, at: 14 }, { kind: "bat", a: 2, b: 16, at: 9 }] },
    { name: "היכל הגביע", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#", "#..................#", "#..................#", "#..................#", "#..................#",
      "#..................#", "#..................#", "#..................#", "#..................#", "#..................#", "#..................#",
      "#..................#", "#..................#", "#..................#",
      "...................#", "...................#",
      "........$......G...#",
      SOLID_ROW, SOLID_ROW,
    ] },
  ],
];

/** קומה 2: "מערות הקרח" — חגורות נעות (< >) שדוחפות את החוקר, ומסלול מפתחות חדש */
export const ICE_ROOMS: RoomDef[][] = [
  [
    { name: "בור הקרח", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#",
      "#.b................#",
      "#####..............#",
      "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#",
      "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#", "#.....|..|..|..|...#",
      "#.....|..|..|..|....", "#.....|..|..|..|....", "#.....|..|..|..|....",
      "#^^^^^^^^^^^^^^^####", SOLID_ROW,
    ], enemies: [{ kind: "bat", a: 4, b: 15, at: 12 }] },
    { name: "שער הקרח", map: [
      SOLID_ROW, SOLID_ROW,
      "#.................##", "#.................##", "#.................##",
      "#....$........$...##",
      "#...####....####..##",
      "#..|............|.##", "#..|............|.##", "#..|............|.##", "#..|............|.##", "#..|............|.##",
      "#..|............|.##", "#..|............|.##", "#..|............|.##", "#..|............|.##", "#..|............|.##",
      "...|............|.Y.", "...|............|.Y.", "...|............|.Y.",
      "#########H##########", "#########H##########",
    ], enemies: [{ kind: "beetle", a: 5, b: 14, at: 19 }] },
    { name: "מערות הקרח", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#",
      "#...$..........$...#",
      "#..>>>>H....H<<<<..#",
      "#......H....H......#", "#......H....H......#", "#......H....H......#", "#......H....H......#", "#......H....H......#", "#......H....H......#",
      "#......H....H......#", "#......H....H......#", "#......H....H......#", "#......H....H......#", "#......H....H......#",
      ".......H....H.......", ".......H....H.......", ".......H....H.......",
      "#########H##########", "#########H##########",
    ], enemies: [{ kind: "bat", a: 2, b: 17, at: 10 }] },
    { name: "חגורות הקרח", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#",
      "#.......#......y...#",
      "#........H<<<<<<<<.#",
      "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#",
      "#....L...H....L....#",
      "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#",
      ".........H.........#", ".........H.........#", ".........H.....$...#",
      SOLID_ROW, SOLID_ROW,
    ], enemies: [{ kind: "spider", a: 6, b: 15, at: 12 }] },
  ],
  [
    { name: "מחסן הלפיד", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#",
      "#..r...............#",
      "#.####H............#",
      "#.....H............#", "#.....H............#", "#.....H............#", "#.....H............#", "#.....H............#",
      "#.....H............#", "#.....H............#", "#.....H............#", "#.....H............#",
      "#.....H...L........#",
      "#.....H............#", "#.....H............#",
      "#.....H.............", "#.....H.............", "#.....H......T......",
      SOLID_ROW, SOLID_ROW,
    ], enemies: [{ kind: "spider", a: 5, b: 16, at: 3 }] },
    { name: "המסדרון הכחול", map: [
      "#########H##########", "#########H##########",
      "##.......H.........#", "##.......H.........#", "##.......H.........#", "##.......H.........#", "##.......H.........#",
      "##.......H.........#", "##.......H.........#", "##.......H.........#", "##.......H.........#", "##.......H.........#",
      "##.......H.........#", "##.......H.........#", "##.......H.........#", "##.......H.........#", "##.......H.........#",
      ".B.......H..........", ".B.......H..........",
      ".B...$...H....$.....",
      "####>>>>##<<<<#H####",
      "###############H####",
    ], enemies: [{ kind: "bat", a: 2, b: 17, at: 12 }, { kind: "beetle", a: 10, b: 13, at: 19 }] },
    { name: "צומת הקרח", map: [
      "#########H##########", "#########H##########",
      "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#",
      "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#",
      "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#",
      ".........H..........", ".........H..........",
      "...^.....H.....^....",
      "####H###############",
      "####H###############",
    ], enemies: [{ kind: "bat", a: 2, b: 17, at: 9 }] },
    { name: "מעיין הקרח", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#", "#..................#",
      "#..............+...#",
      "#.............####.#",
      "#............|.....#", "#............|.....#", "#............|.....#", "#............|.....#", "#............|.....#",
      "#............|.....#", "#............|.....#", "#............|.....#", "#............|.....#", "#............|.....#",
      ".............|.....#", ".............|.....#",
      "......$......|.....#",
      SOLID_ROW, SOLID_ROW,
    ], enemies: [{ kind: "beetle", a: 1, b: 11, at: 19 }] },
  ],
  [
    { name: "אוצר הקרח", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#", "#..................#", "#..................#", "#..................#", "#..................#",
      "#..................#", "#..................#", "#..................#", "#..................#", "#..................#", "#..................#",
      "#..................#", "#..................#", "#..................#",
      "#...................", "#...................",
      "#....G.....$........",
      SOLID_ROW, SOLID_ROW,
    ] },
    { name: "מנהרת הקרח", dark: true, map: [
      "###############H####", "###############H####",
      "##.............H...#", "##.............H...#", "##.............H...#", "##.............H...#", "##.............H...#",
      "##.............H...#", "##.............H...#", "##.............H...#", "##.............H...#", "##.............H...#",
      "##.............H...#",
      "##......L......H...#",
      "##.............H...#", "##.............H...#", "##.............H...#",
      ".R.............H...#", ".R.............H...#",
      ".R...$.........H...#",
      "####cccc############",
      "####^^^^############",
    ], enemies: [{ kind: "beetle", a: 9, b: 14, at: 19 }, { kind: "bat", a: 3, b: 14, at: 9 }] },
    { name: "אולם החגורות", map: [
      "####H###############", "####H###############",
      "#...H..............#", "#...H..............#", "#...H..............#", "#...H..............#", "#...H..............#",
      "#...H..............#", "#...H..............#", "#...H..............#", "#...H..............#", "#...H..............#",
      "#...H..............#", "#...H..............#", "#...H..............#", "#...H..............#", "#...H..............#",
      "#...H...............", "#...H...............",
      "#...H...$.....$.....",
      "########>>>>>>######",
      SOLID_ROW,
    ], enemies: [{ kind: "spider", a: 4, b: 16, at: 11 }, { kind: "bat", a: 6, b: 17, at: 8 }] },
    { name: "שומר החרב", map: [
      SOLID_ROW, SOLID_ROW,
      "#..................#", "#..................#", "#..................#", "#..................#", "#..................#",
      "#..................#", "#..................#", "#..................#",
      "#.....S............#",
      "#....####H.........#",
      "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#", "#........H.........#",
      ".........H.........#", ".........H.........#",
      ".........H....$....#",
      SOLID_ROW, SOLID_ROW,
    ], enemies: [{ kind: "beetle", a: 1, b: 8, at: 19 }] },
  ],
];

export type Floor = { name: string; theme: "stone" | "ice"; rooms: RoomDef[][]; start: { c: number; r: number; col: number; row: number } };
export const FLOORS: Floor[] = [
  { name: "מערת הזהב", theme: "stone", rooms: ROOMS, start: { c: 1, r: 0, col: 7, row: 20 } },
  { name: "מערות הקרח", theme: "ice", rooms: ICE_ROOMS, start: { c: 2, r: 0, col: 11, row: 20 } },
];
export const floorFor = (level: number) => FLOORS[(level - 1) % FLOORS.length];
export const floorOf = (g: Game) => floorFor(g.level);
/** החדר בקומה הנוכחית */
export const roomAt = (g: Game, c = g.room.c, r = g.room.r) => floorOf(g).rooms[r]?.[c];

export type Enemy = { kind: EnemyKind; a: number; b: number; at: number; p: number; dir: 1 | -1; dead: boolean };
export type Player = { x: number; y: number; vx: number; vy: number; state: "ground" | "air" | "climb" | "dead"; minY: number; face: 1 | -1; anim: number; noGrab: number; ropeX: number };
export type Pop = { x: number; y: number; text: string; until: number };
export type Event = "jump" | "gem" | "key" | "door" | "item" | "heart" | "die" | "over" | "room" | "crumble" | "kill" | "treasure" | "respawn";

export type Game = {
  v: number; t: number;
  level: number; score: number; lives: number;
  room: { c: number; r: number };
  tiles: string[][][]; // [r*4+c][row] = שורה כמערך תווים (משתנה: מפתחות, דלתות, אוצרות)
  crumble: Record<string, number>; // "room:col:row" → זמן שבירה (שלילי = נשבר, סופר חזרה)
  enemies: Enemy[][]; // לפי חדר
  keys: KeyColor[]; torch: boolean; sword: boolean;
  visited: boolean[];
  player: Player;
  entry: { x: number; y: number; climb: boolean };
  input: { x: number; y: number; jump: boolean };
  deadT: number; invuln: number;
  pops: Pop[];
  over: boolean;
  banner: { text: string; until: number } | null;
  doorEv?: boolean;
};

const ri = (c: number, r: number) => r * GRID_C + c;
/** קיום חדר ברשת (זהה בכל הקומות) */
export const roomDef = (c: number, r: number) => ROOMS[r]?.[c];

function freshTiles(f: Floor): string[][][] {
  const out: string[][][] = [];
  for (let r = 0; r < GRID_R; r++) for (let c = 0; c < GRID_C; c++) out[ri(c, r)] = f.rooms[r][c].map.map((row) => row.split(""));
  return out;
}
function freshEnemies(f: Floor): Enemy[][] {
  const out: Enemy[][] = [];
  for (let r = 0; r < GRID_R; r++) for (let c = 0; c < GRID_C; c++) out[ri(c, r)] = (f.rooms[r][c].enemies ?? []).map((e) => ({ ...e, p: e.a, dir: 1 as const, dead: false }));
  return out;
}

export function newGame(level = 1, keep?: Pick<Game, "score" | "lives">): Game {
  const f = floorFor(level), sx = f.start.col * T + T / 2, sy = f.start.row * T;
  const g: Game = {
    v: SAVE_VERSION, t: 0, level, score: keep?.score ?? 0, lives: keep?.lives ?? 4,
    room: { c: f.start.c, r: f.start.r }, tiles: freshTiles(f), crumble: {}, enemies: freshEnemies(f),
    keys: [], torch: false, sword: false, visited: Array(GRID_C * GRID_R).fill(false),
    player: { x: sx, y: sy, vx: 0, vy: 0, state: "ground", minY: sy, face: 1, anim: 0, noGrab: 0, ropeX: -1 },
    entry: { x: sx, y: sy, climb: false },
    input: { x: 0, y: 0, jump: false }, deadT: 0, invuln: 1.5, pops: [], over: false,
    banner: { text: level === 1 ? f.name : `קומה ${level} · ${f.name}`, until: 2.2 },
  };
  g.visited[ri(f.start.c, f.start.r)] = true;
  return g;
}

export const isDark = (g: Game, c = g.room.c, r = g.room.r) => !!roomAt(g, c, r)?.dark || (g.level >= 2 && r === 2 && c === 2) || (g.level >= 3 && r === 1 && c === 1);
const speedK = (g: Game) => 1 + 0.22 * (g.level - 1);

/* ---------------- אריחים ---------------- */
export function tileAt(g: Game, col: number, row: number, c = g.room.c, r = g.room.r): string {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) {
    // מעבר לקצה — האריח המתאים בחדר השכן (סולם שממשיך לחדר שמתחת וכד')
    const dc = col < 0 ? -1 : col >= COLS ? 1 : 0, dr = row < 0 ? -1 : row >= ROWS ? 1 : 0;
    if (!roomDef(c + dc, r + dr)) return ".";
    return tileAt(g, col - dc * COLS, row - dr * ROWS, c + dc, r + dr);
  }
  const ch = g.tiles[ri(c, r)][row][col];
  if (ch === "c" && (g.crumble[`${ri(c, r)}:${col}:${row}`] ?? 0) < 0) return ".";
  return ch;
}
const at = (g: Game, x: number, y: number) => tileAt(g, Math.floor(x / T), Math.floor(y / T));
export const isSolid = (ch: string) => ch === "#" || ch === "c" || ch === "Y" || ch === "B" || ch === "R" || ch === "<" || ch === ">";
export const isClimb = (ch: string) => ch === "H" || ch === "|";
/** ראש סולם: אפשר לעמוד עליו (כשלא מטפסים) */
function ladderTop(g: Game, col: number, row: number) { return tileAt(g, col, row) === "H" && tileAt(g, col, row - 1) !== "H"; }

/** האם יש תמיכה מתחת לכפות הרגליים */
function supported(g: Game, x: number, y: number): boolean {
  const row = Math.floor((y + 0.5) / T);
  for (const px of [x - PW / 2 + 1, x + PW / 2 - 1]) {
    const col = Math.floor(px / T);
    if (isSolid(tileAt(g, col, row)) || ladderTop(g, col, row)) { if (y <= row * T + 0.5) return true; }
  }
  return false;
}
function supportTiles(g: Game, x: number, y: number) {
  const row = Math.floor((y + 0.5) / T), out: [number, number][] = [];
  for (const px of [x - PW / 2 + 1, x + PW / 2 - 1]) { const col = Math.floor(px / T); if (!out.some(([c]) => c === col)) out.push([col, row]); }
  return out;
}
/** חגורה נעה מתחת לרגליים: דחיפה בפיקסלים לשנייה */
export const CONVEYOR = 50;
function conveyor(g: Game, x: number, y: number): number {
  const row = Math.floor((y + 0.5) / T);
  let push = 0;
  for (const px of [x - PW / 2 + 1, x + PW / 2 - 1]) { const ch = tileAt(g, Math.floor(px / T), row); if (ch === ">") push = CONVEYOR; else if (ch === "<") push = -CONVEYOR; }
  return push;
}
function boxHitsSolid(g: Game, x: number, y: number): boolean {
  const l = Math.floor((x - PW / 2) / T), r = Math.floor((x + PW / 2 - 0.01) / T), t = Math.floor((y - PH) / T), b = Math.floor((y - 0.01) / T);
  for (let row = t; row <= b; row++) for (let col = l; col <= r; col++) if (isSolid(tileAt(g, col, row))) return true;
  return false;
}
function climbAt(g: Game, x: number, y: number): string | null {
  const ch = at(g, x, y - 1);
  return isClimb(ch) ? ch : null;
}

/** קרני לייזר: האם הלייזרים בחדר דולקים כעת */
export function laserOn(g: Game, c = g.room.c, r = g.room.r) {
  const on = 1.5 + 0.25 * (g.level - 1), off = Math.max(0.9, 1.4 - 0.15 * (g.level - 1)), ph = ((c * 7 + r * 3) % 5) * 0.37;
  return (g.t + ph) % (on + off) < on;
}
/** אריחי הקרן מתחת לכל פולט */
export function laserCells(g: Game, c = g.room.c, r = g.room.r): [number, number][] {
  const out: [number, number][] = [];
  const map = g.tiles[ri(c, r)];
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) if (map[row][col] === "L") {
    for (let y = row + 1; y < ROWS && !isSolid(tileAt(g, col, y, c, r)); y++) out.push([col, y]);
  }
  return out;
}

/** מיקום אויב בפיקסלים (מרכז) */
export function enemyPos(e: Enemy, t: number): { x: number; y: number } {
  if (e.kind === "beetle") return { x: e.p * T + T / 2, y: e.at * T + T - 6 };
  if (e.kind === "bat") return { x: e.p * T + T / 2, y: e.at * T + T / 2 + Math.sin(t * 3 + e.a) * 12 };
  return { x: e.at * T + T / 2, y: e.p * T + T / 2 };
}

/* ---------------- צעד ---------------- */
export function step(g: Game, dt: number): Event[] {
  const ev: Event[] = [];
  if (g.over) return ev;
  g.t += dt;
  g.pops = g.pops.filter((p) => p.until > g.t);
  if (g.banner && g.banner.until < g.t) g.banner = null;
  const P = g.player;

  // רצפות מתפוררות חוזרות
  for (const k of Object.keys(g.crumble)) { const v = g.crumble[k]; if (v < 0) { g.crumble[k] = v + dt; if (g.crumble[k] >= 0) delete g.crumble[k]; } }

  // אויבים
  const k = speedK(g);
  for (const e of g.enemies[ri(g.room.c, g.room.r)]) {
    if (e.dead) continue;
    const sp = (e.kind === "beetle" ? 1.6 : e.kind === "bat" ? 2.3 : 1.7) * k;
    e.p += e.dir * sp * dt;
    if (e.p > e.b) { e.p = e.b; e.dir = -1; } else if (e.p < e.a) { e.p = e.a; e.dir = 1; }
  }

  if (P.state === "dead") {
    g.deadT -= dt;
    if (g.deadT <= 0) {
      g.lives -= 1;
      if (g.lives <= 0) { g.over = true; ev.push("over"); return ev; }
      P.x = g.entry.x; P.y = g.entry.y; P.vx = 0; P.vy = 0; P.minY = P.y; P.noGrab = 0;
      P.state = g.entry.climb ? "climb" : supported(g, P.x, P.y) ? "ground" : "air";
      g.input.jump = false; g.invuln = 1.2; ev.push("respawn");
    }
    return ev;
  }
  if (g.invuln > 0) g.invuln -= dt;
  if (P.noGrab > 0) P.noGrab -= dt;
  const inp = g.input;
  const jump = inp.jump; inp.jump = false;
  if (inp.x) P.face = inp.x > 0 ? 1 : -1;

  if (P.state === "ground") {
    // התחלת טיפוס
    const climbUp = inp.y < 0 && climbAt(g, P.x, P.y - 4);
    const below = Math.floor((P.y + 1) / T);
    const climbDown = inp.y > 0 && isClimb(tileAt(g, Math.floor(P.x / T), below));
    if (climbUp || climbDown) {
      P.state = "climb"; P.x = Math.floor(P.x / T) * T + T / 2; P.vx = 0; P.vy = 0;
      if (climbDown) P.y += 2;
    } else if (jump) {
      P.state = "air"; P.vy = -JUMP_V; P.vx = inp.x * WALK; P.minY = P.y; ev.push("jump");
    } else {
      P.vx = inp.x * WALK;
      moveX(g, (P.vx + conveyor(g, P.x, P.y)) * dt);
      if (P.vx) P.anim += dt * 10;
      if (!supported(g, P.x, P.y)) { P.state = "air"; P.vx = 0; P.vy = 0; P.minY = P.y; } // יורדים מקצה — נופלים ישר
    }
  } else if (P.state === "climb") {
    const kind = climbAt(g, P.x, P.y) ?? climbAt(g, P.x, P.y + 2);
    if (jump && kind === "|" && inp.x) {
      // קפיצה מחבל הצידה
      P.state = "air"; P.vy = -JUMP_V; P.vx = inp.x * WALK; P.minY = P.y; P.noGrab = 0.3; ev.push("jump");
    } else if (inp.x && !inp.y && kind === "H" && supported(g, P.x, P.y)) {
      P.state = "ground"; // בתחתית הסולם — יוצאים הצידה
    } else if (inp.x && !inp.y && kind === "H" && Math.abs(P.y - Math.round(P.y / T) * T) < 5 && isSolid(tileAt(g, Math.floor(P.x / T) + inp.x, Math.round(P.y / T)))) {
      // סולם שעובר דרך מדף — יורדים מהסולם אל המדף שבצד
      const y = Math.round(P.y / T) * T;
      if (!boxHitsSolid(g, P.x + inp.x * 7, y)) { P.y = y; P.state = "ground"; P.minY = y; moveX(g, inp.x * 7); }
    } else if (inp.y < 0) {
      const ny = P.y - CLIMB * dt; P.anim += dt * 8;
      if (climbAt(g, P.x, ny)) P.y = ny;
      else if (at(g, P.x, P.y - 1) === "H") { const top = Math.floor((P.y - 1) / T) * T; if (!boxHitsSolid(g, P.x, top)) { P.y = top; P.state = "ground"; P.minY = P.y; } }
    } else if (inp.y > 0) {
      const ny = P.y + CLIMB * dt; P.anim += dt * 8;
      if (climbAt(g, P.x, ny)) P.y = ny;
      else if (isSolid(at(g, P.x, ny))) { P.y = Math.floor(ny / T) * T; P.state = "ground"; P.minY = P.y; }
      else { P.y = ny; P.state = "air"; P.vx = 0; P.vy = 0; P.minY = P.y; P.noGrab = 0.4; } // סוף החבל — נופלים
    }
  } else if (P.state === "air") {
    P.vy = Math.min(P.vy + GRAV * dt, 520);
    moveX(g, P.vx * dt);
    const ny = P.y + P.vy * dt;
    if (P.vy > 0) {
      // נחיתה על משטח (או ראש סולם)
      let landed = false;
      for (let row = Math.ceil(P.y / T - 1e-6); row * T <= ny && !landed; row++) {
        for (const px of [P.x - PW / 2 + 1, P.x + PW / 2 - 1]) {
          const col = Math.floor(px / T);
          if (isSolid(tileAt(g, col, row)) || ladderTop(g, col, row)) { P.y = row * T; landed = true; break; }
        }
      }
      if (landed) {
        const fall = P.y - P.minY;
        P.state = "ground"; P.vy = 0; P.vx = 0;
        if (fall > MAX_FALL && g.invuln <= 0) die(g, ev);
      } else P.y = ny;
    } else {
      if (boxHitsSolid(g, P.x, ny)) P.vy = 0; else P.y = ny;
    }
    P.minY = Math.min(P.minY, P.y);
    // תפיסת חבל באוויר
    if (P.state === "air" && P.noGrab <= 0 && at(g, P.x, P.y - PH / 2) === "|") {
      P.state = "climb"; P.x = Math.floor(P.x / T) * T + T / 2; P.vx = 0; P.vy = 0; P.minY = P.y;
    }
  }

  // מעבר בין חדרים
  transitions(g, ev);
  if ((P.state as Player["state"]) === "dead") return ev;
  interact(g, ev, dt);
  return ev;
}

function moveX(g: Game, dx: number) {
  const P = g.player;
  if (!dx) return;
  const nx = P.x + dx;
  if (!boxHitsSolid(g, nx, P.y)) { P.x = nx; return; }
  // צמוד לקיר
  const col = dx > 0 ? Math.floor((nx + PW / 2) / T) : Math.floor((nx - PW / 2) / T);
  P.x = dx > 0 ? col * T - PW / 2 - 0.01 : (col + 1) * T + PW / 2 + 0.01;
  // דחיפה בדלת — פתיחה אם יש מפתח מתאים
  tryDoor(g, col);
}

const DOOR_KEY: Record<string, KeyColor> = { Y: "y", B: "b", R: "r" };
function tryDoor(g: Game, col: number) {
  const P = g.player, map = g.tiles[ri(g.room.c, g.room.r)];
  const rowB = Math.floor((P.y - 1) / T);
  const ch = map[rowB]?.[col];
  if (!ch || !DOOR_KEY[ch]) return;
  const need = DOOR_KEY[ch], i = g.keys.indexOf(need);
  if (i < 0) return;
  g.keys.splice(i, 1);
  for (let row = 0; row < ROWS; row++) if (map[row][col] === ch) map[row][col] = ".";
  g.score += 300; g.pops.push({ x: col * T + T / 2, y: rowB * T - 10, text: "+300", until: g.t + 1 });
  g.doorEv = true;
}

function die(g: Game, ev: Event[]) {
  const P = g.player;
  if (P.state === "dead") return;
  P.state = "dead"; P.vx = 0; P.vy = 0; g.deadT = 1.3; ev.push("die");
}

function enterRoom(g: Game, c: number, r: number, ev: Event[]) {
  g.room = { c, r }; g.visited[ri(c, r)] = true;
  const P = g.player;
  g.entry = { x: P.x, y: P.y, climb: P.state === "climb" };
  if (P.state === "air") { g.entry.y = P.y; }
  g.banner = { text: roomAt(g, c, r)!.name, until: g.t + 1.4 };
  ev.push("room");
}

function transitions(g: Game, ev: Event[]) {
  const P = g.player, { c, r } = g.room;
  if (P.x > RW && roomDef(c + 1, r)) { P.x -= RW; enterRoom(g, c + 1, r, ev); }
  else if (P.x < 0 && roomDef(c - 1, r)) { P.x += RW; enterRoom(g, c - 1, r, ev); }
  else if (P.y > RH && roomDef(c, r + 1)) { P.y -= RH; P.minY -= RH; enterRoom(g, c, r + 1, ev); }
  else if (P.y - PH / 2 < 0 && P.state === "climb" && roomDef(c, r - 1)) { P.y += RH; P.minY += RH; enterRoom(g, c, r - 1, ev); }
  const { c: c2, r: r2 } = g.room;
  if (!roomDef(c2 - 1, r2)) P.x = Math.max(PW / 2, P.x);
  if (!roomDef(c2 + 1, r2)) P.x = Math.min(RW - PW / 2, P.x);
}

function interact(g: Game, ev: Event[], dt: number) {
  const P = g.player, room = ri(g.room.c, g.room.r), map = g.tiles[room];
  if (g.doorEv) { g.doorEv = false; ev.push("door"); }
  const l = Math.floor((P.x - PW / 2 + 2) / T), rr = Math.floor((P.x + PW / 2 - 2) / T), t = Math.floor((P.y - PH + 2) / T), b = Math.floor((P.y - 2) / T);
  for (let row = t; row <= b; row++) for (let col = l; col <= rr; col++) {
    const ch = map[row]?.[col];
    if (!ch) continue;
    const pop = (pts: number, text = `+${pts}`) => { g.score += pts; g.pops.push({ x: col * T + T / 2, y: row * T, text, until: g.t + 1 }); map[row][col] = "."; };
    if (ch === "$") { pop(250); ev.push("gem"); }
    else if (ch === "y" || ch === "b" || ch === "r") { g.keys.push(ch); pop(100, "מפתח"); ev.push("key"); }
    else if (ch === "T") { g.torch = true; pop(150, "לפיד"); ev.push("item"); }
    else if (ch === "S") { g.sword = true; pop(150, "חרב"); ev.push("item"); }
    else if (ch === "+") { g.lives = Math.min(6, g.lives + 1); pop(100, "+חיים"); ev.push("heart"); }
    else if (ch === "G") {
      pop(3000 * g.level, `+${3000 * g.level}`); ev.push("treasure");
      const next = newGame(g.level + 1, { score: g.score, lives: g.lives });
      Object.assign(g, next); g.banner = { text: `גביע הזהב! · קומה ${g.level}`, until: g.t + 2.6 };
      return;
    }
    else if ((ch === "^" || ch === "~") && g.invuln <= 0) { die(g, ev); return; }
  }
  // לבה גם מתחת לרגליים (נוגעים בפני השטח)
  if ((at(g, P.x, P.y + 1) === "~") && g.invuln <= 0 && P.state !== "climb") { die(g, ev); return; }
  // לייזרים
  if (laserOn(g) && g.invuln <= 0) for (const [col, row] of laserCells(g)) {
    const x0 = col * T + 7, x1 = col * T + 13, y0 = row * T, y1 = y0 + T;
    if (P.x + PW / 2 > x0 && P.x - PW / 2 < x1 && P.y > y0 && P.y - PH < y1) { die(g, ev); return; }
  }
  // רצפה מתפוררת
  if (P.state === "ground") for (const [col, row] of supportTiles(g, P.x, P.y)) {
    if (tileAt(g, col, row) !== "c") continue;
    const key = `${room}:${col}:${row}`, v = (g.crumble[key] ?? 0) + dt;
    g.crumble[key] = v;
    if (v > 0.5) { g.crumble[key] = -3.5; ev.push("crumble"); if (!supported(g, P.x, P.y)) { P.state = "air"; P.vx = 0; P.vy = 0; P.minY = P.y; } }
  }
  // אויבים
  for (const e of g.enemies[room]) {
    if (e.dead) continue;
    const p = enemyPos(e, g.t);
    if (Math.abs(p.x - P.x) < 12 && Math.abs(p.y - (P.y - PH / 2)) < 14) {
      if (g.sword) { g.sword = false; e.dead = true; g.score += 500; g.pops.push({ x: p.x, y: p.y - 10, text: "+500", until: g.t + 1 }); ev.push("kill"); }
      else if (g.invuln <= 0) { die(g, ev); return; }
    }
  }
}

/* ---------------- קלט ---------------- */
export function setInput(g: Game, x: number, y: number) { g.input.x = x; g.input.y = y; }
export function pressJump(g: Game) { g.input.jump = true; }

/* ---------------- שמירה ---------------- */
export function serialize(g: Game): string { return JSON.stringify({ ...g, tiles: g.tiles.map((m) => m.map((row) => row.join(""))) }); }
export function deserialize(s: string | null): Game | null {
  if (!s) return null;
  try {
    const o = JSON.parse(s);
    if (o?.v !== SAVE_VERSION || !Array.isArray(o.tiles)) return null;
    o.tiles = o.tiles.map((m: string[]) => m.map((row) => row.split("")));
    o.input = { x: 0, y: 0, jump: false };
    return o as Game;
  } catch { return null; }
}
