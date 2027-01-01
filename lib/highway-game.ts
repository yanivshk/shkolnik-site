/**
 * "כביש מהיר" — משחק נהיגה מקורי במבט מלמעלה: כביש של 4 נתיבים שגולל, תנועה, מטבעות, ניטרו ועקיפות צמודות.
 * המהירות עולה עם המרחק, וכל 2 ק"מ מתחלף אזור (כפר, מדבר, עיר בלילה, שלג) עם תנועה צפופה יותר.
 * אתגרים: רכבים שמחליפים נתיב, משאיות, כתמי שמן שמחליקים, ורכב ספורט שמגיע במהירות מאחור (עם אזהרה).
 * מנוע טהור — בלי DOM — נבדק ב-tests/highway-game.test.mts.
 */

export const W = 398;
export const H = 560;
export const RL = 86, RR = W - 86;
export const LANES = 4;
export const LW = (RR - RL) / LANES;
export const lane = (i: number) => RL + LW * (i + 0.5);
export const PLAYER_Y = H - 122;
export const CAR_W = 30, CAR_H = 56;
export const ZONE_LEN = 2000; // מטרים לאזור
export const ZONES = ["כפר", "מדבר", "עיר בלילה", "שלג"] as const;
export const SAVE_VERSION = 2;
const PX_PER_M = 10; // 10 פיקסלים = מטר
export const NITRO_TIME = 3;

export type Car = { id: number; lane: number; x: number; y: number; v: number; kind: 0 | 1 | 2 | 3; color: number; passed: boolean; shift: number; target: number; blink: number };
export type Pickup = { x: number; y: number; type: "coin" | "fuel" | "heart" | "oil"; taken: boolean };
export type Event = "coin" | "near" | "crash" | "nitro" | "nitro-ready" | "zone" | "heart" | "over" | "shift" | "warn" | "skid";
export type Pop = { x: number; y: number; text: string; until: number };

export type Game = {
  v: number;
  t: number;
  state: "ready" | "play" | "crash" | "over";
  stateT: number;
  dist: number; // מטרים
  speed: number; // פיקסלים לשנייה
  score: number; coins: number;
  lives: number;
  player: { x: number; move: number; tilt: number };
  brake: number; // 0..1 — גרירה למטה מאטה, 1 = עצירה
  cars: Car[]; nextId: number; spawnIn: number;
  pickups: Pickup[]; coinIn: number;
  nitro: number; // 0..1 — המד
  boost: number; // שניות ניטרו שנותרו
  combo: number; comboT: number;
  invuln: number;
  pops: Pop[];
  zone: number;
  scroll: number;
  /** אזהרה: רכב ספורט יגיע מאחור בנתיב הזה */ warn: { lane: number; t: number } | null;
  speederIn: number;
  /** שניות החלקה אחרי כתם שמן */ skid: number;
};

export const zoneOf = (dist: number) => Math.floor(dist / ZONE_LEN) % ZONES.length;

export function newGame(): Game {
  return {
    v: SAVE_VERSION, t: 0, state: "ready", stateT: 0, dist: 0, speed: 0, score: 0, coins: 0, lives: 3,
    player: { x: lane(1), move: 0, tilt: 0 }, cars: [], nextId: 0, spawnIn: 0.8, pickups: [], coinIn: 0.4,
    brake: 0, nitro: 0.35, boost: 0, combo: 0, comboT: 0, invuln: 0, pops: [], zone: 0, scroll: 0, warn: null, speederIn: 14, skid: 0,
  };
}

/** מהירות שיוט: עולה עם המרחק (עד תקרה) */
export const cruise = (g: Game) => Math.min(640, 330 + g.dist * 0.045);

export function movePlayerBy(g: Game, dx: number) {
  const before = g.player.x;
  if (g.skid > 0) dx *= 0.35; // על שמן — ההיגוי כמעט לא תופס
  g.player.x = Math.max(RL + CAR_W / 2 + 2, Math.min(RR - CAR_W / 2 - 2, g.player.x + dx));
  g.player.tilt = Math.max(-0.22, Math.min(0.22, g.player.tilt + (g.player.x - before) * 0.012));
}

export function fireNitro(g: Game): boolean {
  if (g.state !== "play" || g.nitro < 1 || g.boost > 0) return false;
  g.nitro = 0; g.boost = NITRO_TIME;
  return true;
}

function spawnCar(g: Game, rnd: () => number) {
  // נתיב פנוי מספיק: לא שני רכבים צמודים באותו נתיב
  const free = [0, 1, 2, 3].filter((l) => !g.cars.some((c) => c.lane === l && c.y < 80));
  if (!free.length) return;
  // משאירים תמיד לפחות נתיב אחד פתוח בשורה העליונה
  if (free.length === 1 && g.cars.filter((c) => c.y < 120).length >= 3) return;
  const l = free[Math.floor(rnd() * free.length)];
  const truck = g.dist > 500 && rnd() < 0.22;
  const kind: 0 | 1 | 2 = truck ? 2 : rnd() < 0.5 ? 0 : 1;
  const v = (truck ? 0.42 : 0.5 + rnd() * 0.18) * cruise(g);
  g.cars.push({ id: g.nextId++, lane: l, x: lane(l), y: -CAR_H * (truck ? 2 : 1), v, kind, color: Math.floor(rnd() * 6), passed: false, shift: 0, target: l, blink: 0 });
}

function spawnCoins(g: Game, rnd: () => number) {
  const r = rnd();
  if (r < 0.035 && g.lives < 3) { g.pickups.push({ x: lane(Math.floor(rnd() * 4)), y: -20, type: "heart", taken: false }); return; }
  if (g.dist > 700 && r < 0.2) { g.pickups.push({ x: lane(Math.floor(rnd() * 4)), y: -20, type: "oil", taken: false }); return; }
  if (r < 0.3) { g.pickups.push({ x: lane(Math.floor(rnd() * 4)), y: -20, type: "fuel", taken: false }); return; }
  // שורת מטבעות: ישרה או בקשת שעוברת בין נתיבים
  const l0 = Math.floor(rnd() * 4), arc = rnd() < 0.5;
  const l1 = Math.max(0, Math.min(3, l0 + (rnd() < 0.5 ? -1 : 1)));
  for (let i = 0; i < 6; i++) {
    const k = i / 5, xx = arc ? lane(l0) + (lane(l1) - lane(l0)) * (0.5 - 0.5 * Math.cos(k * Math.PI)) : lane(l0);
    g.pickups.push({ x: xx, y: -20 - i * 34, type: "coin", taken: false });
  }
}

const hitBox = (a: { x: number; y: number }, ah: number, b: { x: number; y: number }, bh: number) =>
  Math.abs(a.x - b.x) < CAR_W - 6 && Math.abs(a.y - b.y) < (ah + bh) / 2 - 8;

export function step(g: Game, dt: number, rnd: () => number = Math.random): Event[] {
  const ev: Event[] = [];
  g.t += dt; g.stateT += dt;
  g.pops = g.pops.filter((p) => p.until > g.t);
  if (g.state === "over") return ev;
  if (g.state === "ready") { g.speed = Math.min(cruise(g), g.speed + 260 * dt); g.scroll += g.speed * dt; if (g.stateT > 1.6) { g.state = "play"; g.stateT = 0; } return ev; }

  const p = g.player;
  if (p.move) movePlayerBy(g, p.move * 260 * dt);
  // החלקה על שמן: המכונית נזרקת מצד לצד
  if (g.skid > 0) { g.skid -= dt; const before = p.x; p.x = Math.max(RL + CAR_W / 2 + 2, Math.min(RR - CAR_W / 2 - 2, p.x + Math.sin(g.t * 11) * 150 * dt)); p.tilt = Math.max(-0.35, Math.min(0.35, p.tilt + (p.x - before) * 0.05)); }
  p.tilt *= Math.pow(0.02, dt);

  // מהירות: מאיצים לשיוט, ניטרו מוסיף 60%, אחרי תאונה — האטה
  const brake = g.boost > 0 ? 0 : Math.max(0, Math.min(1, g.brake ?? 0));
  const target = g.state === "crash" ? cruise(g) * 0.35 : cruise(g) * (g.boost > 0 ? 1.6 : 1) * (1 - brake);
  g.speed += (target - g.speed) * Math.min(1, dt * (g.boost > 0 ? 3 : brake > 0 ? 2.6 : 1.4));
  if (brake >= 1 && g.speed < 4) g.speed = 0;
  if (g.boost >= NITRO_TIME) ev.push("nitro"); // הניטרו הופעל עכשיו
  g.boost = Math.max(0, g.boost - dt);
  g.invuln = Math.max(0, g.invuln - dt);
  const dy = g.speed * dt;
  g.scroll += dy;
  const before = g.dist;
  g.dist += dy / PX_PER_M;
  g.score += Math.floor(g.dist / 10) - Math.floor(before / 10);
  if (zoneOf(g.dist) !== g.zone) { g.zone = zoneOf(g.dist); ev.push("zone"); g.pops.push({ x: W / 2, y: H * 0.38, text: ZONES[g.zone], until: g.t + 2 }); }

  if (g.state === "crash") { if (g.stateT > 1.2) { g.state = g.lives > 0 ? "play" : "over"; g.stateT = 0; if (g.lives <= 0) ev.push("over"); } }

  // תנועה: יותר צפופה באזורים מתקדמים
  g.spawnIn -= dt;
  if (g.spawnIn <= 0) { spawnCar(g, rnd); g.spawnIn = Math.max(0.28, 1.25 - g.dist * 0.00014) * (0.7 + rnd() * 0.6) * (g.boost > 0 ? 0.6 : 1); }
  // רכב ספורט מאחור: אזהרה בנתיב של השחקן, ואז הוא חולף במהירות
  if (g.dist > 900 && g.state === "play") {
    if (g.warn) {
      g.warn.t -= dt;
      if (g.warn.t <= 0) {
        g.cars.push({ id: g.nextId++, lane: g.warn.lane, x: lane(g.warn.lane), y: H + 70, v: g.speed * 1.5 + 120, kind: 3, color: 0, passed: true, shift: 0, target: g.warn.lane, blink: 0 });
        g.warn = null; g.speederIn = Math.max(5, 12 - g.dist * 0.0006) + rnd() * 4;
      }
    } else if ((g.speederIn -= dt) <= 0) {
      const l = Math.max(0, Math.min(3, Math.round((p.x - RL) / LW - 0.5)));
      g.warn = { lane: l, t: Math.max(0.9, 1.3 - g.dist * 0.00003) }; ev.push("warn");
    }
  }
  g.coinIn -= dt;
  if (g.coinIn <= 0) { spawnCoins(g, rnd); g.coinIn = 1.3 + rnd() * 1.1; }

  for (const c of g.cars) {
    c.y += dy - c.v * dt;
    // החלפת נתיב (משלב מתקדם): מהבהב ואז עובר
    if (c.blink > 0) { c.blink -= dt; if (c.blink <= 0) c.lane = c.target; }
    else if (c.kind === 3) {
      // רכב הספורט עוקף תנועה שלפניו
      if (g.cars.some((o) => o !== c && o.lane === c.lane && o.y < c.y && c.y - o.y < 110)) {
        const free = [c.lane - 1, c.lane + 1].filter((l) => l >= 0 && l < 4 && !g.cars.some((o) => o !== c && o.lane === l && Math.abs(o.y - c.y) < 110));
        if (free.length) { c.lane = free[0]; c.target = free[0]; }
      }
    }
    else if (c.lane === c.target && g.dist > 250 && c.kind !== 2 && c.y > 40 && c.y < H * 0.5 && rnd() < dt * (0.16 + Math.min(0.2, g.dist * 0.00003))) {
      const nl = c.lane + (rnd() < 0.5 ? -1 : 1);
      if (nl >= 0 && nl < 4 && !g.cars.some((o) => o !== c && o.lane === nl && Math.abs(o.y - c.y) < 90)) { c.target = nl; c.blink = Math.max(0.5, 0.9 - g.dist * 0.00005); ev.push("shift"); }
    }
    c.x += (lane(c.lane) - c.x) * Math.min(1, dt * (c.kind === 3 ? 7 : 3.5));
    // עקיפה צמודה: עברנו רכב במרחק קטן — קומבו
    if (!c.passed && c.y - (c.kind === 2 ? CAR_H : CAR_H / 2) > PLAYER_Y + CAR_H / 2) {
      c.passed = true;
      const gap = Math.abs(c.x - p.x) - CAR_W;
      if (g.state === "play" && gap < 12 && g.invuln <= 0) {
        g.combo = Math.min(9, g.combo + 1); g.comboT = 3;
        const pts = 25 * g.combo; g.score += pts; g.nitro = Math.min(1, g.nitro + 0.08);
        g.pops.push({ x: p.x, y: PLAYER_Y - 44, text: `עקיפה! +${pts}`, until: g.t + 0.9 });
        ev.push("near");
      }
    }
  }
  g.cars = g.cars.filter((c) => c.y < H + 120 && c.y > -400);
  g.comboT -= dt; if (g.comboT <= 0) g.combo = 0;

  // איסוף
  for (const k of g.pickups) {
    k.y += dy;
    if (k.taken || g.state !== "play") continue;
    if (Math.abs(k.x - p.x) < CAR_W / 2 + 8 && Math.abs(k.y - PLAYER_Y) < CAR_H / 2 + 8) {
      k.taken = true;
      if (k.type === "oil") { if (g.boost <= 0 && g.invuln <= 0) { g.skid = 0.9; g.combo = 0; g.pops.push({ x: k.x, y: k.y - 20, text: "החלקה!", until: g.t + 0.8 }); ev.push("skid"); } else k.taken = false; continue; }
      if (k.type === "coin") { g.coins++; g.score += 10; const was = g.nitro; g.nitro = Math.min(1, g.nitro + 0.03); ev.push("coin"); if (was < 1 && g.nitro >= 1) ev.push("nitro-ready"); }
      else if (k.type === "fuel") { const was = g.nitro; g.nitro = Math.min(1, g.nitro + 0.4); g.score += 50; g.pops.push({ x: k.x, y: k.y - 20, text: "ניטרו +", until: g.t + 0.8 }); ev.push("coin"); if (was < 1 && g.nitro >= 1) ev.push("nitro-ready"); }
      else { g.lives = Math.min(3, g.lives + 1); g.pops.push({ x: k.x, y: k.y - 20, text: "חיים +1", until: g.t + 0.9 }); ev.push("heart"); }
    }
  }
  g.pickups = g.pickups.filter((k) => k.y < H + 30 && !k.taken);

  // התנגשות: בניטרו — הרכב נזרק הצידה (בונוס); אחרת — מאבדים חיים
  if (g.state === "play") {
    for (const c of g.cars) {
      const ch = c.kind === 2 ? CAR_H * 2 : CAR_H;
      if (!hitBox({ x: p.x, y: PLAYER_Y }, CAR_H, c, ch)) continue;
      if (g.boost > 0) { c.v = -g.speed * 0.4; c.passed = true; c.y -= 30; g.score += 100; g.pops.push({ x: c.x, y: c.y, text: "+100", until: g.t + 0.7 }); ev.push("crash"); continue; }
      if (g.invuln > 0) continue;
      g.lives--; g.state = "crash"; g.stateT = 0; g.invuln = 2.4; g.combo = 0;
      g.pops.push({ x: p.x, y: PLAYER_Y - 40, text: "בום!", until: g.t + 0.9 });
      c.v = g.speed * 0.9;
      ev.push("crash");
      if (g.lives <= 0) { g.state = "crash"; }
      break;
    }
  }
  return ev;
}

export function serialize(g: Game) { return JSON.stringify(g); }
export function deserialize(s: string | null): Game | null {
  if (!s) return null;
  try {
    const o = JSON.parse(s);
    if (o?.v !== SAVE_VERSION || !Array.isArray(o.cars) || !Number.isFinite(o.score) || !(o.lives > 0) || o.state === "over") return null;
    o.player.move = 0; o.brake = 0; o.warn ??= null; o.speederIn ??= 14; o.skid ??= 0;
    return o as Game;
  } catch { return null; }
}
