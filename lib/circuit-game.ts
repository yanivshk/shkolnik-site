/**
 * "אליפות המסלול" — משחק מירוץ מקורי במבט מלמעלה: 3 הקפות מול 3 מתחרים, מצלמה שמסתובבת עם המכונית.
 * אצבע על המסך = גז, גרירה ימינה/שמאלה = היגוי (כמו ג'ויסטיק מנקודת המגע). יציאה מהמסלול מאטה.
 * אליפות: מסיימים במקום 1–3 — עוברים למסלול הבא (המתחרים מהירים יותר); מקום אחרון — סוף.
 * מנוע טהור — בלי DOM — נבדק ב-tests/circuit-game.test.mts.
 */

export const W = 398;
export const H = 560;
export const HALF = 70; // חצי רוחב המסלול
export const LAPS = 3;
export const SAVE_VERSION = 1;
const VMAX = 195; // מהירות מרבית מתונה — נוח לשלוט בטלפון

export type Pt = { x: number; y: number };
export type TrackDef = { name: string; ctrl: [number, number][]; theme: number };
export const TRACKS: TrackDef[] = [
  { name: "עמק ירוק", theme: 0, ctrl: [[0, 0], [520, -80], [900, 120], [980, 520], [700, 760], [420, 600], [180, 820], [-220, 700], [-300, 320]] },
  { name: "חוף זהב", theme: 1, ctrl: [[0, 0], [600, -40], [940, 220], [760, 520], [980, 820], [560, 1040], [120, 880], [-200, 1000], [-420, 640], [-180, 320]] },
  { name: "פסגות", theme: 2, ctrl: [[0, 0], [420, -170], [760, 30], [640, 360], [1000, 520], [860, 920], [440, 800], [260, 1080], [-180, 940], [-80, 580], [-400, 330]] },
  { name: "אורות העיר", theme: 3, ctrl: [[0, 0], [700, 0], [1000, 300], [700, 560], [1000, 860], [640, 1100], [200, 960], [360, 640], [-80, 560], [-380, 760], [-480, 300]] },
];

export type Track = { path: Pt[]; len: number[]; total: number; n: number };
function cat(p: [number, number][], i: number, t: number): Pt {
  const n = p.length, a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n], t2 = t * t, t3 = t2 * t;
  const f = (k: 0 | 1) => 0.5 * (2 * b[k] + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t3);
  return { x: f(0), y: f(1) };
}
const cache = new Map<number, Track>();
export function trackOf(i: number): Track {
  const k = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length;
  const hit = cache.get(k); if (hit) return hit;
  const ctrl = TRACKS[k].ctrl, path: Pt[] = [];
  for (let s = 0; s < ctrl.length; s++) for (let j = 0; j < 40; j++) path.push(cat(ctrl, s, j / 40));
  const len = [0];
  for (let j = 1; j <= path.length; j++) { const a = path[j - 1], b = path[j % path.length]; len.push(len[j - 1] + Math.hypot(b.x - a.x, b.y - a.y)); }
  const tr = { path, len, total: len[path.length], n: path.length };
  cache.set(k, tr);
  return tr;
}
export const dirAt = (tr: Track, i: number) => { const a = tr.path[((i % tr.n) + tr.n) % tr.n], b = tr.path[(((i + 1) % tr.n) + tr.n) % tr.n]; return Math.atan2(b.y - a.y, b.x - a.x); };
/** כמה המסלול מסתובב מנקודה i קדימה */
export function curveAhead(tr: Track, i: number, ahead = 12) {
  let q = dirAt(tr, i + ahead) - dirAt(tr, i);
  while (q > Math.PI) q -= 2 * Math.PI; while (q < -Math.PI) q += 2 * Math.PI;
  return q;
}
/** הנקודה הקרובה במסלול — חיפוש מקומי סביב הניחוש הקודם */
export function nearest(tr: Track, x: number, y: number, hint: number, span = 30) {
  let best = hint, bd = Infinity;
  for (let k = -span; k <= span; k++) { const j = ((hint + k) % tr.n + tr.n) % tr.n, p = tr.path[j], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = j; } }
  return { idx: best, dist: Math.sqrt(bd) };
}

export type Car = {
  id: number; name: string; color: string; ai: boolean;
  x: number; y: number; ang: number; speed: number; slip: number;
  idx: number; lap: number; // lap=-1 לפני קו הזינוק; LAPS = סיים
  offset: number; skill: number; finishT: number; off: number; // off: כמה רחוק מהמרכז
  stuck?: number;
};
export type Skid = { x: number; y: number; a: number };
export type Event = "count" | "go" | "lap" | "final-lap" | "finish" | "bump" | "offroad" | "overtake" | "next-race" | "over" | "best-lap";

export type Game = {
  v: number;
  race: number; // מספר המירוץ באליפות (0..)
  state: "count" | "race" | "finished" | "over";
  stateT: number; t: number; raceT: number;
  cars: Car[];
  input: { throttle: boolean; steer: number };
  score: number; pos: number; lastPos: number;
  lapStart: number; bestLap: number; lapTimes: number[];
  skids: Skid[];
  result: { pos: number; pts: number } | null;
  offT: number;
};

const AI = [
  { name: "להבה", color: "#ef4444", skill: 0.97 },
  { name: "שמש", color: "#f59e0b", skill: 0.93 },
  { name: "אזמרגד", color: "#10b981", skill: 0.89 },
];

export function newGame(): Game {
  const g = { v: SAVE_VERSION, race: 0, score: 0, t: 0 } as Game;
  setupRace(g);
  return g;
}

export function setupRace(g: Game) {
  const tr = trackOf(g.race);
  g.cars = [];
  // גריד: שתי שורות מאחורי קו הזינוק, השחקן מתחיל אחרון-משמאל
  const slots = [[-5, -26], [-5, 26], [-11, -26], [-11, 26]];
  const order = [3, 0, 1, 2]; // השחקן במקום 4
  for (let i = 0; i < 4; i++) {
    const [di, off] = slots[order[i]];
    const idx = ((di % tr.n) + tr.n) % tr.n, p = tr.path[idx], a = dirAt(tr, idx);
    const ai = i > 0, d = ai ? AI[i - 1] : null;
    g.cars.push({
      id: i, name: d ? d.name : "אתם", color: d ? d.color : "#1d4aa8", ai,
      x: p.x - Math.sin(a) * off, y: p.y + Math.cos(a) * off, ang: a, speed: 0, slip: 0,
      idx, lap: -1, offset: off * 0.5, skill: d ? d.skill * (1 + Math.min(0.12, g.race * 0.035)) : 1, finishT: 0, off: 0,
    });
  }
  g.state = "count"; g.stateT = 0; g.raceT = 0;
  g.input = { throttle: false, steer: 0 };
  g.pos = 4; g.lastPos = 4; g.lapStart = 0; g.bestLap = 0; g.lapTimes = [];
  g.skids = []; g.result = null; g.offT = 0;
}

export const progress = (tr: Track, c: Car) => c.lap * tr.n + c.idx + (c.lap >= LAPS ? 1e6 - c.finishT * 10 : 0);
export const player = (g: Game) => g.cars[0];
export const RACE_PTS = [3000, 2000, 1200, 300];

function drive(g: Game, tr: Track, c: Car, throttle: boolean, steer: number, dt: number) {
  const n = nearest(tr, c.x, c.y, c.idx);
  const prev = c.idx; c.idx = n.idx; c.off = n.dist;
  // מעבר קו זינוק
  if (prev > tr.n * 0.85 && c.idx < tr.n * 0.15) c.lap++;
  else if (prev < tr.n * 0.15 && c.idx > tr.n * 0.85) c.lap--;
  const offroad = n.dist > HALF + 4;
  const vmax = VMAX * c.skill * (offroad ? 0.45 : 1);
  if (throttle) c.speed += (c.speed < vmax ? 170 : -260) * dt;
  else c.speed -= 120 * dt;
  if (offroad && c.speed > vmax) c.speed -= 300 * dt;
  c.speed = Math.max(0, Math.min(c.speed, VMAX * 1.05));
  const grip = Math.min(1, c.speed / 90);
  c.ang += steer * 2.1 * grip * (1 - 0.3 * c.speed / VMAX) * dt;
  // עזרת היגוי עדינה לשחקן: כשלא מסובבים — המכונית מתיישרת לכיוון המסלול (נוח בטלפון)
  if (!c.ai && Math.abs(steer) < 0.3 && c.speed > 30) {
    let d = dirAt(tr, c.idx + 3) - c.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    c.ang += d * Math.min(1, 2.6 * (1 - Math.abs(steer) / 0.3) * dt);
  }
  // החלקה ויזואלית: הגוף "נזרק" בסיבובים חדים במהירות
  const targetSlip = -steer * 0.42 * Math.min(1, c.speed / VMAX) ** 1.5;
  c.slip += (targetSlip - c.slip) * Math.min(1, dt * 5);
  c.x += Math.cos(c.ang) * c.speed * dt; c.y += Math.sin(c.ang) * c.speed * dt;
  // גדר: רחוק מדי מהמסלול — נדחפים חזרה ומסתובבים חזרה לכיוון המסלול
  if (n.dist > HALF + 70) {
    const p = tr.path[n.idx], k = (n.dist - HALF - 70) / n.dist;
    c.x += (p.x - c.x) * k; c.y += (p.y - c.y) * k; c.speed = Math.max(40, c.speed * 0.6);
    let d = dirAt(tr, n.idx) - c.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    c.ang += d * Math.min(1, 4 * dt);
  }
  // תקועים מחוץ למסלול יותר משתי שניות — חוזרים למרכז המסלול
  c.stuck = n.dist > HALF + 30 && c.speed < 60 ? (c.stuck ?? 0) + dt : 0;
  if (c.stuck > 2) { const p = tr.path[n.idx]; c.x = p.x; c.y = p.y; c.ang = dirAt(tr, n.idx); c.speed = 60; c.stuck = 0; }
  if (Math.abs(c.slip) > 0.16 && c.speed > 120) { g.skids.push({ x: c.x, y: c.y, a: c.ang + c.slip }); if (g.skids.length > 700) g.skids.shift(); }
}

function aiControl(g: Game, tr: Track, c: Car): { throttle: boolean; steer: number } {
  const look = 10 + Math.floor(c.speed / 40);
  const j = (c.idx + look) % tr.n, p = tr.path[j], a = dirAt(tr, j);
  // קו מירוץ: היסט לצד הפנימי בסיבוב
  const curv = curveAhead(tr, c.idx, 16);
  const lat = Math.max(-36, Math.min(36, c.offset - curv * 40));
  const tx = p.x - Math.sin(a) * lat, ty = p.y + Math.cos(a) * lat;
  let want = Math.atan2(ty - c.y, tx - c.x) - c.ang;
  while (want > Math.PI) want -= 2 * Math.PI; while (want < -Math.PI) want += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, want * 2.4));
  // מהירות יעד לפי הסיבוב שבא; "גומייה" קלה מול השחקן
  const me = player(g);
  const gap = (progress(tr, c) - progress(tr, me)) / tr.n;
  const rubber = gap > 0.2 ? 0.9 : gap < -0.25 ? 1.08 : 1;
  const vt = VMAX * c.skill * rubber * (1 - Math.min(0.5, Math.abs(curveAhead(tr, c.idx, 22)) * 0.75));
  return { throttle: c.speed < vt, steer };
}

export function step(g: Game, dt: number): Event[] {
  const ev: Event[] = [];
  const tr = trackOf(g.race);
  g.t += dt; g.stateT += dt;
  if (g.state === "over") return ev;
  if (g.state === "count") {
    const before = Math.ceil(3 - (g.stateT - dt)), now = Math.ceil(3 - g.stateT);
    if (now !== before && now > 0) ev.push("count");
    if (g.stateT >= 3) { g.state = "race"; g.stateT = 0; g.lapStart = 0; ev.push("go"); }
    return ev;
  }
  if (g.state === "race" || g.state === "finished") g.raceT += dt;
  const me = player(g);

  for (const c of g.cars) {
    if (c.lap >= LAPS) { // סיים — מאט ונוסע לאט
      drive(g, tr, c, false, c.ai ? aiControl(g, tr, c).steer : 0, dt);
      continue;
    }
    const ctl = c.ai ? aiControl(g, tr, c) : g.state === "race" ? g.input : { throttle: false, steer: 0 };
    const lapBefore = c.lap;
    drive(g, tr, c, ctl.throttle, Math.max(-1, Math.min(1, ctl.steer)), dt);
    if (c.lap > lapBefore && c.lap >= LAPS) c.finishT = g.raceT;
    if (!c.ai && c.lap > lapBefore && c.lap >= 1) {
      const lt = g.raceT - g.lapStart; g.lapStart = g.raceT; g.lapTimes.push(lt);
      if (!g.bestLap || lt < g.bestLap) { g.bestLap = lt; if (g.lapTimes.length > 1) ev.push("best-lap"); }
      if (c.lap === LAPS - 1) ev.push("final-lap"); else if (c.lap < LAPS) ev.push("lap");
    }
  }

  // התנגשויות בין מכוניות
  for (let i = 0; i < g.cars.length; i++) for (let k = i + 1; k < g.cars.length; k++) {
    const a = g.cars[i], b = g.cars[k], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 30) {
      const push = (30 - d) / 2, nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      a.speed *= 0.97; b.speed *= 0.97;
      if (a === me || b === me) ev.push("bump");
    }
  }

  // מקום
  const ranked = [...g.cars].sort((a, b) => progress(tr, b) - progress(tr, a));
  g.lastPos = g.pos; g.pos = ranked.indexOf(me) + 1;
  if (g.state === "race" && g.pos < g.lastPos) ev.push("overtake");
  if (me.off > HALF + 4 && me.speed > 60 && g.state === "race") { g.offT += dt; if (g.offT > 0.5) { g.offT = -1.5; ev.push("offroad"); } } else if (g.offT > 0) g.offT = 0;

  // סיום של השחקן
  if (g.state === "race" && me.lap >= LAPS) {
    const pos = 1 + g.cars.filter((c) => c.ai && c.lap >= LAPS).length;
    const pts = Math.round(RACE_PTS[pos - 1] * (1 + g.race * 0.25));
    g.score += pts; g.result = { pos, pts }; g.pos = pos;
    g.state = "finished"; g.stateT = 0; ev.push("finish");
  }
  if (g.state === "finished" && g.stateT > 4) {
    if (g.result && g.result.pos <= 3) { g.race++; setupRace(g); ev.push("next-race"); }
    else { g.state = "over"; g.stateT = 0; ev.push("over"); }
  }
  return ev;
}

export function serialize(g: Game) { return JSON.stringify(g); }
export function deserialize(s: string | null): Game | null {
  if (!s) return null;
  try {
    const o = JSON.parse(s);
    if (o?.v !== SAVE_VERSION || !Array.isArray(o.cars) || o.cars.length !== 4 || !Number.isFinite(o.score) || o.state === "over") return null;
    o.input = { throttle: false, steer: 0 };
    return o as Game;
  } catch { return null; }
}
