"use client";

import { RaceFrame, type RaceAdapter } from "@/components/race-frame";
import {
  CAR_H, CAR_W, H, LW, PLAYER_Y, RL, RR, W, deserialize, movePlayerBy, newGame, serialize, step, fireNitro, zoneOf, type Game,
} from "@/lib/highway-game";

/**
 * "כביש מהיר" — מסך המשחק: ציור במבט מלמעלה עם צללים רכים, 4 אזורים מתחלפים (כפר, מדבר, עיר בלילה, שלג)
 * שנכנסים מלמעלה תוך כדי נסיעה, מכוניות מפורטות, להבות ניטרו וקווי מהירות.
 */

type Pal = { g1: string; g2: string; shoulder: string; road: string; road2: string; line: string; curb: [string, string] };
const PAL: Pal[] = [
  { g1: "#8fd07a", g2: "#84c76e", shoulder: "#eef2f7", road: "#4a5363", road2: "#525c6d", line: "#f8fafc", curb: ["#ef4444", "#f8fafc"] },
  { g1: "#f0d49e", g2: "#ebcc90", shoulder: "#f7e7c4", road: "#4f5560", road2: "#555b66", line: "#fff7e0", curb: ["#f97316", "#fff7ed"] },
  { g1: "#283549", g2: "#243044", shoulder: "#5a5f70", road: "#3a4258", road2: "#3e465c", line: "#fde68a", curb: ["#f59e0b", "#475569"] },
  { g1: "#f2f6fb", g2: "#eaf1f9", shoulder: "#ffffff", road: "#56606f", road2: "#5e6878", line: "#f8fafc", curb: ["#ef4444", "#f8fafc"] },
];
const CAR_COLORS = ["#ef4444", "#f59e0b", "#10b981", "#e2e8f0", "#0ea5e9", "#f472b6"];

/** פסאודו-אקראי יציב לפי מספר שורה — כדי שהנוף לא "ירצד" */
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const zoneAtWorld = (worldY: number) => zoneOf(Math.max(0, worldY / 10));

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

function drawCar(x: CanvasRenderingContext2D, cx: number, cy: number, color: string, kind: number, opts: { player?: boolean; tilt?: number; night?: boolean; blink?: number; boost?: boolean; now: number }) {
  const truck = kind === 2;
  const w = truck ? CAR_W + 4 : CAR_W, h = truck ? CAR_H * 2 : CAR_H;
  x.save(); x.translate(cx, cy); x.rotate(opts.tilt ?? 0);
  if (opts.night) { // פנסים קדמיים — אלומת אור רכה
    const g = x.createLinearGradient(0, -h / 2, 0, -h / 2 - 90);
    g.addColorStop(0, "rgba(254,243,199,.36)"); g.addColorStop(1, "rgba(254,243,199,0)");
    x.fillStyle = g; x.beginPath(); x.moveTo(-w / 2 + 3, -h / 2); x.lineTo(w / 2 - 3, -h / 2); x.lineTo(w / 2 + 18, -h / 2 - 90); x.lineTo(-w / 2 - 18, -h / 2 - 90); x.fill();
  }
  // צל רך בשתי שכבות
  x.fillStyle = "rgba(15,23,42,.12)"; x.beginPath(); x.roundRect(-w / 2 + 1, -h / 2 + 4, w + 6, h + 6, 12); x.fill();
  x.fillStyle = "rgba(15,23,42,.22)"; x.beginPath(); x.roundRect(-w / 2 + 3, -h / 2 + 6, w, h, 9); x.fill();
  if (truck) {
    // נגרר + תא נהג
    x.fillStyle = shade(color, -0.1); x.beginPath(); x.roundRect(-w / 2, -h / 2 + 22, w, h - 22, 4); x.fill();
    x.fillStyle = "rgba(255,255,255,.14)"; for (let i = 0; i < 6; i++) x.fillRect(-w / 2 + 3, -h / 2 + 28 + i * 13, w - 6, 2);
    x.fillStyle = color; x.beginPath(); x.roundRect(-w / 2 + 1, -h / 2, w - 2, 20, 6); x.fill();
    x.fillStyle = "#1e293b"; x.beginPath(); x.roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, 7, 3); x.fill();
  } else {
    const body = x.createLinearGradient(-w / 2, 0, w / 2, 0);
    body.addColorStop(0, shade(color, -0.18)); body.addColorStop(0.45, shade(color, 0.12)); body.addColorStop(1, shade(color, -0.22));
    x.fillStyle = body; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, 10); x.fill();
    // מראות
    x.fillStyle = shade(color, -0.25); x.fillRect(-w / 2 - 2.5, -h / 2 + 17, 3, 4); x.fillRect(w / 2 - 0.5, -h / 2 + 17, 3, 4);
    // שמשות וגג
    const glass = x.createLinearGradient(0, -h / 2 + 10, 0, -h / 2 + 22); glass.addColorStop(0, "#9ec5ee"); glass.addColorStop(1, "#1e3a5f");
    x.fillStyle = glass; x.beginPath(); x.roundRect(-w / 2 + 4, -h / 2 + 11, w - 8, 11, 4); x.fill();
    x.fillStyle = shade(color, 0.05); x.beginPath(); x.roundRect(-w / 2 + 4.5, -h / 2 + 22, w - 9, 16, 4); x.fill();
    x.fillStyle = "#1e3a5f"; x.beginPath(); x.roundRect(-w / 2 + 5, h / 2 - 15, w - 10, 7, 3); x.fill();
    if (opts.player) { x.fillStyle = "rgba(255,255,255,.9)"; x.fillRect(-4, -h / 2 + 1, 2.5, h - 2); x.fillRect(1.5, -h / 2 + 1, 2.5, h - 2); }
    if (kind === 3) { x.fillStyle = "#111827"; x.fillRect(-3, -h / 2 + 1, 6, h - 2); x.fillStyle = "#fde047"; x.fillRect(-1, -h / 2 + 1, 2, h - 2); x.fillStyle = "#111827"; x.fillRect(-w / 2 - 1, h / 2 - 4, w + 2, 3); } // רכב ספורט: פס מרוץ וכנף
    // ברק על המכסה והגג
    x.fillStyle = "rgba(255,255,255,.22)"; x.beginPath(); x.roundRect(-w / 2 + 3, -h / 2 + 2, 5, h - 4, 3); x.fill();
    x.fillStyle = "rgba(255,255,255,.35)"; x.beginPath(); x.roundRect(-w / 2 + 6, -h / 2 + 24, 3, 11, 2); x.fill();
  }
  // פנסים
  x.fillStyle = "#fef9c3"; x.fillRect(-w / 2 + 3, -h / 2, 6, 2.5); x.fillRect(w / 2 - 9, -h / 2, 6, 2.5);
  const tail = opts.night ? "#ff4d4d" : "#dc2626";
  x.fillStyle = tail; x.fillRect(-w / 2 + 3, h / 2 - 2.5, 6, 2.5); x.fillRect(w / 2 - 9, h / 2 - 2.5, 6, 2.5);
  if (opts.night) { x.fillStyle = "rgba(255,77,77,.25)"; x.beginPath(); x.ellipse(0, h / 2 + 3, w * 0.7, 6, 0, 0, Math.PI * 2); x.fill(); }
  // איתות לפני החלפת נתיב
  if (opts.blink && Math.floor(opts.now * 6) % 2) { x.fillStyle = "#fbbf24"; x.beginPath(); x.arc(-w / 2 + 2, h / 2 - 3, 3, 0, Math.PI * 2); x.arc(w / 2 - 2, h / 2 - 3, 3, 0, Math.PI * 2); x.fill(); }
  // להבות ניטרו
  if (opts.boost) for (const sx of [-7, 7]) {
    const len = 22 + Math.sin(opts.now * 40 + sx) * 6;
    const fl = x.createLinearGradient(0, h / 2, 0, h / 2 + len); fl.addColorStop(0, "#f0f9ff"); fl.addColorStop(0.35, "#38bdf8"); fl.addColorStop(1, "rgba(56,189,248,0)");
    x.fillStyle = fl; x.beginPath(); x.moveTo(sx - 4, h / 2); x.lineTo(sx + 4, h / 2); x.lineTo(sx, h / 2 + len); x.fill();
  }
  x.restore();
}

function drawScenery(x: CanvasRenderingContext2D, g: Game, now: number) {
  // שורות של 40px בעולם; לכל שורה צבע אזור משלה — כך אזור חדש "נכנס" מלמעלה
  const rowH = 40;
  const first = Math.floor((g.scroll - H) / rowH) - 1;
  for (let r = first; r < first + H / rowH + 3; r++) {
    const worldY = r * rowH;
    const y = H - (worldY - (g.scroll - H)) - rowH;
    const z = zoneAtWorld(worldY), p = PAL[z];
    x.fillStyle = r % 2 ? p.g1 : p.g2; x.fillRect(0, y, RL - 10, rowH + 1); x.fillRect(RR + 10, y, W - RR - 10, rowH + 1);
    x.fillStyle = p.shoulder; x.fillRect(RL - 10, y, 10, rowH + 1); x.fillRect(RR, y, 10, rowH + 1);
    x.fillStyle = (Math.floor(worldY / 20) % 2) ? p.curb[0] : p.curb[1]; x.fillRect(RL - 10, y, 4, rowH / 2 + 1); x.fillRect(RR + 6, y, 4, rowH / 2 + 1);
    x.fillStyle = (Math.floor(worldY / 20) % 2) ? p.curb[1] : p.curb[0]; x.fillRect(RL - 10, y + rowH / 2, 4, rowH / 2 + 1); x.fillRect(RR + 6, y + rowH / 2, 4, rowH / 2 + 1);
    // כביש: צבע אחיד, פסי שחיקה עדינים בכל נתיב ומרקם אספלט
    x.fillStyle = p.road; x.fillRect(RL, y, RR - RL, rowH + 1);
    // פסי שחיקה של הגלגלים בכל נתיב
    x.fillStyle = "rgba(0,0,0,.075)"; for (let l = 0; l < 4; l++) { x.fillRect(RL + LW * l + LW * 0.18, y, LW * 0.16, rowH + 1); x.fillRect(RL + LW * l + LW * 0.66, y, LW * 0.16, rowH + 1); }
    // תפרי התפשטות וטלאי אספלט
    if (r % 10 === 0) { x.fillStyle = "rgba(0,0,0,.14)"; x.fillRect(RL, y + 6, RR - RL, 1.5); }
    if (hash(r * 2.3) > 0.88) { const px = RL + 10 + hash(r * 4.1) * (RR - RL - 60); x.fillStyle = "rgba(0,0,0,.08)"; x.beginPath(); x.roundRect(px, y + 8, 30 + hash(r) * 30, 18, 4); x.fill(); }
    for (let k = 0; k < 7; k++) { const hx = hash(r * 7 + k), hy = hash(r * 13 + k); x.fillStyle = k % 2 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)"; x.fillRect(RL + hx * (RR - RL), y + hy * rowH, 2, 2); }
    // פרטים קטנים בשוליים
    const hz = hash(r * 31.7);
    if (z === 0 && hz > 0.55) { for (let k = 0; k < 3; k++) { x.fillStyle = ["#f472b6", "#fde047", "#ffffff"][k]; x.beginPath(); x.arc((r % 2 ? 22 : W - 22) + (k - 1) * 6, y + 10 + k * 7, 1.8, 0, Math.PI * 2); x.fill(); } }
    if (z === 1) { x.strokeStyle = "rgba(180,130,60,.22)"; x.lineWidth = 1.5; for (const sx of [8, RR + 22]) { x.beginPath(); x.moveTo(sx, y + 20); x.quadraticCurveTo(sx + 14, y + 12 + hz * 8, sx + 30, y + 20); x.stroke(); } }
    if (z === 0 || z === 3) { // גדר עץ לאורך הדרך
      x.fillStyle = z === 0 ? "#b07a4a" : "#8a6a52";
      for (const fx of [RL - 26, RR + 24]) { x.fillRect(fx, y, 2, rowH + 1); if (r % 1 === 0) x.fillRect(fx - 1.5, y + 4, 5, 5); }
    }
    if (z === 2) {
      x.fillStyle = "#5a5f70"; x.fillRect(RL - 34, y, 24, rowH + 1); x.fillRect(RR + 10, y, 24, rowH + 1);
      x.fillStyle = "rgba(255,255,255,.07)"; x.fillRect(RL - 34, y + rowH - 1, 24, 1); x.fillRect(RR + 10, y + rowH - 1, 24, 1);
      // בניינים: בלוק לכל שתי שורות, צמודים, עם חלונות חמים
      if (r % 2 === 0) for (const [bx, bw] of [[0, RL - 40], [RR + 40, W - RR - 40]] as const) {
        const hb = hash(r * 1.7 + bx);
        x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(bx + 4, y - rowH + 6, bw, rowH * 2 - 4);
        x.fillStyle = ["#4a4f6a", "#535872", "#454a63"][Math.floor(hb * 3)]; x.fillRect(bx, y - rowH + 2, bw, rowH * 2 - 6);
        x.fillStyle = "rgba(255,255,255,.08)"; x.fillRect(bx, y - rowH + 2, bw, 3);
        for (let wy = 0; wy < 5; wy++) for (let wx = 0; wx < Math.floor(bw / 10); wx++) {
          const on = hash(r * 31 + wx * 7 + wy * 3 + bx) > 0.5;
          const wxp = bx + 5 + wx * 10, wyp = y - rowH + 10 + wy * 14;
          if (on) { x.fillStyle = "rgba(255,217,138,.25)"; x.fillRect(wxp - 1, wyp - 1, 7, 7); x.fillStyle = "#ffd98a"; } else x.fillStyle = "#363b52";
          x.fillRect(wxp, wyp, 5, 5);
        }
      }
    }
    if (z === 3) { // מורדות שלג עם צל כחלחל ונצנוצים
      x.fillStyle = "rgba(148,180,220,.22)";
      for (const sx of [10 + hz * 30, RR + 40 + hz * 30]) { x.beginPath(); x.ellipse(sx, y + rowH / 2, 22, 9, 0.3, 0, Math.PI * 2); x.fill(); }
      x.fillStyle = "rgba(255,255,255,1)"; for (let k = 0; k < 3; k++) { const px = hash(r * 3 + k) < 0.5 ? hash(r + k * 7) * (RL - 30) : RR + 30 + hash(r + k * 7) * (W - RR - 30); x.fillRect(px, y + hash(r * 5 + k) * rowH, 1.5, 1.5); }
    }
    if (z === 1) { x.fillStyle = "rgba(214,180,120,.35)"; x.fillRect(RL, y, 8, rowH + 1); x.fillRect(RR - 8, y, 8, rowH + 1); }
    if (z === 3) { x.fillStyle = "rgba(255,255,255,.95)"; x.beginPath(); x.ellipse(RL - 16, y + rowH / 2, 7, rowH * 0.6, 0, 0, Math.PI * 2); x.ellipse(RR + 16, y + rowH / 2, 7, rowH * 0.6, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = "rgba(147,197,253,.25)"; x.fillRect(RL - 10, y, 3, rowH + 1); }
    // צל עדין של הדשא על השוליים
    x.fillStyle = "rgba(15,23,42,.08)"; x.fillRect(RL - 18, y, 8, rowH + 1); x.fillRect(RR + 10, y, 8, rowH + 1);
  }
  // קווי נתיבים
  for (let i = 1; i < 4; i++) for (let k = Math.floor((g.scroll - H) / 60) - 1; k < (g.scroll) / 60 + 2; k++) {
    const y = H - (k * 60 - (g.scroll - H)) - 30;
    x.fillStyle = PAL[zoneAtWorld(k * 60)].line; x.globalAlpha = 0.85; x.fillRect(RL + LW * i - 1.5, y, 3, 30); x.globalAlpha = 1;
  }
  // עצמים בצדי הדרך
  for (let k = Math.floor((g.scroll - H) / 58) - 2; k < g.scroll / 58 + 2; k++) {
    for (const side of [0, 1]) {
      const n = k * 2 + side, h1 = hash(n), h2 = hash(n + 0.5);
      if (h1 < 0.18) continue;
      const worldY = k * 58, y = H - (worldY - (g.scroll - H)), z = zoneAtWorld(worldY);
      if (z === 2) continue; // בעיר — רצועת בניינים רציפה (למטה)
      const xx = side ? RR + 46 + h2 * (W - RR - 36) : -10 + h2 * (RL - 46);
      drawProp(x, z, xx, y, h1, now);
    }
  }
}

function drawProp(x: CanvasRenderingContext2D, z: number, cx: number, cy: number, r: number, now: number) {
  const s = r > 0.8 ? 1.9 : r > 0.5 ? 1.4 : 1; // שלושה גדלים, גדולים
  x.save(); x.translate(cx, cy);
  if (z === 0 && r > 0.93) { // חבילות קש
    for (const dx of [-7, 7]) { x.fillStyle = "rgba(15,23,42,.18)"; x.beginPath(); x.arc(dx + 3, 4, 7, 0, Math.PI * 2); x.fill(); x.fillStyle = "#e7c66b"; x.beginPath(); x.arc(dx, 0, 7, 0, Math.PI * 2); x.fill(); x.strokeStyle = "#c9a54a"; x.lineWidth = 1; x.beginPath(); x.arc(dx, 0, 4, 0, Math.PI * 2); x.stroke(); }
  } else if (z === 3 && r > 0.93) { // איש שלג
    x.fillStyle = "rgba(100,130,170,.25)"; x.beginPath(); x.arc(4, 5, 10, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#ffffff"; x.beginPath(); x.arc(0, 2, 10, 0, Math.PI * 2); x.fill(); x.beginPath(); x.arc(0, -6, 6, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#f97316"; x.beginPath(); x.moveTo(0, -6); x.lineTo(5, -4); x.lineTo(0, -4.5); x.fill(); x.fillStyle = "#ef4444"; x.fillRect(-6, -2, 12, 2.5);
  } else if (z === 0) { // עצים עגולים
    x.fillStyle = "rgba(15,23,42,.18)"; x.beginPath(); x.arc(5, 6, 14 * s, 0, Math.PI * 2); x.fill();
    const c = r > 0.7 ? ["#2f8f46", "#4fb466"] : r > 0.45 ? ["#3a9d52", "#5cc277"] : ["#5e9e1d", "#84c13a"];
    x.fillStyle = c[0]; x.beginPath(); x.arc(0, 0, 14 * s, 0, Math.PI * 2); x.fill();
    x.fillStyle = c[1]; x.beginPath(); x.arc(-4 * s, -4 * s, 8 * s, 0, Math.PI * 2); x.fill();
    if (r > 0.85) { x.fillStyle = "#fde68a"; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(Math.cos(i * 1.7) * 8 * s, Math.sin(i * 1.7) * 8 * s, 1.6, 0, Math.PI * 2); x.fill(); } }
    if (r < 0.6) { // שיח קטן לידו — קבוצה
      x.fillStyle = "rgba(15,23,42,.16)"; x.beginPath(); x.arc(15 * s + 3, 9 * s + 4, 6 * s, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#4ea85a"; x.beginPath(); x.arc(15 * s, 9 * s, 6 * s, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#f9a8d4"; x.beginPath(); x.arc(14 * s, 7 * s, 1.6, 0, Math.PI * 2); x.arc(17 * s, 10 * s, 1.6, 0, Math.PI * 2); x.fill();
    }
  } else if (z === 1) { // קקטוסים וסלעים
    // דיונה: צל רך בצד המוסתר
    x.fillStyle = "rgba(190,140,70,.16)"; x.beginPath(); x.ellipse(8 * s, 10 * s, 22 * s, 9 * s, -0.3, 0, Math.PI * 2); x.fill();
    if (r > 0.75) { // קקטוס גדול מלמעלה: גוף וזרועות
      x.fillStyle = "rgba(120,80,30,.22)"; x.beginPath(); x.ellipse(7, 9, 14 * s, 8 * s, 0.4, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#3f9a5a"; x.beginPath(); x.arc(0, 0, 6 * s, 0, Math.PI * 2); x.fill();
      for (const a of [0.3, 2.4, 4.2]) { x.save(); x.rotate(a + r * 3); x.beginPath(); x.roundRect(4 * s, -2.5 * s, 9 * s, 5 * s, 2.5 * s); x.fill(); x.beginPath(); x.arc(13 * s, 0, 3 * s, 0, Math.PI * 2); x.fill(); x.restore(); }
      x.fillStyle = "#74c793"; x.beginPath(); x.arc(-1.5 * s, -1.5 * s, 2.6 * s, 0, Math.PI * 2); x.fill();
    } else if (r > 0.6) {
      x.fillStyle = "rgba(120,80,30,.2)"; x.beginPath(); x.ellipse(5, 7, 10 * s, 6 * s, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#3f9a5a"; x.beginPath(); x.arc(0, 0, 7 * s, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.arc(-8 * s, -3 * s, 4 * s, 0, Math.PI * 2); x.arc(8 * s, 2 * s, 4 * s, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#6cc28a"; x.beginPath(); x.arc(-2 * s, -2 * s, 3 * s, 0, Math.PI * 2); x.fill();
    } else {
      x.fillStyle = "rgba(120,80,30,.2)"; x.beginPath(); x.ellipse(4, 5, 11 * s, 7 * s, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#c9a26b"; x.beginPath(); x.ellipse(0, 0, 10 * s, 7 * s, r * 3, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#dcbb8a"; x.beginPath(); x.ellipse(-3 * s, -2 * s, 5 * s, 3 * s, r * 3, 0, Math.PI * 2); x.fill();
    }
  } else if (z === 2) { // גגות בניינים ופנסי רחוב
    if (r > 0.4) {
      x.scale(1.5, 1.5);
      x.fillStyle = "rgba(0,0,0,.3)"; x.fillRect(-14 * s + 5, -16 * s + 6, 28 * s, 32 * s);
      x.fillStyle = ["#475569", "#3f4b63", "#52607a"][Math.floor(r * 30) % 3]; x.fillRect(-14 * s, -16 * s, 28 * s, 32 * s);
      x.fillStyle = "#64748b"; x.fillRect(-10 * s, -12 * s, 8 * s, 6 * s);
      x.fillStyle = "rgba(255,255,255,.12)"; x.fillRect(-14 * s, -16 * s, 28 * s, 3 * s);
      for (let wy = 0; wy < 3; wy++) for (let wx = 0; wx < 3; wx++) { const on = hash(r * 50 + wx * 3 + wy) > 0.45; x.fillStyle = on ? (hash(r + wx + wy * 5) > 0.7 ? "#a5f3fc" : "#fde68a") : "#334155"; x.fillRect((-9 + wx * 7) * s, (-2 + wy * 6) * s, 4 * s, 3.5 * s); }
    } else {
      const glow = x.createRadialGradient(0, 0, 0, 0, 0, 26); glow.addColorStop(0, "rgba(253,230,138,.55)"); glow.addColorStop(1, "rgba(253,230,138,0)");
      x.fillStyle = glow; x.beginPath(); x.arc(0, 0, 26, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#fef3c7"; x.beginPath(); x.arc(0, 0, 3.5, 0, Math.PI * 2); x.fill();
    }
  } else { // אורנים מושלגים: שכבות עגולות מלמעלה עם כיפות שלג
    x.fillStyle = "rgba(30,58,95,.16)"; x.beginPath(); x.arc(6, 7, 14 * s, 0, Math.PI * 2); x.fill();
    const layers = [["#1d6b47", 15], ["#24805a", 11], ["#2f9468", 7]] as const;
    layers.forEach(([c, rr], li) => { x.fillStyle = c; x.beginPath(); for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 + li * 0.2, q = rr * s * (k % 2 ? 0.72 : 1); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); });
    // כיפת שלג אחת רכה בצד המואר
    const sn = x.createRadialGradient(-4 * s, -4 * s, 0, -4 * s, -4 * s, 9 * s); sn.addColorStop(0, "rgba(255,255,255,.95)"); sn.addColorStop(0.6, "rgba(255,255,255,.75)"); sn.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = sn; x.beginPath(); x.arc(-3 * s, -3 * s, 9 * s, 0, Math.PI * 2); x.fill();
  }
  x.restore();
}

function render(x: CanvasRenderingContext2D, g: Game, now: number) {
  x.fillStyle = "#0b1a3f"; x.fillRect(0, 0, W, H);
  drawScenery(x, g, now);
  const night = zoneOf(g.dist) === 2;
  if (night) { // השתקפויות פנסים על כביש רטוב
    for (let k = Math.floor((g.scroll - H) / 184) - 1; k < g.scroll / 184 + 1; k++) {
      const y = H - (k * 184 - (g.scroll - H));
      for (const sx of [RL - 16, RR + 16]) {
        const gr = x.createRadialGradient(sx, y, 0, sx, y, 80); gr.addColorStop(0, "rgba(255,205,120,.30)"); gr.addColorStop(1, "rgba(255,205,120,0)"); x.fillStyle = gr; x.beginPath(); x.ellipse(sx, y, 80, 54, 0, 0, Math.PI * 2); x.fill();
        // עמוד תאורה על המדרכה
        x.fillStyle = "#1f2937"; x.beginPath(); x.arc(sx, y, 4, 0, Math.PI * 2); x.fill(); x.fillStyle = "#fff1c2"; x.beginPath(); x.arc(sx, y, 2.5, 0, Math.PI * 2); x.fill();
      }
    }
  }
  // איסופים
  for (const k of g.pickups) {
    if (k.type === "coin") {
      const s = Math.abs(Math.cos(now * 4 + k.y * 0.05));
      x.fillStyle = "rgba(15,23,42,.18)"; x.beginPath(); x.ellipse(k.x + 3, k.y + 4, 7 * s + 1, 7, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#f59e0b"; x.beginPath(); x.ellipse(k.x, k.y, 7.5 * s + 1, 7.5, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#fde68a"; x.beginPath(); x.ellipse(k.x, k.y, 4.5 * s + 0.5, 4.5, 0, 0, Math.PI * 2); x.fill();
    } else if (k.type === "fuel") {
      x.save(); x.translate(k.x, k.y + Math.sin(now * 5) * 2);
      x.fillStyle = "rgba(15,23,42,.2)"; x.beginPath(); x.roundRect(-8, -8, 18, 20, 5); x.fill();
      const gr = x.createLinearGradient(-9, 0, 9, 0); gr.addColorStop(0, "#0284c7"); gr.addColorStop(0.5, "#38bdf8"); gr.addColorStop(1, "#0369a1");
      x.fillStyle = gr; x.beginPath(); x.roundRect(-9, -11, 18, 21, 5); x.fill();
      x.fillStyle = "#f0f9ff"; x.beginPath(); x.moveTo(1.5, -7); x.lineTo(-4, 1); x.lineTo(0, 1); x.lineTo(-1.5, 7); x.lineTo(4, -1); x.lineTo(0, -1); x.closePath(); x.fill();
      x.restore();
    } else if (k.type === "oil") {
      // כתם שמן: כהה, מבריק, עם ברק בצבעי קשת
      x.save(); x.translate(k.x, k.y);
      x.fillStyle = "rgba(10,10,14,.82)"; x.beginPath(); x.ellipse(0, 0, 21, 14, 0.3, 0, Math.PI * 2); x.ellipse(12, 6, 10, 7, 0, 0, Math.PI * 2); x.ellipse(-13, -5, 8, 6, 0, 0, Math.PI * 2); x.fill();
      const sh = x.createLinearGradient(-14, -8, 14, 8); sh.addColorStop(0, "rgba(168,85,247,.45)"); sh.addColorStop(0.5, "rgba(56,189,248,.4)"); sh.addColorStop(1, "rgba(250,204,21,.35)");
      x.fillStyle = sh; x.beginPath(); x.ellipse(-3, -3, 11, 5, 0.3, 0, Math.PI * 2); x.fill();
      x.restore();
    } else {
      x.save(); x.translate(k.x, k.y + Math.sin(now * 5) * 2); x.scale(1 + Math.sin(now * 8) * 0.06, 1 + Math.sin(now * 8) * 0.06);
      x.fillStyle = "#f43f5e"; x.beginPath(); x.moveTo(0, 8); x.bezierCurveTo(-14, -2, -8, -14, 0, -6); x.bezierCurveTo(8, -14, 14, -2, 0, 8); x.fill();
      x.fillStyle = "rgba(255,255,255,.5)"; x.beginPath(); x.arc(-4, -6, 2.4, 0, Math.PI * 2); x.fill();
      x.restore();
    }
  }
  // תנועה
  for (const c of g.cars) drawCar(x, c.x, c.y, c.kind === 3 ? "#e11d48" : CAR_COLORS[c.color % CAR_COLORS.length], c.kind, { night, blink: c.blink, now, tilt: (c.x - (RL + LW * (c.lane + 0.5))) * -0.004 });
  // השחקן
  const blink = g.invuln > 0 && Math.floor(now * 12) % 2 === 0;
  if (g.state !== "over" && !blink) {
    drawCar(x, g.player.x, PLAYER_Y, "#1d4aa8", 0, { player: true, tilt: g.player.tilt, night, boost: g.boost > 0, now });
    if ((g.brake ?? 0) > 0.05) { // אורות בלם
      x.save(); x.shadowColor = "#ff3b3b"; x.shadowBlur = 12; x.fillStyle = "#ff4d4d";
      x.fillRect(g.player.x - CAR_W / 2 + 3, PLAYER_Y + CAR_H / 2 - 3, 7, 3.5); x.fillRect(g.player.x + CAR_W / 2 - 10, PLAYER_Y + CAR_H / 2 - 3, 7, 3.5); x.restore();
    }
  }
  // אזהרה: רכב ספורט מגיע מאחור בנתיב הזה
  if (g.warn && Math.floor(now * 8) % 2 === 0) {
    const wx = RL + LW * (g.warn.lane + 0.5), wy = H - 58;
    x.save(); x.translate(wx, wy);
    x.fillStyle = "rgba(225,29,72,.9)"; x.beginPath(); x.moveTo(0, -20); x.lineTo(19, 13); x.lineTo(-19, 13); x.closePath(); x.fill();
    x.strokeStyle = "#fff"; x.lineWidth = 2; x.stroke();
    x.fillStyle = "#fff"; x.font = "900 17px Heebo, system-ui, sans-serif"; x.textAlign = "center"; x.fillText("!", 0, 9);
    x.restore();
  }
  if (night) { // לילה: האפלה עדינה מחוץ לכביש
    const v = x.createRadialGradient(W / 2, PLAYER_Y - 60, 80, W / 2, PLAYER_Y - 60, 420);
    v.addColorStop(0, "rgba(8,14,30,0)"); v.addColorStop(1, "rgba(8,14,30,.3)"); x.fillStyle = v; x.fillRect(0, 0, W, H);
  }
  // קווי מהירות
  const speedK = Math.max(0, (g.speed - 430) / 300) + (g.boost > 0 ? 0.6 : 0);
  if (speedK > 0.05) {
    x.strokeStyle = `rgba(255,255,255,${Math.min(0.35, speedK * 0.35)})`; x.lineWidth = 1;
    for (let i = 0; i < 14; i++) { const lx = hash(i) * W, ly = ((hash(i + 9) * H + g.scroll * 2.2) % (H + 60)) - 30; x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx, ly + 24 + speedK * 30); x.stroke(); }
  }
  // טקסטים קופצים
  x.textAlign = "center";
  for (const p of g.pops) {
    const k = Math.max(0, p.until - g.t);
    x.globalAlpha = Math.min(1, k * 2.5);
    const zoneTitle = p.y < H * 0.45, pop = 1 + Math.max(0, 0.25 - (1 - k)) * 1.2;
    x.save(); x.translate(p.x, p.y - (1 - k) * 12); x.scale(pop, pop);
    x.direction = /[א-ת]/.test(p.text) ? "rtl" : "ltr";
    x.font = zoneTitle ? "900 30px Heebo, system-ui, sans-serif" : "900 20px Heebo, system-ui, sans-serif";
    x.lineJoin = "round"; x.lineWidth = 5; x.strokeStyle = "rgba(11,26,63,.75)"; x.strokeText(p.text, 0, 0); x.fillStyle = zoneTitle ? "#ffd23f" : "#ffffff"; x.fillText(p.text, 0, 0);
    x.restore();
    x.globalAlpha = 1;
  }
  // לוח מחוונים: מהירות, מטבעות, מד ניטרו, קומבו (עם הצללה עדינה מאחור)
  const scrim = x.createLinearGradient(0, 0, 0, 56); scrim.addColorStop(0, "rgba(11,26,63,.28)"); scrim.addColorStop(1, "rgba(11,26,63,0)"); x.fillStyle = scrim; x.fillRect(0, 0, W, 56);
  const kmh = Math.round(g.speed * 0.42);
  pill(x, 10, 10, 86, 30); x.textAlign = "left"; x.fillStyle = "#fff"; x.font = "900 17px Heebo, system-ui, sans-serif"; x.fillText(String(kmh), 20, 31); x.font = "700 10px Heebo, system-ui, sans-serif"; x.fillStyle = "rgba(255,255,255,.8)"; x.fillText('קמ"ש', 56, 30);
  pill(x, W - 82, 10, 72, 30);
  x.fillStyle = "#f59e0b"; x.beginPath(); x.arc(W - 66, 25, 7, 0, Math.PI * 2); x.fill(); x.fillStyle = "#fde68a"; x.beginPath(); x.arc(W - 66, 25, 4, 0, Math.PI * 2); x.fill();
  x.textAlign = "right"; x.fillStyle = "#fff"; x.font = "900 17px Heebo, system-ui, sans-serif"; x.fillText(String(g.coins), W - 18, 31);
  if (g.combo > 1) { pill(x, W / 2 - 42, 10, 84, 30); x.textAlign = "center"; x.fillStyle = "#ffd23f"; x.font = "900 16px Heebo, system-ui, sans-serif"; x.fillText(`קומבו ×${g.combo}`, W / 2, 31); }
  // ניטרו (עם הצללה תחתונה)
  const bot = x.createLinearGradient(0, H - 64, 0, H); bot.addColorStop(0, "rgba(11,26,63,0)"); bot.addColorStop(1, "rgba(11,26,63,.35)"); x.fillStyle = bot; x.fillRect(0, H - 64, W, 64);
  const nw = 128, nx = W - 12 - nw, ny = H - 24, full = g.nitro >= 1 && g.boost <= 0;
  pill(x, nx - 4, ny - 20, nw + 8, 32);
  x.textAlign = "right"; x.font = "800 12px Heebo, system-ui, sans-serif"; x.fillStyle = full ? "#ffd23f" : "#ffffff";
  x.fillText(full ? "ניטרו מוכן! הקישו" : "ניטרו", nx + nw - 2, ny - 6);
  if (full) { x.save(); x.shadowColor = "#38bdf8"; x.shadowBlur = 10 + Math.sin(now * 8) * 6; x.strokeStyle = "rgba(125,211,252,.9)"; x.lineWidth = 1.5; x.beginPath(); x.roundRect(nx - 4, ny - 20, nw + 8, 32, 12); x.stroke(); x.restore(); }
  x.fillStyle = "rgba(255,255,255,.18)"; x.beginPath(); x.roundRect(nx, ny, nw, 6, 3); x.fill();
  const ng = x.createLinearGradient(nx, 0, nx + nw, 0); ng.addColorStop(0, "#38bdf8"); ng.addColorStop(1, "#a5f3fc");
  x.fillStyle = ng; x.beginPath(); x.roundRect(nx, ny, Math.max(4, nw * (g.boost > 0 ? g.boost / 3 : g.nitro)), 6, 3); x.fill();
  // מצבים
  if (g.state === "ready") { x.textAlign = "center"; x.font = "900 30px Heebo, system-ui, sans-serif"; x.lineWidth = 5; x.strokeStyle = "rgba(11,26,63,.5)"; x.strokeText("יוצאים לדרך!", W / 2, H * 0.4); x.fillStyle = "#ffd23f"; x.fillText("יוצאים לדרך!", W / 2, H * 0.4); }
}

function pill(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number) {
  x.fillStyle = "rgba(11,26,63,.72)"; x.beginPath(); x.roundRect(px, py, w, h, 12); x.fill();
  x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 1; x.stroke();
}

const Heart = <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" aria-hidden><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" fill="#f43f5e" /></svg>;

const adapter: RaceAdapter<Game> = {
  id: "highway", title: "כביש מהיר", W, H, padLabel: "משטח נהיגה — גררו ימינה ושמאלה; גרירה למטה מאטה; הקשה קצרה מפעילה ניטרו",
  intro: "עקפו מכוניות, אספו מטבעות ומלאו את הניטרו. עקיפה צמודה נותנת קומבו. כל 2 ק\"מ — אזור חדש, מהיר וצפוף יותר. היזהרו מכתמי שמן שמחליקים, וכשמופיע משולש אדום — רכב ספורט מגיע מאחור בנתיב שלכם: זוזו! גררו אצבע ימינה ושמאלה בחצי התחתון של המסך, גרירה למטה מאטה עד עצירה, והקשה קצרה מפעילה ניטרו.",
  newGame, step: (g, dt) => step(g, dt), render, serialize, deserialize,
  isOver: (g) => g.state === "over",
  hud: (g) => ({ score: g.score, level: (g.dist / 1000).toFixed(1), levelLabel: 'ק"מ', lives: g.lives }),
  lifeIcon: Heart,
  sound: (s, e, g) => {
    if (e === "coin") s.coin(); else if (e === "near") s.near(g.combo); else if (e === "crash") { if (g.boost > 0) s.bump(); else s.crash(); }
    else if (e === "nitro") s.nitro(); else if (e === "nitro-ready") s.ready(); else if (e === "zone") s.zone(); else if (e === "heart") s.heart(); else if (e === "over") s.over(); else if (e === "warn") s.warn(); else if (e === "skid") s.offroad();
  },
  engine: (g) => ({ k: Math.min(1, g.speed / 560), on: g.state !== "over", boost: g.boost > 0 }),
  padDown: (g) => { g.brake = 0; },
  padMoveY: (g, dy) => { g.brake = Math.max(0, Math.min(1, (dy - 8) / 90)); },
  padMove: (g, dx) => movePlayerBy(g, dx * 1.45),
  padUp: (g, tapped) => { g.brake = 0; if (tapped) fireNitro(g); },
  keyDown: (g, k) => { if (k === "ArrowLeft") g.player.move = -1; else if (k === "ArrowRight") g.player.move = 1; else if (k === "ArrowDown") g.brake = 1; else if (k === "ArrowUp" || k === " ") fireNitro(g); return true; },
  keyUp: (g, k) => { if ((k === "ArrowLeft" && g.player.move < 0) || (k === "ArrowRight" && g.player.move > 0)) g.player.move = 0; if (k === "ArrowDown") g.brake = 0; },
};

export function Highway() {
  return <RaceFrame a={adapter} />;
}
