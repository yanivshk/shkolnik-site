/**
 * מכ״ם הגשם של השירות המטאורולוגי — פענוח התמונה, וקטור תנועת העננים ודגימת נקודה.
 * בלי תלויות (רץ בדפדפן על נתוני הפיקסלים; נבדק ב-tests/rain-motion.test.mts).
 *
 * התמונה: 940×940 פיקסלים, ריבוע של 560 ק״מ (כ-0.6 ק״מ לפיקסל), בגבולות RADAR_BOUNDS.
 * וקטור התנועה: לכל זוג פריימים עוקבים מחפשים את ההזזה שבה הגשם החזק (מעל 4 מ״מ/שעה) הכי חופף
 * (קורלציה מנורמלת) — קודם ברשת גסה ואחר כך ברזולוציה מלאה עם עידון תת-פיקסלי; הזוגות משוקללים לפי כמות הגשם.
 * תחזית קצרת טווח: הפריים האחרון מוזז לאורך הווקטור לפי הזמן שנבחר.
 */

export const RADAR_SIZE = 940;
export const RADAR_KM = 560;
export const KM_PER_PX = RADAR_KM / RADAR_SIZE;
/** [[דרום, מערב], [צפון, מזרח]] */
export const RADAR_BOUNDS: [[number, number], [number, number]] = [[29.46, 31.85], [34.58, 37.84]];
export const FRAME_MINUTES = 5;

/** סולם הצבעים הרשמי של השירות המטאורולוגי (מ״מ/שעה) */
export const RAIN_SCALE: { mm: number; color: string }[] = [
  { mm: 0.1, color: "#0165ef" }, { mm: 0.2, color: "#00c3c9" }, { mm: 0.7, color: "#00a09b" }, { mm: 1.2, color: "#008c4d" },
  { mm: 2, color: "#00b02c" }, { mm: 4, color: "#01d31c" }, { mm: 6, color: "#12f218" }, { mm: 9, color: "#7cff21" },
  { mm: 13, color: "#fefd19" }, { mm: 18, color: "#ffcf00" }, { mm: 24, color: "#ffa800" }, { mm: 30, color: "#ff7d01" },
  { mm: 40, color: "#fb3f00" }, { mm: 50, color: "#e10a12" }, { mm: 100, color: "#d00078" }, { mm: 200, color: "#ff00fe" },
];
const RGB = RAIN_SCALE.map(({ mm, color }) => ({ mm, r: parseInt(color.slice(1, 3), 16), g: parseInt(color.slice(3, 5), 16), b: parseInt(color.slice(5, 7), 16) }));
/** מרחק צבע מקסימלי (בריבוע) לזיהוי — מעבר לזה זה לא פיקסל גשם (קווי מתאר, טקסט) */
const MAX_DIST = 5000;

/** צבע → עוצמת גשם (מ״מ/שעה), או 0 */
export function colorToMm(r: number, g: number, b: number): number {
  let best = 0, dist = MAX_DIST;
  for (const c of RGB) {
    const d = (r - c.r) ** 2 + (g - c.g) ** 2 + (b - c.b) ** 2;
    if (d < dist) { dist = d; best = c.mm; }
  }
  return best;
}

/** RGBA של התמונה → מערך עוצמות (מ״מ/שעה), שורה אחרי שורה */
export function decodeFrame(rgba: ArrayLike<number>, size = RADAR_SIZE): Float32Array {
  const out = new Float32Array(size * size);
  const cache = new Map<number, number>();
  for (let i = 0; i < out.length; i++) {
    const p = i * 4;
    if (rgba[p + 3] < 20) continue;
    const key = (rgba[p] << 16) | (rgba[p + 1] << 8) | rgba[p + 2];
    let v = cache.get(key);
    if (v === undefined) { v = colorToMm(rgba[p], rgba[p + 1], rgba[p + 2]); cache.set(key, v); }
    out[i] = v;
  }
  return out;
}

/** רק גשם חזק (מעל הסף) נכנס לחישוב התנועה; מחזיר משקלים וסה״כ */
function strong(frame: Float32Array, threshold: number) {
  const w = new Float32Array(frame.length);
  let mass = 0;
  for (let i = 0; i < frame.length; i++) if (frame[i] > threshold) { w[i] = frame[i] - threshold; mass += w[i]; }
  return { w, mass };
}

/** הקטנה (סכום בלוקים) לחיפוש גס */
function shrink(a: Float32Array, size: number, k: number): Float32Array {
  const n = size / k, out = new Float32Array(n * n);
  for (let y = 0; y < size; y++) {
    const oy = Math.floor(y / k) * n, row = y * size;
    for (let x = 0; x < size; x++) { const v = a[row + x]; if (v) out[oy + Math.floor(x / k)] += v; }
  }
  return out;
}

/** קורלציה מנורמלת בין a לבין b כשמזיזים את a ב-(dx,dy), עם קנס על חפיפה חלקית */
function score(a: Float32Array, b: Float32Array, n: number, dx: number, dy: number, ma: number, mb: number): number {
  let ab = 0, sa = 0, sb = 0, aa = 0, bb = 0;
  const x0 = Math.max(0, dx), x1 = Math.min(n, n + dx), y0 = Math.max(0, dy), y1 = Math.min(n, n + dy);
  for (let y = y0; y < y1; y++) {
    const ra = (y - dy) * n - dx, rb = y * n;
    for (let x = x0; x < x1; x++) {
      const vb = b[rb + x]; if (!vb) continue;
      const va = a[ra + x]; if (!va) continue;
      ab += va * vb; sa += va; sb += vb; aa += va * va; bb += vb * vb;
    }
  }
  if (!ab) return 0;
  return (ab / Math.sqrt(aa * bb)) * (Math.min(sa, sb) / Math.min(ma, mb));
}

function best(a: Float32Array, b: Float32Array, n: number, xr: [number, number], yr: [number, number], ma: number, mb: number) {
  let r = { dx: 0, dy: 0, s: -1 };
  for (let dx = xr[0]; dx <= xr[1]; dx++) for (let dy = yr[0]; dy <= yr[1]; dy++) {
    const s = score(a, b, n, dx, dy, ma, mb);
    if (s > r.s) r = { dx, dy, s };
  }
  return r;
}

export type Motion = {
  eastPx: number; northPx: number; // לכל 5 דקות
  eastKm: number; northKm: number;
  speedKmh: number;
  bearing: number; // לאן הגשם נע (0 = צפונה, 90 = מזרחה)
  direction: string;
  pairs: number;
};

const DIRS = ["צפונה", "צפון־מזרחה", "מזרחה", "דרום־מזרחה", "דרומה", "דרום־מערבה", "מערבה", "צפון־מערבה"];
const MIN_MASS = 200; // מעט מדי גשם חזק — אין על מה לחשב
const MAX_KMH = 150; // תוצאה מהירה מזה — כנראה התאמה שגויה

/** הזזה (בפיקסלים) בין שני פריימים עוקבים, או null */
export function pairShift(prev: Float32Array, next: Float32Array, threshold = 4, size = RADAR_SIZE): { dx: number; dy: number; weight: number } | null {
  const a = strong(prev, threshold), b = strong(next, threshold);
  if (a.mass < MIN_MASS || b.mass < MIN_MASS) return null;
  // חיפוש גס ברשת מוקטנת פי 4 (מערבה-מזרחה: רוחות מערביות שולטות), ואז עידון ברזולוציה מלאה
  const k = 4, n = size / k;
  const sa = shrink(a.w, size, k), sb = shrink(b.w, size, k);
  const sum = (x: Float32Array) => x.reduce((s, v) => s + v, 0);
  const c = best(sa, sb, n, [-3, 6], [-4, 4], sum(sa), sum(sb));
  const f = best(a.w, b.w, size, [c.dx * k - k, c.dx * k + k], [c.dy * k - k, c.dy * k + k], a.mass, b.mass);
  // עידון תת-פיקסלי (פרבולה סביב המקסימום)
  const s0 = score(a.w, b.w, size, f.dx, f.dy, a.mass, b.mass);
  const para = (m: number, p: number) => { const d = m - 2 * s0 + p; return d ? Math.max(-0.5, Math.min(0.5, (0.5 * (m - p)) / d)) : 0; };
  const dx = f.dx + para(score(a.w, b.w, size, f.dx - 1, f.dy, a.mass, b.mass), score(a.w, b.w, size, f.dx + 1, f.dy, a.mass, b.mass));
  const dy = f.dy + para(score(a.w, b.w, size, f.dx, f.dy - 1, a.mass, b.mass), score(a.w, b.w, size, f.dx, f.dy + 1, a.mass, b.mass));
  return { dx, dy, weight: Math.min(a.mass, b.mass) };
}

/** וקטור תנועה משוקלל מכל הזוגות העוקבים (הפריימים מהישן לחדש) */
export function motionVector(frames: Float32Array[], threshold = 4, size = RADAR_SIZE): Motion | null {
  const pairs: { dx: number; dy: number; weight: number }[] = [];
  for (let i = 0; i < frames.length - 1; i++) {
    const p = pairShift(frames[i], frames[i + 1], threshold, size);
    if (p && Math.hypot(p.dx, p.dy) * KM_PER_PX * (60 / FRAME_MINUTES) <= MAX_KMH) pairs.push(p);
  }
  if (!pairs.length) return null;
  const W = pairs.reduce((s, p) => s + p.weight, 0);
  const eastPx = pairs.reduce((s, p) => s + p.dx * p.weight, 0) / W;
  const northPx = -pairs.reduce((s, p) => s + p.dy * p.weight, 0) / W; // בתמונה y גדל דרומה
  const bearing = ((Math.atan2(eastPx, northPx) * 180) / Math.PI + 360) % 360;
  return {
    eastPx, northPx,
    eastKm: eastPx * KM_PER_PX, northKm: northPx * KM_PER_PX,
    speedKmh: Math.hypot(eastPx, northPx) * KM_PER_PX * (60 / FRAME_MINUTES),
    bearing, direction: DIRS[Math.round(bearing / 45) % 8], pairs: pairs.length,
  };
}

/** קו רוחב/אורך → פיקסל בתמונה (קירוב לינארי, מספיק לריבוע של 560 ק״מ) */
export function toPixel(lat: number, lon: number, size = RADAR_SIZE): { x: number; y: number } | null {
  const [[s, w], [n, e]] = RADAR_BOUNDS;
  const x = ((lon - w) / (e - w)) * size, y = ((n - lat) / (n - s)) * size;
  return x < 0 || y < 0 || x >= size || y >= size ? null : { x, y };
}

/** עוצמת הגשם בנקודה — המקסימום ברדיוס של ~2 פיקסלים (כ-1.2 ק״מ), אחרי הזזה אופציונלית (תחזית) */
export function sampleAt(frame: Float32Array, lat: number, lon: number, shift = { eastPx: 0, northPx: 0 }, size = RADAR_SIZE): number {
  const p = toPixel(lat, lon, size);
  if (!p) return 0;
  // בתחזית המכ״ם זז בווקטור, אז הגשם שיגיע לנקודה נמצא עכשיו "מאחוריה"
  const cx = Math.round(p.x - shift.eastPx), cy = Math.round(p.y + shift.northPx);
  let m = 0;
  for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) {
    if (x < 0 || y < 0 || x >= size || y >= size) continue;
    const v = frame[y * size + x]; if (v > m) m = v;
  }
  return m;
}

/** גבולות התמונה אחרי הזזה בפיקסלים (לתחזית: הפריים האחרון מוזז) */
export function shiftedBounds(eastPx: number, northPx: number): [[number, number], [number, number]] {
  const [[s, w], [n, e]] = RADAR_BOUNDS;
  const mPerPx = (RADAR_KM * 1000) / RADAR_SIZE;
  const midLat = (s + n) / 2;
  const dLat = (northPx * mPerPx) / 110540;
  const dLon = (eastPx * mPerPx) / (111320 * Math.cos((midLat * Math.PI) / 180));
  return [[s + dLat, w + dLon], [n + dLat, e + dLon]];
}

/** סף "יורד גשם" (מ״מ/שעה) — הדרגה הנמוכה בסולם */
export const WET = 0.1;

export type RainWindow =
  | { state: "raining"; endsIn: number | null; peak: number } // יורד עכשיו; endsIn = דקות עד שיחלוף (null = לא בשעה הקרובה)
  | { state: "coming"; startsIn: number; endsIn: number | null; peak: number } // יגיע בעוד startsIn ויחלוף בעוד endsIn (מעכשיו)
  | { state: "dry" }; // לא יורד ולא צפוי בשעה הקרובה

/**
 * מתי הגשם יגיע ומתי יחלוף — לפי עוצמת הגשם בנקודה בפריים הנוכחי ובפריימי התחזית (כל FRAME_MINUTES דקות).
 * now = עוצמה עכשיו, ahead = עוצמה בכל צעד תחזית (+5, +10, ...). "יחלוף" = הצעד הראשון בלי גשם אחרי שהגשם התחיל.
 */
export function rainWindow(now: number, ahead: number[]): RainWindow {
  const wet = (v: number) => v >= WET;
  const peakFrom = (from: number, to: number) => Math.max(now >= WET && from < 0 ? now : 0, ...ahead.slice(Math.max(0, from), to));
  if (wet(now)) {
    const stop = ahead.findIndex((v) => !wet(v));
    return { state: "raining", endsIn: stop < 0 ? null : (stop + 1) * FRAME_MINUTES, peak: peakFrom(-1, stop < 0 ? ahead.length : stop) };
  }
  const start = ahead.findIndex(wet);
  if (start < 0) return { state: "dry" };
  const stopRel = ahead.slice(start).findIndex((v) => !wet(v));
  const stop = stopRel < 0 ? -1 : start + stopRel;
  return { state: "coming", startsIn: (start + 1) * FRAME_MINUTES, endsIn: stop < 0 ? null : (stop + 1) * FRAME_MINUTES, peak: peakFrom(start, stop < 0 ? ahead.length : stop) };
}
