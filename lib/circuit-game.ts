/**
 * "אליפות המסלול" — משחק מירוץ מקורי במבט מלמעלה: 3 הקפות מול 3 מתחרים, מצלמה שמסתובבת עם המסלול.
 *
 * שליטה אינטואיטיבית (גרסה 2): המכונית עוקבת אחרי המסלול בעצמה — גרירה ימינה/שמאלה מזיזה אותה על רוחב המסלול
 * (קו מירוץ, עקיפות), אצבע על המסך = גז, הרמת האצבע = בלימה. האתגר האמיתי הוא מהירות בסיבובים:
 * לכל סיבוב יש מהירות מרבית לפי הרדיוס שלו, ומי שנכנס מהר מדי — האחיזה נגמרת והמכונית מחליקה החוצה אל החצץ.
 * הקו הפנימי קצר יותר (כמו במציאות), והמסלולים בנויים מישורות, קשתות ברדיוס אמיתי, סיכות שיער, שיקיינים וסדרות S.
 * אליפות: מסיימים במקום 1–3 — עוברים למסלול הבא (המתחרים מהירים יותר); מקום אחרון — סוף.
 * מנוע טהור — בלי DOM — נבדק ב-tests/racing-games.test.mts.
 */

export const W = 398;
export const H = 560;
export const HALF = 66; // חצי רוחב המסלול
export const LAPS = 3;
export const SAVE_VERSION = 2;
export const DS = 8; // מרווח בין נקודות המסלול (פיקסלים)
export const VMAX = 300; // ~345 קמ"ש בתצוגה
export const GRIP = 330; // תאוצה צידית מרבית על אספלט (פיקסלים/שנייה²)
const GRIP_SAND = 190;
const ACCEL = 150, BRAKE = 330, COAST = 90;
const WALL = HALF + 58; // גדר הצמיגים מעבר לחצץ

export type Pt = { x: number; y: number };
/** מסלול = מצולע של נקודות פנייה, ולכל נקודה רדיוס הקשת שבה (כמו בשרטוט מסלול אמיתי) — נסגר תמיד */
export type TrackDef = { name: string; theme: number; pts: [number, number, number][] };
/** המסלולים: מקוריים, בהשראת מבנה של מסלולי מירוץ אמיתיים — ישורה ראשית ארוכה, סיבוב 1 כבד, שיקיין, סדרת S, סיכת שיער */
export const TRACKS: TrackDef[] = [
  { name: "עמק ירוק", theme: 0, pts: [[-700, 0, 200], [800, 0, 170], [820, 500, 230], [450, 640, 200], [100, 470, 140], [-260, 760, 170], [-720, 700, 200], [-860, 300, 220]] },
  { name: "חוף זהב", theme: 1, pts: [[-900, 0, 160], [1150, 0, 120], [1230, 560, 190], [880, 640, 240], [740, 560, 70], [590, 680, 70], [-120, 720, 160], [-260, 1060, 80], [-520, 1080, 80], [-560, 760, 150], [-960, 620, 120]] },
  { name: "פסגות", theme: 2, pts: [[-650, 0, 130], [480, 0, 100], [660, 300, 110], [360, 430, 110], [620, 660, 120], [320, 920, 95], [-200, 820, 140], [-330, 520, 110], [-720, 470, 120]] },
  { name: "אורות העיר", theme: 3, pts: [[-720, 0, 90], [700, 0, 85], [700, 420, 85], [300, 420, 85], [300, 760, 85], [820, 760, 90], [820, 1120, 95], [-720, 1120, 95], [-720, 720, 60], [-610, 620, 60], [-720, 520, 60]] },
];

export type Track = { path: Pt[]; dir: number[]; k: number[]; len: number[]; total: number; n: number; corners: Corner[] };
/** סיבוב: טווח נקודות, כיוון, ומהירות מרבית בקודקוד */
export type Corner = { i0: number; i1: number; apex: number; dir: 1 | -1; vc: number; sharp: boolean };

const wrapA = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/** בונה את קו המרכז: ישורות וקשתות משיקות בכל נקודת פנייה */
function build(def: TrackDef): Pt[] {
  const P = def.pts, m = P.length, pts: Pt[] = [];
  const seg = P.map((p, i) => { const q = P[(i + 1) % m], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return { ux: dx / l, uy: dy / l, l }; });
  const corner = P.map((p, i) => {
    const u = seg[(i - 1 + m) % m], v = seg[i];
    const th = wrapA(Math.atan2(v.uy, v.ux) - Math.atan2(u.uy, u.ux));
    const r = Math.min(p[2], (0.48 * Math.min(u.l, v.l)) / Math.max(1e-6, Math.tan(Math.abs(th) / 2)));
    const tl = r * Math.tan(Math.abs(th) / 2);
    return { th, r, a: { x: p[0] - u.ux * tl, y: p[1] - u.uy * tl }, b: { x: p[0] + v.ux * tl, y: p[1] + v.uy * tl }, h: Math.atan2(u.uy, u.ux) };
  });
  for (let i = 0; i < m; i++) {
    const c = corner[i], nx = corner[(i + 1) % m];
    // קשת בנקודה i
    const arc = Math.abs(c.th) * c.r, n = Math.max(1, Math.round(arc / DS)), d = arc / n, dh = c.th / n;
    let x = c.a.x, y = c.a.y, h = c.h;
    for (let j = 0; j < n; j++) { pts.push({ x, y }); const hm = h + dh / 2; x += Math.cos(hm) * d; y += Math.sin(hm) * d; h += dh; }
    // ישורה עד תחילת הקשת הבאה
    const sx = nx.a.x - c.b.x, sy = nx.a.y - c.b.y, sl = Math.hypot(sx, sy), k = Math.max(1, Math.round(sl / DS));
    for (let j = 0; j < k; j++) pts.push({ x: c.b.x + (sx * j) / k, y: c.b.y + (sy * j) / k });
  }
  return pts;
}

const cache = new Map<number, Track>();
export function trackOf(i: number): Track {
  const key = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length;
  const hit = cache.get(key); if (hit) return hit;
  const def = TRACKS[key], pts = build(def);
  // הנקודות מתחילות בקשת של נקודה 0; קו הזינוק ב-60% מהישורה הראשית (אחרי הקשת)
  let st = 0; while (st < pts.length - 1 && Math.hypot(pts[st + 1].x - pts[st].x, pts[st + 1].y - pts[st].y) > 0 && Math.abs(wrapA(Math.atan2(pts[st + 2].y - pts[st + 1].y, pts[st + 2].x - pts[st + 1].x) - Math.atan2(pts[st + 1].y - pts[st].y, pts[st + 1].x - pts[st].x))) > 1e-4) st++;
  let en = st; while (en < pts.length - 2 && Math.abs(wrapA(Math.atan2(pts[en + 2].y - pts[en + 1].y, pts[en + 2].x - pts[en + 1].x) - Math.atan2(pts[en + 1].y - pts[en].y, pts[en + 1].x - pts[en].x))) < 1e-4) en++;
  const shift = Math.round(st + (en - st) * 0.6);
  const path = [...pts.slice(shift), ...pts.slice(0, shift)], n = path.length;
  const dir = path.map((p, j) => { const q = path[(j + 1) % n]; return Math.atan2(q.y - p.y, q.x - p.x); });
  const raw = dir.map((_, j) => wrapA(dir[(j + 1) % n] - dir[(j - 1 + n) % n]) / (2 * DS));
  const k = raw.map((_, j) => { let s = 0; for (let d = -3; d <= 3; d++) s += raw[(j + d + n) % n]; return s / 7; });
  const len = [0]; for (let j = 1; j <= n; j++) { const p = path[j - 1], q = path[j % n]; len.push(len[j - 1] + Math.hypot(q.x - p.x, q.y - p.y)); }
  // זיהוי סיבובים (רדיוס קטן מ-420)
  const corners: Corner[] = [];
  let j = 0; while (j < n && Math.abs(k[j]) > 1 / 420) j++;
  for (let c = 0; c < n; c++) {
    const idx = (j + c) % n; if (Math.abs(k[idx]) <= 1 / 420) continue;
    let e = c; while (e + 1 < n && Math.abs(k[(j + e + 1) % n]) > 1 / 420 && Math.sign(k[(j + e + 1) % n]) === Math.sign(k[idx])) e++;
    let apex = idx, km = 0; for (let q = c; q <= e; q++) { const w = (j + q) % n; if (Math.abs(k[w]) > km) { km = Math.abs(k[w]); apex = w; } }
    const vc = Math.min(VMAX, Math.sqrt(GRIP / km));
    corners.push({ i0: idx, i1: (j + e) % n, apex, dir: k[idx] > 0 ? 1 : -1, vc, sharp: vc < 240 });
    c = e;
  }
  const tr = { path, dir, k, len, total: len[n], n, corners };
  cache.set(key, tr);
  return tr;
}
const mod = (a: number, n: number) => ((a % n) + n) % n;
export const dirAt = (tr: Track, i: number) => tr.dir[mod(Math.round(i), tr.n)];
/** כמה המסלול מסתובב מנקודה i קדימה */
export function curveAhead(tr: Track, i: number, ahead = 12) { return wrapA(dirAt(tr, i + ahead) - dirAt(tr, i)); }
/** עקמומיות (1/רדיוס, חיובי = ימינה) במרחק s לאורך המסלול */
export const curvAt = (tr: Track, s: number) => tr.k[mod(Math.floor(s / DS), tr.n)];
export function posAt(tr: Track, s: number, lat: number) {
  const u = mod(s, tr.total) / DS, i = Math.floor(u), f = u - i, a = tr.path[mod(i, tr.n)], b = tr.path[mod(i + 1, tr.n)];
  const d = tr.dir[mod(i, tr.n)];
  return { x: a.x + (b.x - a.x) * f - Math.sin(d) * lat, y: a.y + (b.y - a.y) * f + Math.cos(d) * lat, dir: d };
}

export type Car = {
  id: number; name: string; color: string; ai: boolean;
  s: number; lat: number; latV: number; target: number; slide: number;
  x: number; y: number; ang: number; speed: number; slip: number;
  idx: number; lap: number; // lap=-1 לפני קו הזינוק; LAPS = סיים
  skill: number; finishT: number; off: number; // off: מרחק מהמרכז
};
export type Skid = { x: number; y: number; a: number };
export type Event = "count" | "go" | "lap" | "final-lap" | "finish" | "bump" | "offroad" | "overtake" | "next-race" | "over" | "best-lap" | "slide";

export type Game = {
  v: number;
  race: number;
  state: "count" | "race" | "finished" | "over";
  stateT: number; t: number; raceT: number;
  cars: Car[];
  input: { throttle: boolean; steer: number };
  score: number; pos: number; lastPos: number;
  lapStart: number; bestLap: number; lapTimes: number[];
  skids: Skid[];
  result: { pos: number; pts: number } | null;
  offT: number; slideT: number;
};

const AI = [
  { name: "להבה", color: "#ef4444", skill: 0.955 },
  { name: "שמש", color: "#f59e0b", skill: 0.925 },
  { name: "אזמרגד", color: "#10b981", skill: 0.895 },
];

export function newGame(): Game {
  const g = { v: SAVE_VERSION, race: 0, score: 0, t: 0 } as Game;
  setupRace(g);
  return g;
}

export function setupRace(g: Game) {
  const tr = trackOf(g.race);
  g.cars = [];
  // גריד: שתי שורות מאחורי קו הזינוק, השחקן מתחיל אחרון
  const slots: [number, number][] = [[-44, -24], [-88, 24], [-132, -24], [-176, 24]];
  for (let i = 0; i < 4; i++) {
    const [s, lat] = slots[i === 0 ? 3 : i - 1];
    const ai = i > 0, d = ai ? AI[i - 1] : null;
    const c: Car = {
      id: i, name: d ? d.name : "אתם", color: d ? d.color : "#1d4aa8", ai,
      s, lat, latV: 0, target: lat, slide: 0, x: 0, y: 0, ang: 0, speed: 0, slip: 0, idx: 0, lap: -1,
      skill: d ? d.skill * (0.92 + Math.min(0.18, g.race * 0.045)) : 1, finishT: 0, off: Math.abs(lat),
    };
    place(tr, c); g.cars.push(c);
  }
  g.state = "count"; g.stateT = 0; g.raceT = 0;
  g.input = { throttle: false, steer: 0 };
  g.pos = 4; g.lastPos = 4; g.lapStart = 0; g.bestLap = 0; g.lapTimes = [];
  g.skids = []; g.result = null; g.offT = 0; g.slideT = 0;
}

function place(tr: Track, c: Car) {
  const p = posAt(tr, c.s, c.lat);
  c.x = p.x; c.y = p.y; c.ang = p.dir + Math.atan2(c.latV, Math.max(40, c.speed)); c.slip = c.slide;
  c.idx = mod(Math.floor(c.s / DS), tr.n); c.lap = Math.floor(c.s / tr.total); c.off = Math.abs(c.lat);
}

export const progress = (_tr: Track, c: Car) => c.s + (c.lap >= LAPS ? 1e7 - c.finishT * 10 : 0);
export const player = (g: Game) => g.cars[0];
export const RACE_PTS = [3000, 2000, 1200, 300];

/** מהירות מותרת עכשיו כדי להספיק לבלום לכל הסיבובים שבדרך (עד 700 פיקסלים קדימה) */
export function safeSpeed(tr: Track, s: number, grip = GRIP, brake = BRAKE) {
  let v = VMAX;
  for (let d = 0; d <= 700; d += DS * 2) {
    const k = Math.abs(curvAt(tr, s + d)); if (k < 1 / 900) continue;
    v = Math.min(v, Math.sqrt(grip / k + 2 * brake * d));
  }
  return v;
}
/** הסיבוב הבא (לתצוגה): מרחק, כיוון, מהירות מרבית והאם צריך לבלום עכשיו */
export function nextCorner(g: Game) {
  const tr = trackOf(g.race), me = player(g);
  for (let d = 0; d < 900; d += DS) {
    const k = curvAt(tr, me.s + d);
    if (Math.abs(k) > 1 / 300) {
      const vc = Math.sqrt(GRIP / Math.max(Math.abs(k), ...[40, 80, 120].map((e) => Math.abs(curvAt(tr, me.s + d + e)))));
      const brake = me.speed > Math.sqrt(vc * vc + 2 * BRAKE * d) * 0.97;
      return { dist: d, dir: Math.sign(k) as 1 | -1, vc, brake, sharp: vc < 240 };
    }
  }
  return null;
}

function drive(g: Game, tr: Track, c: Car, throttle: boolean, dt: number, ev: Event[]) {
  const offroad = c.off > HALF + 2;
  const vmax = VMAX * c.skill * (offroad ? 0.5 : 1);
  // בזמן החלקה הגלגלים מסתובבים בריק — הגז לא מאיץ
  if (throttle) c.speed += (c.speed < vmax ? (Math.abs(c.slide) > 0.1 ? 0 : ACCEL * (1 - 0.45 * c.speed / VMAX)) : -280) * dt;
  else c.speed -= (c.lap >= LAPS ? COAST : BRAKE) * dt;
  if (offroad && c.speed > vmax) c.speed -= 260 * dt;
  c.speed = Math.max(0, Math.min(c.speed, VMAX * 1.04));

  // היגוי: מתקרבים ליעד הצידי בקצב שתלוי במהירות
  const k = curvAt(tr, c.s), maxLat = 70 + c.speed * 0.45;
  // אחיזה: מהר מדי לרדיוס — המכונית מחליקה החוצה, מאבדת מהירות, ואין לה אחיזה לתקן (ההיגוי נחלש)
  const denom = Math.max(0.35, 1 - k * c.lat), ke = k / denom;
  const need = c.speed * c.speed * Math.abs(ke), grip = (offroad ? GRIP_SAND : GRIP) * (c.ai ? 0.97 + 0.03 * c.skill : 1);
  const excess = Math.max(0, need - grip), authority = Math.max(0.1, 1 - excess / (grip * 0.5));
  const want = Math.max(-maxLat, Math.min(maxLat, (c.target - c.lat) * 4.2)) * authority;
  c.latV += (want - c.latV) * Math.min(1, dt * 7);
  if (excess > 0) { c.lat -= Math.sign(ke) * excess * 0.9 * dt; c.speed -= excess * 0.65 * dt; }
  c.slide += ((excess > 0 ? -Math.sign(ke) * Math.min(0.5, excess / 500) : 0) - c.slide) * Math.min(1, dt * 6);
  c.lat += c.latV * dt;
  // גדר צמיגים
  if (Math.abs(c.lat) > WALL) { c.lat = Math.sign(c.lat) * WALL; c.latV = 0; if (c.speed > 90) { c.speed *= 0.72; if (!c.ai) ev.push("bump"); } c.target = Math.max(-HALF, Math.min(HALF, c.target)); }
  c.s += (c.speed * dt) / denom;
  place(tr, c);
  if (Math.abs(c.slip) > 0.12 && c.speed > 110) { g.skids.push({ x: c.x, y: c.y, a: c.ang + c.slip }); if (g.skids.length > 700) g.skids.shift(); }
  return excess;
}

function aiControl(g: Game, tr: Track, c: Car) {
  // קו מירוץ: פנימה לקראת הקודקוד, החוצה ביציאה
  let kk = 0; for (let d = 40; d <= 200; d += 40) kk += curvAt(tr, c.s + d);
  let line = Math.max(-HALF * 0.62, Math.min(HALF * 0.62, (kk / 5) * 9000));
  // עקיפה: מכונית איטית מלפנים — עוברים לצד השני
  for (const o of g.cars) {
    if (o === c) continue;
    const ds = o.s - c.s;
    if (ds > 0 && ds < 90 && Math.abs(o.lat - line) < 30) line = o.lat > 0 ? o.lat - 44 : o.lat + 44;
  }
  c.target = Math.max(-HALF * 0.8, Math.min(HALF * 0.8, line));
  // מהירות יעד לפי הסיבובים שבדרך + "גומייה" קלה מול השחקן
  const me = player(g), gap = (c.s - me.s) / tr.total;
  const rubber = gap > 0.18 ? 0.94 : gap < -0.2 ? 1.05 : 1;
  const vt = Math.min(VMAX * c.skill * rubber, safeSpeed(tr, c.s, GRIP * (0.9 + 0.08 * c.skill), BRAKE * 0.9) * (0.97 + 0.03 * c.skill));
  return c.speed < vt;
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
  g.raceT += dt;
  const me = player(g);

  for (const c of g.cars) {
    const done = c.lap >= LAPS;
    let throttle: boolean;
    if (c.ai) throttle = !done && aiControl(g, tr, c);
    else {
      throttle = g.state === "race" && g.input.throttle;
      if (g.state === "race") c.target = Math.max(-(HALF + 40), Math.min(HALF + 40, c.target + g.input.steer * 190 * dt));
    }
    if (done) throttle = false;
    const lapBefore = c.lap;
    const excess = drive(g, tr, c, throttle, dt, ev);
    if (!c.ai && excess > 60 && g.state === "race") { g.slideT += dt; if (g.slideT > 0.25) { g.slideT = -1.2; ev.push("slide"); } } else if (!c.ai && g.slideT > 0) g.slideT = 0;
    if (c.lap > lapBefore && c.lap >= LAPS && !done) c.finishT = g.raceT;
    if (!c.ai && c.lap > lapBefore && c.lap >= 1 && lapBefore >= 0) {
      const lt = g.raceT - g.lapStart; g.lapStart = g.raceT; g.lapTimes.push(lt);
      if (!g.bestLap || lt < g.bestLap) { g.bestLap = lt; if (g.lapTimes.length > 1) ev.push("best-lap"); }
      if (c.lap === LAPS - 1) ev.push("final-lap"); else if (c.lap < LAPS) ev.push("lap");
    }
  }

  // מגע בין מכוניות (במרחב המסלול)
  for (let i = 0; i < g.cars.length; i++) for (let k = i + 1; k < g.cars.length; k++) {
    const a = g.cars[i], b = g.cars[k], ds = b.s - a.s, dl = b.lat - a.lat;
    if (Math.abs(ds) < 40 && Math.abs(dl) < 24) {
      const push = (24 - Math.abs(dl)) / 2 + 0.5, sgn = dl >= 0 ? 1 : -1;
      a.lat -= sgn * push; b.lat += sgn * push;
      const [rear, front] = ds > 0 ? [a, b] : [b, a];
      if (rear.speed > front.speed) rear.speed = front.speed * 0.98;
      if ((a === me || b === me) && Math.abs(ds) < 36) ev.push("bump");
      place(tr, a); place(tr, b);
    }
  }

  // מקום
  const ranked = [...g.cars].sort((a, b) => progress(tr, b) - progress(tr, a));
  g.lastPos = g.pos; g.pos = ranked.indexOf(me) + 1;
  if (g.state === "race" && g.pos < g.lastPos) ev.push("overtake");
  if (me.off > HALF + 2 && me.speed > 60 && g.state === "race") { g.offT += dt; if (g.offT > 0.4) { g.offT = -1.5; ev.push("offroad"); } } else if (g.offT > 0) g.offT = 0;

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
