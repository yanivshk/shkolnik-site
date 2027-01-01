"use client";

import { RaceFrame, type RaceAdapter } from "@/components/race-frame";
import {
  H, HALF, LAPS, TRACKS, W, curveAhead, deserialize, dirAt, newGame, nextCorner, player, serialize, step, trackOf, type Car, type Game, type Track,
} from "@/lib/circuit-game";

/**
 * "אליפות המסלול" — מסך המשחק: מצלמה שעוקבת ומסתובבת עם המסלול (תמיד נוסעים "למעלה"),
 * מסלול ריאליסטי: קווי שוליים לבנים, אבני שפה אדום-לבן רק בסיבובים, מלכודות חצץ בצד החיצוני, שלטי בלימה 100/200/300,
 * בניין פיטים ויציע על הישורה הראשית, ערימות צמיגים, עצים עם צללים, סימני צמיגים ואבק; חיווי "בלמו!" לפני סיבוב.
 * 4 נופים: עמק ירוק, חוף זהב, פסגות, אורות העיר (לילה).
 */

type Theme = { grass: [string, string]; sand: string; asphalt: string; curb: [string, string]; tree: string[]; night?: boolean; ground2?: string };
const THEMES: Theme[] = [
  { grass: ["#88cd74", "#7bbf66"], sand: "#ead9a8", asphalt: "#4a5363", curb: ["#ef4444", "#f8fafc"], tree: ["#2f8f46", "#3a9d52", "#5e9e1d"] },
  { grass: ["#9fd58a", "#93cc7d"], sand: "#f2dfae", asphalt: "#545a64", curb: ["#0ea5e9", "#f8fafc"], tree: ["#2e9a6b", "#3fae7c", "#6cbf4a"] },
  { grass: ["#8fb98a", "#84ad7f"], sand: "#d9d2c3", asphalt: "#4b5260", curb: ["#f97316", "#f8fafc"], tree: ["#1f6f4a", "#257a52", "#2f8a5f"] },
  { grass: ["#29503f", "#25493a"], sand: "#46536a", asphalt: "#434a5b", curb: ["#f59e0b", "#e2e8f0"], tree: ["#1f4d3a", "#22573f", "#2a6247"], night: true },
];

type Deco = { trees: { x: number; y: number; r: number; k: number }[]; tires: { x: number; y: number }[]; lights: { x: number; y: number }[]; bushes: { x: number; y: number; k: number }[]; boards: { x: number; y: number; a: number; c: number }[]; bounds: { minX: number; minY: number; maxX: number; maxY: number } };
const decoCache = new Map<number, Deco>();
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function decoOf(race: number, tr: Track): Deco {
  const k = race % TRACKS.length, hit = decoCache.get(k); if (hit) return hit;
  const trees: Deco["trees"] = [], tires: Deco["tires"] = [], lights: Deco["lights"] = [];
  const far = (x: number, y: number, min: number) => { for (let i = 0; i < tr.n; i += 2) { const p = tr.path[i]; if ((p.x - x) ** 2 + (p.y - y) ** 2 < min * min) return false; } return true; };
  for (let i = 0; i < 260; i++) {
    const j = Math.floor(hash(i + k * 17) * tr.n), p = tr.path[j], a = dirAt(tr, j), side = hash(i * 3 + k) < 0.5 ? -1 : 1;
    const off = HALF + 70 + hash(i * 7 + k) * 260, x = p.x - Math.sin(a) * off * side, y = p.y + Math.cos(a) * off * side;
    const r = 18 + hash(i * 11) * 20;
    if (far(x, y, HALF + 60) && !trees.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < (t.r + r) ** 2 * 0.8)) trees.push({ x, y, r, k: Math.floor(hash(i * 13) * 3) });
  }
  // ערימות צמיגים בצד החיצוני של סיבובים חדים
  for (let j = 0; j < tr.n; j += 14) {
    const c = curveAhead(tr, j, 10); if (Math.abs(c) < 0.5) continue;
    const p = tr.path[j], a = dirAt(tr, j), side = c > 0 ? -1 : 1, off = HALF + 52;
    tires.push({ x: p.x - Math.sin(a) * off * side, y: p.y + Math.cos(a) * off * side });
  }
  // שיחים פורחים ושלטי פרסום לאורך הישורות
  const bushes: Deco["bushes"] = [], boards: Deco["boards"] = [];
  for (let i = 0; i < 140; i++) {
    const j = Math.floor(hash(i * 5.3 + k * 3) * tr.n), p = tr.path[j], a = dirAt(tr, j), side = hash(i * 2.1 + k) < 0.5 ? -1 : 1, off = HALF + 44 + hash(i * 9.7) * 50;
    const x = p.x - Math.sin(a) * off * side, y = p.y + Math.cos(a) * off * side;
    if (far(x, y, HALF + 38)) bushes.push({ x, y, k: Math.floor(hash(i * 4.4) * 4) });
  }
  for (let j = 30; j < tr.n; j += 55) {
    if (Math.abs(curveAhead(tr, j, 12)) > 0.25) continue;
    const p = tr.path[j], a = dirAt(tr, j), side = j % 2 ? 1 : -1, off = HALF + 40;
    boards.push({ x: p.x - Math.sin(a) * off * side, y: p.y + Math.cos(a) * off * side, a, c: j % 4 });
  }
  for (let j = 0; j < tr.n; j += 22) { const p = tr.path[j], a = dirAt(tr, j), off = HALF + 26; lights.push({ x: p.x - Math.sin(a) * off, y: p.y + Math.cos(a) * off }, { x: p.x + Math.sin(a) * off, y: p.y - Math.cos(a) * off }); }
  // לא שותלים עצים ושיחים על היציע
  const s0 = tr.path[0], a0 = dirAt(tr, 0), gx = s0.x - Math.sin(a0) * (HALF + 120), gy = s0.y + Math.cos(a0) * (HALF + 120);
  const clear = <T extends { x: number; y: number }>(arr: T[]) => arr.filter((t) => (t.x - gx) ** 2 + (t.y - gy) ** 2 > 120 ** 2);
  trees.splice(0, trees.length, ...clear(trees)); bushes.splice(0, bushes.length, ...clear(bushes));
  const xs = tr.path.map((p) => p.x), ys = tr.path.map((p) => p.y);
  const d = { trees, tires, lights, bushes, boards, bounds: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) } };
  decoCache.set(k, d);
  return d;
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

const gravelCache = new Map<string, CanvasPattern | null>();
function gravel(x: CanvasRenderingContext2D, base: string): CanvasPattern | null {
  if (gravelCache.has(base)) return gravelCache.get(base)!;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d")!;
  for (let i = 0; i < 26; i++) { g.fillStyle = i % 3 ? "rgba(120,100,60,.18)" : "rgba(255,255,255,.35)"; g.beginPath(); g.arc(hash(i) * 32, hash(i + 40) * 32, 0.8 + hash(i + 80) * 1.1, 0, Math.PI * 2); g.fill(); }
  const p = x.createPattern(c, "repeat"); gravelCache.set(base, p); return p;
}

let grainPat: CanvasPattern | null | undefined;
function asphaltGrain(x: CanvasRenderingContext2D) {
  if (grainPat !== undefined) return grainPat;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas"); c.width = c.height = 48; const g = c.getContext("2d")!;
  for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)"; g.fillRect(hash(i + 7) * 48, hash(i + 99) * 48, 1.5, 1.5); }
  grainPat = x.createPattern(c, "repeat"); return grainPat;
}

function strokePath(x: CanvasRenderingContext2D, tr: Track, width: number, color: string, dash?: number[]) {
  x.lineWidth = width; x.strokeStyle = color; x.setLineDash(dash ?? []); x.lineJoin = "round"; x.lineCap = dash ? "butt" : "round";
  x.beginPath(); tr.path.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.closePath(); x.stroke(); x.setLineDash([]);
}

/** קו לאורך טווח נקודות במסלול, בהיסט צידי lat */
function strokeRange(x: CanvasRenderingContext2D, tr: Track, i0: number, i1: number, lat: number, width: number, color: string | CanvasPattern, dash?: number[]) {
  const n = tr.n, len = ((i1 - i0) % n + n) % n;
  x.lineWidth = width; x.strokeStyle = color; x.setLineDash(dash ?? []); x.lineJoin = "round"; x.lineCap = "butt";
  x.beginPath();
  for (let k = 0; k <= len; k++) { const i = (i0 + k) % n, p = tr.path[i], a = tr.dir[i], px = p.x - Math.sin(a) * lat, py = p.y + Math.cos(a) * lat; if (k) x.lineTo(px, py); else x.moveTo(px, py); }
  x.stroke(); x.setLineDash([]);
}

function drawCar(x: CanvasRenderingContext2D, c: Car, night: boolean) {
  x.save(); x.translate(c.x, c.y); x.rotate(c.ang + Math.PI / 2 + c.slip);
  const w = 24, h = 44;
  if (night) { const g = x.createLinearGradient(0, -h / 2, 0, -h / 2 - 120); g.addColorStop(0, "rgba(254,243,199,.5)"); g.addColorStop(1, "rgba(254,243,199,0)"); x.fillStyle = g; x.beginPath(); x.moveTo(-7, -h / 2); x.lineTo(7, -h / 2); x.lineTo(30, -h / 2 - 120); x.lineTo(-30, -h / 2 - 120); x.fill(); }
  x.fillStyle = "rgba(15,23,42,.12)"; x.beginPath(); x.roundRect(-w / 2 + 1, -h / 2 + 2, w + 6, h + 6, 10); x.fill();
  x.fillStyle = "rgba(15,23,42,.25)"; x.beginPath(); x.roundRect(-w / 2 + 3, -h / 2 + 4, w, h, 7); x.fill();
  if (!c.ai) { const gl = x.createRadialGradient(0, 0, 4, 0, 0, h * 0.85); gl.addColorStop(0, "rgba(165,243,252,.35)"); gl.addColorStop(1, "rgba(165,243,252,0)"); x.fillStyle = gl; x.beginPath(); x.ellipse(0, 0, w * 1.2, h * 0.85, 0, 0, Math.PI * 2); x.fill(); }
  x.fillStyle = "#111827"; for (const [a, b] of [[-w / 2 - 2, -h / 2 + 4], [w / 2 - 2, -h / 2 + 4], [-w / 2 - 2, h / 2 - 11], [w / 2 - 2, h / 2 - 11]]) { x.beginPath(); x.roundRect(a, b, 4, 8, 1.5); x.fill(); }
  const body = x.createLinearGradient(-w / 2, 0, w / 2, 0); body.addColorStop(0, shade(c.color, -0.2)); body.addColorStop(0.45, shade(c.color, 0.15)); body.addColorStop(1, shade(c.color, -0.25));
  x.fillStyle = body; x.beginPath(); x.moveTo(-w / 2 + 3, -h / 2); x.lineTo(w / 2 - 3, -h / 2); x.quadraticCurveTo(w / 2, -h / 2 + 2, w / 2, -h / 2 + 8); x.lineTo(w / 2, h / 2 - 3); x.quadraticCurveTo(w / 2, h / 2, w / 2 - 3, h / 2); x.lineTo(-w / 2 + 3, h / 2); x.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - 3); x.lineTo(-w / 2, -h / 2 + 8); x.quadraticCurveTo(-w / 2, -h / 2 + 2, -w / 2 + 3, -h / 2); x.fill();
  x.fillStyle = "rgba(255,255,255,.75)"; x.fillRect(-1.2, -h / 2 + 1, 2.4, h - 2);
  const gl = x.createLinearGradient(0, -h / 2 + 8, 0, -h / 2 + 16); gl.addColorStop(0, "#a7c8ec"); gl.addColorStop(1, "#1e3a5f");
  x.fillStyle = gl; x.beginPath(); x.roundRect(-w / 2 + 2.5, -h / 2 + 8, w - 5, 7, 3); x.fill();
  x.fillStyle = shade(c.color, -0.35); x.fillRect(-w / 2 - 1, h / 2 - 3, w + 2, 3); // כנף אחורית
  x.fillStyle = night ? "#ff4d4d" : "#b91c1c"; x.fillRect(-w / 2 + 1, h / 2 - 1.5, 4, 1.5); x.fillRect(w / 2 - 5, h / 2 - 1.5, 4, 1.5);
  if (!c.ai) { x.strokeStyle = "rgba(255,210,63,.9)"; x.lineWidth = 1.4; x.beginPath(); x.moveTo(-4, -h / 2 - 6); x.lineTo(0, -h / 2 - 10); x.lineTo(4, -h / 2 - 6); x.stroke(); }
  x.restore();
}

let camA: number | null = null, camRace = -1;
function render(x: CanvasRenderingContext2D, g: Game, now: number) {
  const tr = trackOf(g.race), th = THEMES[TRACKS[g.race % TRACKS.length].theme], deco = decoOf(g.race, tr), me = player(g);
  // רקע: דשא עם פסי כיסוח (בעולם — מסתובבים עם המצלמה)
  x.fillStyle = th.grass[0]; x.fillRect(0, 0, W, H);
  x.save();
  // המצלמה מסתובבת עם כיוון המסלול (מוחלק) — לא עם כל תנודה של המכונית
  const target = dirAt(tr, me.idx + 4);
  if (camA === null || camRace !== g.race || Math.abs(target - camA) > 2.5 && Math.abs(Math.abs(target - camA) - Math.PI * 2) > 2.5) { camA = target; camRace = g.race; }
  let dA = target - camA; while (dA > Math.PI) dA -= 2 * Math.PI; while (dA < -Math.PI) dA += 2 * Math.PI;
  camA += dA * 0.12;
  x.translate(W / 2, H * 0.66); x.scale(1.12, 1.12); x.rotate(-camA - Math.PI / 2); x.translate(-me.x, -me.y);
  const R = 620;
  x.fillStyle = th.grass[1];
  for (let gx = Math.floor((me.x - R) / 100) * 100; gx < me.x + R; gx += 100) x.fillRect(gx, me.y - R, 50, R * 2);
  // שולי דשא כהים, מלכודות חצץ בצד החיצוני של כל סיבוב, אבני שפה רק בסיבובים, קו שוליים לבן, אספלט
  strokePath(x, tr, HALF * 2 + 30, shade(th.grass[0], -0.06));
  const pat = th.night ? null : gravel(x, th.sand);
  for (const c of tr.corners) {
    const a0 = (c.i0 - 14 + tr.n) % tr.n, a1 = (c.i1 + 22) % tr.n, out = -c.dir * (HALF + 44);
    strokeRange(x, tr, a0, a1, out, 76, th.sand);
    if (pat) strokeRange(x, tr, a0, a1, out, 76, pat);
  }
  x.lineCap = "butt";
  for (const c of tr.corners) {
    const a0 = (c.i0 - 4 + tr.n) % tr.n, a1 = (c.i1 + 6) % tr.n;
    for (const side of [-1, 1]) { strokeRange(x, tr, a0, a1, side * (HALF + 6), 12, th.curb[0]); strokeRange(x, tr, a0, a1, side * (HALF + 6), 12, th.curb[1], [12, 12]); }
  }
  strokePath(x, tr, HALF * 2 + 2, "#f1f5f9");
  strokePath(x, tr, HALF * 2 - 6, th.asphalt);
  strokePath(x, tr, HALF * 2 - 20, shade(th.asphalt, 0.05)); // קצוות כהים יותר (צל עדין ליד השוליים)
  strokePath(x, tr, HALF * 0.9, shade(th.asphalt, -0.08)); // קו מירוץ כהה ושחוק
  const grain = asphaltGrain(x); if (grain) { x.lineWidth = HALF * 2; x.strokeStyle = grain; x.lineJoin = "round"; x.beginPath(); tr.path.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.closePath(); x.stroke(); }
  // שלטי בלימה 300/200/100 לפני סיבובים חדים, בצד החיצוני
  for (const c of tr.corners) {
    if (!c.sharp) continue;
    for (const [d, label] of [[37, "300"], [25, "200"], [12, "100"]] as const) {
      const i = (c.i0 - d + tr.n) % tr.n, p = tr.path[i], a = tr.dir[i], off = -c.dir * (HALF + 30);
      x.save(); x.translate(p.x - Math.sin(a) * off, p.y + Math.cos(a) * off); x.rotate(a + Math.PI / 2);
      x.fillStyle = "rgba(15,23,42,.25)"; x.fillRect(-11, -6, 24, 14);
      x.fillStyle = "#f8fafc"; x.fillRect(-12, -8, 24, 14); x.strokeStyle = "#1e293b"; x.lineWidth = 1; x.strokeRect(-12, -8, 24, 14);
      x.fillStyle = "#0f172a"; x.font = "900 9px Heebo, system-ui, sans-serif"; x.textAlign = "center"; x.fillText(label, 0, 2.5);
      x.restore();
    }
  }
  // קו זינוק משובץ
  const s0 = tr.path[0], a0 = dirAt(tr, 0);
  x.save(); x.translate(s0.x, s0.y); x.rotate(a0);
  for (let i = -7; i < 7; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? "#fff" : "#111"; x.fillRect(j * 6 - 6, i * 10, 6, 10); }
  x.restore();
  // יציע ליד קו הזינוק
  x.save(); x.translate(s0.x - Math.sin(a0) * (HALF + 120), s0.y + Math.cos(a0) * (HALF + 120)); x.rotate(a0);
  x.fillStyle = "rgba(15,23,42,.25)"; x.fillRect(-90 + 6, -24 + 8, 180, 48);
  x.fillStyle = "#cbd5e1"; x.fillRect(-90, -24, 180, 48); x.fillStyle = "#1d4aa8"; x.fillRect(-90, -24, 180, 10);
  for (let i = 0; i < 60; i++) { x.fillStyle = ["#ef4444", "#f59e0b", "#10b981", "#0ea5e9", "#f8fafc", "#ffd23f"][i % 6]; x.beginPath(); x.arc(-84 + (i % 20) * 8.6, -6 + Math.floor(i / 20) * 9 + Math.sin(now * 6 + i) * 0.8, 2.4, 0, Math.PI * 2); x.fill(); }
  x.restore();
  // בניין פיטים וקיר הפיטים (בצד השני של הישורה הראשית)
  x.save(); x.translate(s0.x + Math.sin(a0) * (HALF + 78), s0.y - Math.cos(a0) * (HALF + 78)); x.rotate(a0);
  x.fillStyle = "#94a3b8"; x.fillRect(-170, 30, 340, 6); // קיר הפיטים
  x.fillStyle = shade(th.asphalt, 0.1); x.fillRect(-170, -4, 340, 34); // נתיב הפיטים
  x.fillStyle = "rgba(15,23,42,.25)"; x.fillRect(-164, -42, 340, 40);
  x.fillStyle = "#e2e8f0"; x.fillRect(-170, -48, 340, 42); x.fillStyle = "#334155"; x.fillRect(-170, -48, 340, 6);
  for (let i = 0; i < 10; i++) { x.fillStyle = ["#ef4444", "#1d4aa8", "#f59e0b", "#10b981", "#64748b"][i % 5]; x.fillRect(-164 + i * 33.6, -16, 26, 10); }
  x.restore();
  // סימני צמיגים
  x.fillStyle = th.night ? "rgba(0,0,0,.35)" : "rgba(30,30,30,.2)";
  for (const s of g.skids) { x.save(); x.translate(s.x, s.y); x.rotate(s.a); x.fillRect(-7, -1, 4, 2); x.fillRect(3, -1, 4, 2); x.restore(); }
  // ערימות צמיגים
  for (const t of deco.tires) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const tx = t.x + (i - 1.5) * 12, ty = t.y + (j - 0.5) * 12; x.fillStyle = "rgba(15,23,42,.2)"; x.beginPath(); x.arc(tx + 2, ty + 3, 6.5, 0, Math.PI * 2); x.fill(); const tg = x.createRadialGradient(tx - 2, ty - 2, 1, tx, ty, 7); tg.addColorStop(0, "#4b5563"); tg.addColorStop(1, "#111827"); x.fillStyle = tg; x.beginPath(); x.arc(tx, ty, 6.5, 0, Math.PI * 2); x.fill(); x.fillStyle = (i + j) % 2 ? th.curb[0] : "#f8fafc"; x.beginPath(); x.arc(tx, ty, 3.2, 0, Math.PI * 2); x.fill(); x.fillStyle = "#111827"; x.beginPath(); x.arc(tx, ty, 1.5, 0, Math.PI * 2); x.fill(); }
  // שיחים פורחים
  for (const b of deco.bushes) {
    if (Math.abs(b.x - me.x) > R || Math.abs(b.y - me.y) > R) continue;
    x.fillStyle = "rgba(15,23,42,.15)"; x.beginPath(); x.arc(b.x + 3, b.y + 4, 7, 0, Math.PI * 2); x.fill();
    x.fillStyle = th.tree[2]; x.beginPath(); x.arc(b.x, b.y, 7, 0, Math.PI * 2); x.arc(b.x + 6, b.y + 2, 5, 0, Math.PI * 2); x.fill();
    x.fillStyle = "rgba(255,255,255,.14)"; x.beginPath(); x.arc(b.x - 2, b.y - 2, 3.5, 0, Math.PI * 2); x.fill();
    if (!th.night && b.k < 2) { x.fillStyle = ["#f9a8d4", "#fde68a"][b.k]; x.beginPath(); x.arc(b.x + 5, b.y - 1, 1.8, 0, Math.PI * 2); x.fill(); }
  }
  // שלטי פרסום
  for (const bd of deco.boards) {
    x.save(); x.translate(bd.x, bd.y); x.rotate(bd.a);
    x.fillStyle = "rgba(15,23,42,.2)"; x.fillRect(-34 + 3, -5 + 4, 68, 10);
    x.fillStyle = "#f8fafc"; x.fillRect(-36, -7, 72, 14);
    x.fillStyle = ["#1d4aa8", "#ffd23f", "#ef4444", "#10b981"][bd.c]; x.fillRect(-34, -5, 68, 10);
    x.fillStyle = bd.c === 1 ? "#0b1a3f" : "#ffffff"; for (let i = 0; i < 5; i++) x.fillRect(-26 + i * 11, -1.5, 7, 3);
    x.restore();
  }
  // עצים (צל לכיוון קבוע בעולם)
  for (const t of deco.trees) {
    if (Math.abs(t.x - me.x) > R || Math.abs(t.y - me.y) > R) continue;
    x.fillStyle = "rgba(15,23,42,.2)"; x.beginPath(); x.arc(t.x + 7, t.y + 8, t.r, 0, Math.PI * 2); x.fill();
    x.fillStyle = th.tree[t.k]; x.beginPath(); x.arc(t.x, t.y, t.r, 0, Math.PI * 2); x.fill();
    x.fillStyle = shade(th.tree[t.k], 0.12); x.beginPath(); x.arc(t.x - t.r * 0.18, t.y - t.r * 0.18, t.r * 0.72, 0, Math.PI * 2); x.fill();
    x.fillStyle = "rgba(255,255,255,.16)"; x.beginPath(); x.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2); x.fill();
    if (th.night) { x.strokeStyle = "rgba(186,230,253,.28)"; x.lineWidth = 1.5; x.beginPath(); x.arc(t.x, t.y, t.r - 1, Math.PI * 0.9, Math.PI * 1.6); x.stroke(); }
  }
  // אבק מאחורי מכוניות שמחליקות או בדשא
  for (const c of g.cars) {
    if ((Math.abs(c.slip) > 0.12 && c.speed > 110) || (c.off > HALF + 4 && c.speed > 60)) {
      x.fillStyle = c.off > HALF + 4 ? "rgba(214,196,150,.45)" : "rgba(255,255,255,.35)";
      for (let i = 0; i < 3; i++) { const k = hash(now * 60 + i + c.id * 7); x.beginPath(); x.arc(c.x - Math.cos(c.ang) * 18 + (k - 0.5) * 12, c.y - Math.sin(c.ang) * 18 + (hash(k) - 0.5) * 12, 3 + k * 4, 0, Math.PI * 2); x.fill(); }
    }
  }
  for (const c of [...g.cars].sort((a, b) => (a === me ? 1 : 0) - (b === me ? 1 : 0))) drawCar(x, c, !!th.night);
  // לילה: פנסי מסלול
  if (th.night) {
    x.globalCompositeOperation = "lighter";
    for (const l of deco.lights) { const gl = x.createRadialGradient(l.x, l.y, 0, l.x, l.y, 80); gl.addColorStop(0, "rgba(255,197,107,.42)"); gl.addColorStop(0.6, "rgba(255,197,107,.14)"); gl.addColorStop(1, "rgba(255,197,107,0)"); x.fillStyle = gl; x.beginPath(); x.arc(l.x, l.y, 80, 0, Math.PI * 2); x.fill(); }
    x.globalCompositeOperation = "source-over";
    for (const l of deco.lights) { x.fillStyle = "#334155"; x.beginPath(); x.arc(l.x, l.y, 4.5, 0, Math.PI * 2); x.fill(); x.fillStyle = "#fff1c2"; x.beginPath(); x.arc(l.x, l.y, 2.6, 0, Math.PI * 2); x.fill(); }
  }
  x.restore();
  if (th.night) { const v = x.createRadialGradient(W / 2, H * 0.62, 90, W / 2, H * 0.62, 420); v.addColorStop(0, "rgba(6,10,24,0)"); v.addColorStop(1, "rgba(6,10,24,.34)"); x.fillStyle = v; x.fillRect(0, 0, W, H); }

  // לוח מחוונים (עם הצללה עדינה מאחור)
  const scrim = x.createLinearGradient(0, 0, 0, 60); scrim.addColorStop(0, "rgba(11,26,63,.42)"); scrim.addColorStop(1, "rgba(11,26,63,0)"); x.fillStyle = scrim; x.fillRect(0, 0, W, 60);
  pill(x, 10, 10, 92, 32); txt(x, `הקפה ${Math.max(1, Math.min(LAPS, me.lap + 1))}/${LAPS}`, 56, 31, 14);
  pill(x, W / 2 - 44, 10, 88, 32); txt(x, `מקום ${g.pos}/4`, W / 2, 31, 15, g.pos === 1 ? "#ffd23f" : "#fff");
  pill(x, W - 102, 10, 92, 32); txt(x, fmt(g.raceT), W - 56, 31, 15);
  // מהירות
  pill(x, W - 98, H - 44, 88, 34); txt(x, String(Math.round(me.speed * 1.15)), W - 72, H - 21, 18); txt(x, 'קמ"ש', W - 32, H - 22, 12, "rgba(255,255,255,.85)");
  // מפה קטנה
  const b = deco.bounds, mw = 96, mh = 80, sc = Math.min((mw - 14) / (b.maxX - b.minX), (mh - 14) / (b.maxY - b.minY));
  x.globalAlpha = 0.85; pill(x, 10, H - 10 - mh, mw, mh); x.globalAlpha = 1;
  x.save(); x.translate(10 + mw / 2 - ((b.minX + b.maxX) / 2) * sc, H - 10 - mh / 2 - ((b.minY + b.maxY) / 2) * sc); x.scale(sc, sc);
  strokePath(x, tr, 9 / sc, "rgba(11,26,63,.6)");
  strokePath(x, tr, 6 / sc, "rgba(255,255,255,.85)");
  for (const c of [...g.cars].reverse()) { x.fillStyle = c.color; x.beginPath(); x.arc(c.x, c.y, (c.ai ? 3.6 : 5.6) / sc, 0, Math.PI * 2); x.fill(); x.strokeStyle = "#fff"; x.lineWidth = (c.ai ? 1 : 1.8) / sc; x.stroke(); }
  x.restore();
  // הסיבוב הבא: כיוון, מהירות מומלצת, ו"בלמו!" כשצריך להרים את האצבע
  const nc = g.state === "race" ? nextCorner(g) : null;
  if (nc && nc.dist < 520 && (nc.sharp || nc.brake)) {
    const cx = W / 2, cy = 66, col = nc.brake ? "#ef4444" : "#f59e0b";
    x.fillStyle = nc.brake ? "rgba(127,29,29,.82)" : "rgba(11,26,63,.72)"; x.beginPath(); x.roundRect(cx - 74, cy - 14, 148, 30, 12); x.fill();
    x.strokeStyle = col; x.lineWidth = 2; x.stroke();
    // חץ הסיבוב
    x.save(); x.translate(cx - 54, cy + 1); x.scale(nc.dir, 1); x.strokeStyle = "#fff"; x.lineWidth = 2.6; x.lineCap = "round"; x.lineJoin = "round";
    x.beginPath(); x.moveTo(-5, 8); x.lineTo(-5, -1); x.quadraticCurveTo(-5, -6, 1, -6); x.lineTo(7, -6); x.moveTo(3, -10); x.lineTo(7, -6); x.lineTo(3, -2); x.stroke(); x.restore();
    txt(x, nc.brake ? "בלמו!" : `סיבוב ${Math.round(nc.vc * 1.15)}`, cx + 12, cy + 7, 15, nc.brake ? "#fff" : "#fde68a");
  }
  // ספירה לאחור — רמזור
  if (g.state === "count") {
    const n = Math.ceil(3 - g.stateT);
    pill(x, W / 2 - 66, H * 0.3 - 26, 132, 52);
    for (let i = 0; i < 3; i++) { x.fillStyle = i < 3 - n ? "#ef4444" : "rgba(255,255,255,.18)"; x.beginPath(); x.arc(W / 2 - 38 + i * 38, H * 0.3, 15, 0, Math.PI * 2); x.fill(); }
    big(x, TRACKS[g.race % TRACKS.length].name, H * 0.3 + 62, 24);
    if (g.race > 0) txt(x, `מירוץ ${g.race + 1} באליפות`, W / 2, H * 0.3 + 88, 13, "rgba(255,255,255,.9)");
  }
  if (g.state === "race" && g.stateT < 0.8) big(x, "צאו!", H * 0.32, 44, "#4ade80");
  if (g.state === "race" && me.lap === LAPS - 1 && me.idx < tr.n * 0.08 && g.raceT > 5) big(x, "הקפה אחרונה!", H * 0.32, 28);
  if (g.state === "finished" && g.result) {
    pill(x, 40, H * 0.26, W - 80, 128);
    big(x, ["מקום ראשון! 🏆", "מקום שני!", "מקום שלישי!", "מקום רביעי"][g.result.pos - 1], H * 0.26 + 44, 28, g.result.pos === 1 ? "#ffd23f" : "#fff");
    txt(x, `+${g.result.pts.toLocaleString("he-IL")} נקודות`, W / 2, H * 0.26 + 76, 17, "#ffd23f");
    txt(x, g.result.pos <= 3 ? "ממשיכים למסלול הבא" : "רק שלושת הראשונים ממשיכים", W / 2, H * 0.26 + 104, 13, "rgba(255,255,255,.9)");
  }
}

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}.${Math.floor((t * 10) % 10)}`;
function pill(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number) { x.fillStyle = "rgba(11,26,63,.72)"; x.beginPath(); x.roundRect(px, py, w, h, 13); x.fill(); x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 1; x.stroke(); }
function txt(x: CanvasRenderingContext2D, s: string, cx: number, cy: number, size: number, color = "#fff") { x.textAlign = "center"; x.font = `900 ${size}px Heebo, system-ui, sans-serif`; x.fillStyle = color; x.fillText(s, cx, cy); }
function big(x: CanvasRenderingContext2D, s: string, cy: number, size: number, color = "#ffd23f") { x.textAlign = "center"; x.font = `900 ${size}px Heebo, system-ui, sans-serif`; x.lineWidth = 5; x.strokeStyle = "rgba(11,26,63,.55)"; x.strokeText(s, W / 2, cy); x.fillStyle = color; x.fillText(s, W / 2, cy); }

// היגוי: המכונית עוקבת אחרי המסלול בעצמה; גרירה ימינה/שמאלה מזיזה אותה על רוחב המסלול (1:1 עם האצבע)
const keys = { l: false, r: false, up: false };
const applyKeys = (g: Game) => { g.input.steer = (keys.r ? 1 : 0) - (keys.l ? 1 : 0); g.input.throttle = keys.up || keys.l || keys.r; };

const adapter: RaceAdapter<Game> = {
  id: "circuit", title: "אליפות המסלול", W, H, padLabel: "משטח נהיגה — אצבע על המסך = גז, גרירה = מיקום על המסלול, הרמת האצבע = בלימה",
  intro: "3 הקפות מול 3 מתחרים. המכונית עוקבת אחרי המסלול בעצמה: אצבע על המסך = גז, גרירה ימינה ושמאלה = מיקום על המסלול, והרמת האצבע = בלימה. כשמופיע \"בלמו!\" — הרימו את האצבע רגע, אחרת המכונית תחליק החוצה לחצץ. הקו הפנימי בסיבוב קצר יותר. סיימו בין שלושת הראשונים כדי לעבור למסלול הבא.",
  newGame, step: (g, dt) => step(g, dt), render, serialize, deserialize,
  isOver: (g) => g.state === "over",
  hud: (g) => ({ score: g.score, level: String(g.race + 1), levelLabel: "מירוץ" }),
  sound: (s, e, g) => {
    if (e === "count") s.count(); else if (e === "go") s.go(); else if (e === "lap") s.lap(); else if (e === "final-lap") s.finalLap();
    else if (e === "finish") s.finish(g.result?.pos ?? 4); else if (e === "bump") s.bump(); else if (e === "offroad") s.offroad();
    else if (e === "overtake") s.overtake(); else if (e === "best-lap") s.ready(); else if (e === "over") s.over(); else if (e === "slide") s.offroad();
  },
  engine: (g) => ({ k: Math.min(1, player(g).speed / 300), on: g.state !== "over" }),
  padDown: (g) => { g.input.throttle = true; },
  padMove: (g, dx) => { if (g.state !== "race") return; const me = player(g); me.target = Math.max(-(HALF + 40), Math.min(HALF + 40, me.target + dx * 0.95)); },
  padUp: (g) => { g.input.throttle = false; },
  keyDown: (g, k) => { if (k === "ArrowLeft") keys.l = true; else if (k === "ArrowRight") keys.r = true; else if (k === "ArrowUp" || k === " ") keys.up = true; applyKeys(g); return true; },
  keyUp: (g, k) => { if (k === "ArrowLeft") keys.l = false; else if (k === "ArrowRight") keys.r = false; else if (k === "ArrowUp" || k === " ") keys.up = false; applyKeys(g); },
};

export function Circuit() {
  return <RaceFrame a={adapter} />;
}
