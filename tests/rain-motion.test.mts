/**
 * בדיקות למכ״ם הגשם: פענוח צבעים, וקטור תנועה, דגימת נקודה והזזת התמונה.
 * הרצה: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { colorToMm, decodeFrame, KM_PER_PX, motionVector, RADAR_BOUNDS, RADAR_SIZE, sampleAt, shiftedBounds, toPixel } from "../lib/rain-motion.ts";

const N = RADAR_SIZE;
/** פריים סינתטי: כמה "תאי גשם" אליפטיים בעוצמה יורדת מהמרכז, מוזזים ב-(dx,dy) פיקסלים */
function frame(dx: number, dy: number): Float32Array {
  const f = new Float32Array(N * N);
  const cells = [[300, 420, 40, 22, 24], [520, 380, 28, 16, 13], [420, 600, 35, 20, 30], [250, 250, 20, 30, 9]];
  for (const [cx, cy, rx, ry, peak] of cells) {
    for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d > 1) continue;
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < N && Y < N) f[Y * N + X] = Math.max(f[Y * N + X], peak * (1 - d));
    }
  }
  return f;
}

test("צבע → עוצמה לפי הסולם הרשמי; צבע זר → 0", () => {
  assert.equal(colorToMm(0x01, 0xd3, 0x1c), 4);
  assert.equal(colorToMm(0xff, 0x00, 0xfe), 200);
  assert.equal(colorToMm(0x02, 0x66, 0xee), 0.1); // קרוב לכחול של 0.1
  assert.equal(colorToMm(255, 255, 255), 0); // לבן (טקסט/רקע) — לא גשם
});

test("פענוח RGBA: שקוף = אין גשם", () => {
  const px = new Uint8ClampedArray([0xfe, 0xfd, 0x19, 255, 0, 0, 0, 0]);
  const f = decodeFrame(px.slice(0, 4), 1);
  assert.equal(f[0], 13);
  const two = decodeFrame(new Uint8ClampedArray([0xfe, 0xfd, 0x19, 255, 0xfe, 0xfd, 0x19, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 2);
  assert.deepEqual([...two], [13, 0, 0, 0]);
});

test("וקטור תנועה: גשם שזז 7 פיקסלים מזרחה ו-2 צפונה בכל 5 דקות", () => {
  const frames = [0, 1, 2, 3].map((i) => frame(7 * i, -2 * i));
  const m = motionVector(frames)!;
  assert.ok(m, "התקבל וקטור");
  assert.ok(Math.abs(m.eastPx - 7) < 0.6, `eastPx ${m.eastPx}`);
  assert.ok(Math.abs(m.northPx - 2) < 0.6, `northPx ${m.northPx}`);
  assert.equal(m.pairs, 3);
  assert.equal(m.direction, "מזרחה");
  assert.ok(Math.abs(m.speedKmh - Math.hypot(7, 2) * KM_PER_PX * 12) < 8);
});

test("וקטור תנועה: תנועה דרום-מערבה", () => {
  const m = motionVector([0, 1, 2].map((i) => frame(-3 * i, 3 * i)))!;
  assert.ok(Math.abs(m.eastPx + 3) < 0.6 && Math.abs(m.northPx + 3) < 0.6, JSON.stringify(m));
  assert.equal(m.direction, "דרום־מערבה");
});

test("כמעט בלי גשם — אין וקטור", () => {
  const empty = new Float32Array(N * N);
  assert.equal(motionVector([empty, empty, empty]), null);
});

test("מיקום → פיקסל: פינות, מרכז ומחוץ לתמונה", () => {
  const [[s, w], [n, e]] = RADAR_BOUNDS;
  assert.deepEqual(toPixel(n, w), { x: 0, y: 0 });
  const mid = toPixel((s + n) / 2, (w + e) / 2)!;
  assert.ok(Math.abs(mid.x - N / 2) < 1e-9 && Math.abs(mid.y - N / 2) < 1e-9);
  assert.equal(toPixel(40, 34), null);
});

test("דגימת נקודה, ובתחזית — הגשם שמגיע מאחור", () => {
  const f = new Float32Array(N * N);
  const tlv = toPixel(32.0853, 34.7818)!;
  const x = Math.round(tlv.x) - 20, y = Math.round(tlv.y);
  f[y * N + x] = 9; // תא גשם 20 פיקסלים מערבית לתל אביב
  assert.equal(sampleAt(f, 32.0853, 34.7818), 0);
  assert.equal(sampleAt(f, 32.0853, 34.7818, { eastPx: 20, northPx: 0 }), 9); // אחרי הזזה של 20 פיקסלים מזרחה — מגיע
});

test("הזזת גבולות התמונה: 10 פיקסלים מזרחה ≈ 6 ק״מ", () => {
  const [[s0, w0]] = RADAR_BOUNDS;
  const [[s1, w1], [n1, e1]] = shiftedBounds(10, 0);
  assert.equal(s1, s0);
  const km = (w1 - w0) * 111.32 * Math.cos((32.02 * Math.PI) / 180);
  assert.ok(Math.abs(km - 10 * KM_PER_PX) < 0.05, `${km}`);
  assert.ok(n1 > s1 && e1 > w1);
});

test("חלון גשם: יגיע בעוד 15 דק׳ ויחלוף בעוד 35", async () => {
  const { rainWindow } = await import("../lib/rain-motion.ts");
  // +5 +10 +15 +20 +25 +30 +35 ...
  assert.deepEqual(rainWindow(0, [0, 0, 2, 4, 1.2, 0.2, 0, 0, 0, 0, 0, 0]), { state: "coming", startsIn: 15, endsIn: 35, peak: 4 });
});

test("חלון גשם: יורד עכשיו ויחלוף בעוד 10 דק׳ / לא יחלוף בשעה הקרובה", async () => {
  const { rainWindow } = await import("../lib/rain-motion.ts");
  assert.deepEqual(rainWindow(6, [2, 0, 0, 0]), { state: "raining", endsIn: 10, peak: 6 });
  assert.deepEqual(rainWindow(1.2, [2, 4, 9, 4]), { state: "raining", endsIn: null, peak: 9 });
});

test("חלון גשם: יגיע ולא יחלוף בשעה הקרובה / יבש", async () => {
  const { rainWindow } = await import("../lib/rain-motion.ts");
  assert.deepEqual(rainWindow(0, [0, 0, 0, 0.7, 2, 6]), { state: "coming", startsIn: 20, endsIn: null, peak: 6 });
  assert.deepEqual(rainWindow(0, [0, 0, 0]), { state: "dry" });
  assert.deepEqual(rainWindow(0.05, [0.05, 0]), { state: "dry" }); // מתחת לסף — לא גשם
});
