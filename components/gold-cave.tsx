"use client";

import { RaceFrame, type RaceAdapter } from "@/components/race-frame";
import {
  COLS, GRID_C, GRID_R, H, PH, ROOMS, ROWS, T, TOP, W, deserialize, enemyPos, floorOf, isDark, laserCells, laserOn, newGame, pressJump, roomAt, serialize, setInput, step, tileAt, type Game,
} from "@/lib/cave-game";

/**
 * "מערת הזהב" — מסך המשחק: אבני מערה בגווני כחול-לילה עם עורקי זהב, סולמות עץ, חבלים קלועים,
 * לבה זוהרת, קרני לייזר, חוקר עם קסדה ופנס ראש, אויבים, חפצים, חושך עם אלומת אור, ומפה קטנה.
 */

const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const KEY_COL: Record<string, string> = { y: "#ffd23f", b: "#38bdf8", r: "#ff3b4f", Y: "#ffd23f", B: "#38bdf8", R: "#ff3b4f" };

/* ---------- אריחים קבועים — מצוירים פעם אחת לכל מצב חדר ---------- */
let cache: { key: string; cv: HTMLCanvasElement } | null = null;
function staticRoom(g: Game): HTMLCanvasElement {
  const { c, r } = g.room;
  const ice = floorOf(g).theme === "ice";
  let key = `${c},${r}|${g.level}|${ice}|`;
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) { const ch = tileAt(g, col, row); key += "#cHYBR|".includes(ch) ? ch : "."; }
  if (cache?.key === key) return cache.cv;
  const cv = cache?.cv ?? document.createElement("canvas");
  cv.width = W * 2; cv.height = (H - TOP) * 2;
  const x = cv.getContext("2d")!;
  x.setTransform(2, 0, 0, 2, 0, 0);
  // רקע: קיר מערה עמוק עם שכבות
  const bg = x.createLinearGradient(0, 0, 0, H - TOP);
  bg.addColorStop(0, ice ? "#0d2a45" : "#101d42"); bg.addColorStop(1, ice ? "#081a30" : "#0a1430");
  x.fillStyle = bg; x.fillRect(0, 0, W, H - TOP);
  for (let i = 0; i < 46; i++) { // אבנים רחוקות ברקע — עדינות
    const px = hash(i, c * 9 + r) * W, py = hash(i + 50, r * 7 + c) * (H - TOP), rr = 4 + hash(i, 3) * 9;
    x.fillStyle = ice ? `rgba(120,200,240,${0.04 + hash(i, 9) * 0.05})` : `rgba(52,84,160,${0.05 + hash(i, 9) * 0.06})`; x.beginPath(); x.ellipse(px, py, rr * 1.5, rr, hash(i, 4) * 3, 0, Math.PI * 2); x.fill();
  }
  // סדקים ונטיפים דקים
  x.strokeStyle = "rgba(90,120,200,.12)"; x.lineWidth = 1;
  for (let i = 0; i < 10; i++) { const px = hash(i, 77 + c) * W, py = hash(i, 91 + r) * (H - TOP); x.beginPath(); x.moveTo(px, py); x.lineTo(px + 6, py + 10); x.lineTo(px + 3, py + 18); x.stroke(); }
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const ch = tileAt(g, col, row), X = col * T, Y = row * T;
    if (ch === "#") rock(x, g, col, row, X, Y, ice);
    else if (ch === "c") crumbleTile(x, X, Y);
    else if (ch === "H") ladder(x, X, Y, tileAt(g, col, row - 1) !== "H");
    else if (ch === "|") rope(x, X, Y, row, tileAt(g, col, row - 1) !== "|");
    else if (ch === "Y" || ch === "B" || ch === "R") door(x, X, Y, KEY_COL[ch], tileAt(g, col, row - 1) !== ch);
  }
  cache = { key, cv };
  return cv;
}
function rock(x: CanvasRenderingContext2D, g: Game, col: number, row: number, X: number, Y: number, ice = false) {
  const open = (dc: number, dr: number) => { const t = tileAt(g, col + dc, row + dr); return t !== "#" && t !== "c"; };
  const h = hash(col + g.room.c * 20, row + g.room.r * 22);
  const base = x.createLinearGradient(X, Y, X, Y + T);
  if (ice) { base.addColorStop(0, `hsl(198, 45%, ${32 + h * 6}%)`); base.addColorStop(1, `hsl(205, 50%, ${22 + h * 5}%)`); }
  else { base.addColorStop(0, `hsl(222, 38%, ${27 + h * 5}%)`); base.addColorStop(1, `hsl(224, 42%, ${19 + h * 4}%)`); }
  x.fillStyle = base; x.fillRect(X, Y, T, T);
  // חלוקה לאבנים
  x.strokeStyle = "rgba(6,12,30,.45)"; x.lineWidth = 1;
  x.beginPath();
  if (row % 2 === 0) { x.moveTo(X + 10.5, Y); x.lineTo(X + 10.5, Y + 10); } else { x.moveTo(X + 0.5, Y + 10); x.lineTo(X + 0.5, Y + T); }
  x.moveTo(X, Y + 10.5); x.lineTo(X + T, Y + 10.5); x.stroke();
  // עורק זהב נדיר
  if (ice && h > 0.82) { // גביש קרח
    x.fillStyle = "rgba(186,230,253,.55)"; x.beginPath(); x.moveTo(X + 6, Y + 15); x.lineTo(X + 9, Y + 6); x.lineTo(X + 12, Y + 15); x.fill();
    x.fillStyle = "rgba(255,255,255,.5)"; x.fillRect(X + 8.5, Y + 8, 1, 5);
  } else if (h > 0.9) { x.strokeStyle = "rgba(255,210,63,.55)"; x.lineWidth = 1.2; x.beginPath(); x.moveTo(X + 3, Y + 14); x.quadraticCurveTo(X + 9, Y + 8, X + 17, Y + 12); x.stroke(); }
  // קצוות חשופים: אור מלמעלה, צל מלמטה
  if (open(0, -1)) {
    x.fillStyle = ice ? "#cfefff" : "#4a6bb8"; x.fillRect(X, Y, T, 3); // שלג/כפור על הקצה העליון
    x.fillStyle = ice ? "rgba(255,255,255,.8)" : "rgba(255,226,122,.35)"; x.fillRect(X, Y, T, 1);
    if (hash(col, row * 3) > 0.6) { x.fillStyle = "rgba(110,190,140,.55)"; x.fillRect(X + 2 + hash(col, 1) * 12, Y - 2, 3, 2); } // טחב
  }
  if (open(0, 1)) {
    x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(X, Y + T - 3, T, 3);
    if (ice) { // נטיפי קרח
      x.fillStyle = "rgba(207,239,255,.85)";
      for (let i = 0; i < 2; i++) { const ix = X + 4 + i * 9 + hash(col, row + i) * 3, len = 4 + hash(row, col + i) * 7; x.beginPath(); x.moveTo(ix, Y + T); x.lineTo(ix + 3, Y + T); x.lineTo(ix + 1.5, Y + T + len); x.fill(); }
    }
  }
  if (open(-1, 0)) { x.fillStyle = "rgba(120,150,220,.18)"; x.fillRect(X, Y, 2, T); }
  if (open(1, 0)) { x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(X + T - 2, Y, 2, T); }
}
function crumbleTile(x: CanvasRenderingContext2D, X: number, Y: number) {
  x.fillStyle = "#6b5a46"; x.fillRect(X, Y, T, 8);
  x.fillStyle = "#8a7558"; x.fillRect(X, Y, T, 2);
  x.strokeStyle = "rgba(20,12,4,.7)"; x.lineWidth = 1;
  x.beginPath(); x.moveTo(X + 4, Y); x.lineTo(X + 7, Y + 4); x.lineTo(X + 5, Y + 8); x.moveTo(X + 14, Y + 1); x.lineTo(X + 12, Y + 5); x.lineTo(X + 15, Y + 8); x.stroke();
  x.fillStyle = "rgba(107,90,70,.6)"; x.fillRect(X + 3, Y + 9, 2, 2); x.fillRect(X + 13, Y + 10, 2, 2);
}
function ladder(x: CanvasRenderingContext2D, X: number, Y: number, top: boolean) {
  x.fillStyle = "#8a5a2b"; x.fillRect(X + 3, Y, 3, T); x.fillRect(X + T - 6, Y, 3, T);
  x.fillStyle = "#b07a3c"; x.fillRect(X + 3, Y, 1, T); x.fillRect(X + T - 6, Y, 1, T);
  for (const yy of [4, 14]) { x.fillStyle = "#c08a48"; x.fillRect(X + 5, Y + yy, T - 10, 2.5); x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(X + 5, Y + yy + 2.5, T - 10, 1); }
  if (top) { x.fillStyle = "#c08a48"; x.fillRect(X + 2, Y, 5, 2); x.fillRect(X + T - 7, Y, 5, 2); }
}
function rope(x: CanvasRenderingContext2D, X: number, Y: number, row: number, top: boolean) {
  const cx = X + T / 2;
  if (top) { x.fillStyle = "#5b6b8f"; x.beginPath(); x.arc(cx, Y + 2, 3, 0, Math.PI * 2); x.fill(); }
  x.fillStyle = "#c9a36a"; x.fillRect(cx - 1.5, Y, 3, T);
  x.fillStyle = "#8f6d3c";
  for (let i = 0; i < 4; i++) { const yy = Y + i * 5 + (row % 2) * 2.5; x.fillRect(cx - 1.5, yy, 3, 1.4); }
}
function door(x: CanvasRenderingContext2D, X: number, Y: number, color: string, top: boolean) {
  x.fillStyle = "#0b1430"; x.fillRect(X, Y, T, T);
  x.fillStyle = color; x.fillRect(X, Y, 2.5, T); x.fillRect(X + T - 2.5, Y, 2.5, T); // מסגרת
  const gr = x.createLinearGradient(X, 0, X + T, 0); gr.addColorStop(0, color); gr.addColorStop(0.5, "#ffffff"); gr.addColorStop(1, color);
  x.fillStyle = gr;
  for (const bx of [5, 9, 13]) x.fillRect(X + bx, Y, 2.4, T);
  x.fillStyle = color; x.fillRect(X, Y + (top ? 0 : 15), T, 3);
  if (top) {
    x.fillRect(X, Y, T, 3);
    // מנעול
    x.fillStyle = color; x.beginPath(); x.roundRect(X + 4, Y + 8, 12, 9, 2); x.fill();
    x.strokeStyle = color; x.lineWidth = 2; x.beginPath(); x.arc(X + 10, Y + 8, 3.4, Math.PI, 0); x.stroke();
    x.fillStyle = "#0b1a3f"; x.beginPath(); x.arc(X + 10, Y + 11.5, 1.6, 0, Math.PI * 2); x.fill(); x.fillRect(X + 9.3, Y + 12, 1.4, 3);
  }
}

/* ---------- אלמנטים חיים ---------- */
function gem(x: CanvasRenderingContext2D, cx: number, cy: number, t: number) {
  const b = Math.sin(t * 3 + cx) * 1.5;
  x.save(); x.translate(cx, cy + b);
  x.fillStyle = "rgba(56,189,248,.25)"; x.beginPath(); x.arc(0, 0, 9, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#38bdf8"; x.beginPath(); x.moveTo(0, -7); x.lineTo(6, -2); x.lineTo(0, 7); x.lineTo(-6, -2); x.closePath(); x.fill();
  x.fillStyle = "#bae6fd"; x.beginPath(); x.moveTo(0, -7); x.lineTo(6, -2); x.lineTo(0, -2); x.closePath(); x.fill();
  x.fillStyle = "#0369a1"; x.beginPath(); x.moveTo(-6, -2); x.lineTo(0, -2); x.lineTo(0, 7); x.closePath(); x.fill();
  const s = (Math.sin(t * 4 + cx * 0.3) + 1) / 2;
  x.fillStyle = `rgba(255,255,255,${s})`; x.fillRect(2, -5, 1.5, 1.5);
  x.restore();
}
function keyIcon(x: CanvasRenderingContext2D, cx: number, cy: number, color: string, s = 1) {
  x.save(); x.translate(cx, cy); x.scale(s, s);
  x.strokeStyle = color; x.lineWidth = 2.6; x.beginPath(); x.arc(-4, 0, 3.6, 0, Math.PI * 2); x.stroke();
  x.fillStyle = color; x.fillRect(-0.5, -1.3, 9, 2.6); x.fillRect(5, 1, 2, 3); x.fillRect(8, 1, 1.6, 2.5);
  x.restore();
}
function torchIcon(x: CanvasRenderingContext2D, cx: number, cy: number, t: number, s = 1) {
  x.save(); x.translate(cx, cy); x.scale(s, s);
  x.fillStyle = "#8a5a2b"; x.fillRect(-1.5, -1, 3, 10);
  const f = 1 + Math.sin(t * 18) * 0.12;
  x.fillStyle = "rgba(255,170,60,.35)"; x.beginPath(); x.arc(0, -4, 7 * f, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#f97316"; x.beginPath(); x.ellipse(0, -4, 3.2, 5 * f, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#fde68a"; x.beginPath(); x.ellipse(0, -3, 1.6, 2.8 * f, 0, 0, Math.PI * 2); x.fill();
  x.restore();
}
function swordIcon(x: CanvasRenderingContext2D, cx: number, cy: number, s = 1) {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.rotate(-Math.PI / 4);
  x.fillStyle = "#e2e8f0"; x.beginPath(); x.moveTo(-1.6, -9); x.lineTo(0, -12); x.lineTo(1.6, -9); x.lineTo(1.6, 3); x.lineTo(-1.6, 3); x.fill();
  x.fillStyle = "#94a3b8"; x.fillRect(-0.4, -9, 0.8, 12);
  x.fillStyle = "#ffd23f"; x.fillRect(-5, 3, 10, 2.4); x.fillStyle = "#8a5a2b"; x.fillRect(-1.2, 5, 2.4, 5);
  x.restore();
}
function heartIcon(x: CanvasRenderingContext2D, cx: number, cy: number, s = 1) {
  x.save(); x.translate(cx, cy); x.scale(s, s);
  x.fillStyle = "#f43f5e"; x.beginPath(); x.moveTo(0, 6); x.bezierCurveTo(-9, -1, -5, -8, 0, -3); x.bezierCurveTo(5, -8, 9, -1, 0, 6); x.fill();
  x.fillStyle = "rgba(255,255,255,.6)"; x.beginPath(); x.arc(-3, -2.5, 1.4, 0, Math.PI * 2); x.fill();
  x.restore();
}
function chalice(x: CanvasRenderingContext2D, cx: number, cy: number, t: number) {
  x.save(); x.translate(cx, cy);
  const glow = x.createRadialGradient(0, -4, 2, 0, -4, 30); glow.addColorStop(0, "rgba(255,210,63,.55)"); glow.addColorStop(1, "rgba(255,210,63,0)");
  x.fillStyle = glow; x.beginPath(); x.arc(0, -4, 30, 0, Math.PI * 2); x.fill();
  const gold = x.createLinearGradient(-9, 0, 9, 0); gold.addColorStop(0, "#b98c00"); gold.addColorStop(0.45, "#fff3b0"); gold.addColorStop(1, "#c99a00");
  x.fillStyle = gold;
  x.beginPath(); x.moveTo(-9, -14); x.lineTo(9, -14); x.quadraticCurveTo(8, -4, 2, -2); x.lineTo(2, 4); x.lineTo(6, 7); x.lineTo(-6, 7); x.lineTo(-2, 4); x.lineTo(-2, -2); x.quadraticCurveTo(-8, -4, -9, -14); x.fill();
  x.fillStyle = "#38bdf8"; x.beginPath(); x.arc(0, -9, 2, 0, Math.PI * 2); x.fill();
  const s = (Math.sin(t * 5) + 1) / 2; x.fillStyle = `rgba(255,255,255,${0.4 + s * 0.6})`; x.beginPath(); x.arc(-5, -11, 1.3, 0, Math.PI * 2); x.fill();
  x.restore();
}

function hero(x: CanvasRenderingContext2D, g: Game, t: number) {
  const P = g.player;
  if (g.invuln > 0 && Math.floor(t * 12) % 2) return;
  x.save(); x.translate(P.x, P.y);
  // הילה רכה מתחת לחוקר — בולט על רקע המערה
  const halo = x.createRadialGradient(0, -12, 2, 0, -12, 22); halo.addColorStop(0, "rgba(255,226,122,.22)"); halo.addColorStop(1, "rgba(255,226,122,0)");
  x.fillStyle = halo; x.beginPath(); x.arc(0, -12, 22, 0, Math.PI * 2); x.fill();
  x.scale(1.35, 1.35);
  x.shadowColor = "rgba(2,6,20,.9)"; x.shadowBlur = 1.5;
  const dead = P.state === "dead";
  if (dead) { x.rotate(Math.min(1.5, (1.3 - g.deadT) * 3) * P.face); x.globalAlpha = Math.max(0.2, g.deadT); }
  const f = P.face, climb = P.state === "climb", air = P.state === "air";
  const sw = Math.sin(P.anim) * (P.state === "ground" && Math.abs(P.vx) > 1 ? 1 : 0);
  // צל
  if (!climb && !air) { x.fillStyle = "rgba(0,0,0,.35)"; x.beginPath(); x.ellipse(0, 0, 7, 1.8, 0, 0, Math.PI * 2); x.fill(); }
  // רגליים
  x.fillStyle = "#1e3a8a";
  if (climb) { const k = Math.sin(P.anim * 1.5) * 2; x.fillRect(-4, -7 + k, 3, 7); x.fillRect(1, -7 - k, 3, 7); }
  else if (air) { x.fillRect(-4 * f - 1, -7, 3, 6); x.fillRect(2 * f - 1, -8, 3, 5); }
  else { x.fillRect(-3.5 + sw * 2, -7, 3, 7); x.fillRect(0.5 - sw * 2, -7, 3, 7); }
  x.fillStyle = "#3b2414"; x.fillRect(-4.5 + (climb ? 0 : sw * 2), -1.5, 4, 1.5); x.fillRect(0.5 - (climb ? 0 : sw * 2), -1.5, 4, 1.5);
  // גוף: מעיל כתום
  x.fillStyle = "#f97316"; x.beginPath(); x.roundRect(-5, -14, 10, 8, 2); x.fill();
  x.fillStyle = "#fb923c"; x.fillRect(-5, -14, 3, 8);
  x.fillStyle = "#7c2d12"; x.fillRect(-5, -8, 10, 1.5); // חגורה
  x.fillStyle = "#ffd23f"; x.fillRect(-1, -8, 2, 1.5);
  // ידיים
  x.fillStyle = "#f97316";
  if (climb) { const k = Math.sin(P.anim * 1.5) * 3; x.fillRect(-7, -17 - k, 2.5, 6); x.fillRect(4.5, -17 + k, 2.5, 6); }
  else if (air) { x.fillRect(-7, -18, 2.5, 6); x.fillRect(4.5, -18, 2.5, 6); }
  else { x.fillRect(-6.5, -13 - sw * 1.5, 2.5, 6); x.fillRect(4, -13 + sw * 1.5, 2.5, 6); }
  // ראש וקסדה עם פנס
  x.fillStyle = "#f1c7a0"; x.beginPath(); x.arc(0, -17.5, 3.6, 0, Math.PI * 2); x.fill();
  if (!climb) { x.fillStyle = "#0b1a3f"; x.fillRect(f > 0 ? 1.2 : -2.2, -18.2, 1.1, 1.3); }
  x.fillStyle = "#ffd23f"; x.beginPath(); x.ellipse(0, -20, 5.2, 3.2, 0, Math.PI, 0); x.fill(); x.fillRect(-5.8, -20.2, 11.6, 1.6);
  x.fillStyle = "#b98c00"; x.fillRect(-5.8, -18.8, 11.6, 0.8);
  if (!climb) { x.fillStyle = "#fff7d6"; x.beginPath(); x.arc(3 * f, -21, 1.4, 0, Math.PI * 2); x.fill(); }
  x.restore();
  // אלומת פנס הראש
  if (!dead && !climb && isDark(g)) {
    const gr = x.createLinearGradient(P.x, 0, P.x + f * 60, 0); gr.addColorStop(0, "rgba(255,244,200,.18)"); gr.addColorStop(1, "rgba(255,244,200,0)");
    x.fillStyle = gr; x.beginPath(); x.moveTo(P.x + 3 * f, P.y - 21); x.lineTo(P.x + f * 60, P.y - 34); x.lineTo(P.x + f * 60, P.y - 4); x.fill();
  }
}

function enemy(x: CanvasRenderingContext2D, kind: string, px: number, py: number, t: number, dir: number, topY: number) {
  if (kind === "spider") { x.strokeStyle = "rgba(226,232,240,.7)"; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px, topY); x.lineTo(px, py - 6); x.stroke(); }
  x.save(); x.translate(px, py); x.scale(1.4, 1.4);
  if (kind === "beetle") {
    x.scale(dir, 1);
    x.strokeStyle = "#1f2937"; x.lineWidth = 1.4;
    for (const lx of [-5, 0, 5]) { const k = Math.sin(t * 16 + lx) * 1.5; x.beginPath(); x.moveTo(lx, 1); x.lineTo(lx - 2 + k, 6); x.stroke(); }
    const sh = x.createLinearGradient(0, -7, 0, 4); sh.addColorStop(0, "#4ade80"); sh.addColorStop(1, "#15803d");
    x.fillStyle = sh; x.beginPath(); x.ellipse(0, 0, 8, 6, 0, Math.PI, 0); x.fill(); x.fillRect(-8, 0, 16, 2);
    x.strokeStyle = "rgba(0,0,0,.35)"; x.beginPath(); x.moveTo(0, -6); x.lineTo(0, 1); x.stroke();
    x.fillStyle = "#14532d"; x.beginPath(); x.arc(8, -1, 3, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#fde047"; x.fillRect(9, -2.5, 1.5, 1.5);
  } else if (kind === "bat") {
    const w = Math.sin(t * 14) * 5;
    x.fillStyle = "#a5b4fc";
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(-8, -6 - w, -13, -1 + w * 0.4); x.quadraticCurveTo(-8, 0, -3, 3); x.fill();
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(8, -6 - w, 13, -1 + w * 0.4); x.quadraticCurveTo(8, 0, 3, 3); x.fill();
    x.fillStyle = "#6366f1"; x.beginPath(); x.ellipse(0, 1, 4, 5, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#f87171"; x.fillRect(-2.2, -0.5, 1.4, 1.4); x.fillRect(0.8, -0.5, 1.4, 1.4);
  } else {
    // עכביש על חוט
    x.strokeStyle = "#e2e8f0"; x.lineWidth = 1.1;
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const k = Math.sin(t * 10 + i) * 1.2; x.beginPath(); x.moveTo(0, i - 1); x.lineTo(s * 6, i * 2 - 4 + k); x.lineTo(s * 8, i * 3 + k); x.stroke(); }
    x.fillStyle = "#0f172a"; x.strokeStyle = "#cbd5e1"; x.lineWidth = 0.8; x.beginPath(); x.arc(0, 1, 4.6, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = "#b91c1c"; x.beginPath(); x.moveTo(0, -0.5); x.lineTo(1.6, 1.5); x.lineTo(0, 3.5); x.lineTo(-1.6, 1.5); x.fill();
    x.fillStyle = "#fca5a5"; x.fillRect(-2, -3, 1.2, 1.2); x.fillRect(0.8, -3, 1.2, 1.2);
  }
  x.restore();
}

function render(x: CanvasRenderingContext2D, g: Game, t: number) {
  const { c, r } = g.room, map = g.tiles[r * GRID_C + c];
  // פס עליון: מלאי, שם החדר ומפה
  const top = x.createLinearGradient(0, 0, 0, TOP); top.addColorStop(0, "#0b1a3f"); top.addColorStop(1, "#13306e");
  x.fillStyle = top; x.fillRect(0, 0, W, TOP);
  x.fillStyle = "rgba(255,210,63,.6)"; x.fillRect(0, TOP - 1.5, W, 1.5);
  // מפה קטנה (מימין)
  for (let rr = 0; rr < GRID_R; rr++) for (let cc = 0; cc < GRID_C; cc++) {
    const mx = W - 10 - (GRID_C - cc) * 13, my = 5 + rr * 10, here = cc === c && rr === r, seen = g.visited[rr * GRID_C + cc];
    x.fillStyle = here ? "#ffd23f" : seen ? "#7aa2f7" : "rgba(255,255,255,.14)";
    x.beginPath(); x.roundRect(mx, my, 11, 8, 2); x.fill();
    if (floorOf(g).rooms[rr][cc].map.some((row) => row.includes("G")) && !here) { x.fillStyle = "rgba(255,210,63,.8)"; x.beginPath(); x.arc(mx + 5.5, my + 4, 1.6, 0, Math.PI * 2); x.fill(); }
  }
  // שם החדר
  x.fillStyle = "#e2e8f0"; x.font = "700 12px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(roomAt(g)!.name, W / 2 - 18, TOP / 2);
  // מלאי (משמאל)
  let ix = 14;
  for (const k of g.keys) { keyIcon(x, ix + 4, TOP / 2, KEY_COL[k], 1.05); ix += 22; }
  if (g.torch) { torchIcon(x, ix + 2, TOP / 2 + 3, t, 1); ix += 18; }
  if (g.sword) { swordIcon(x, ix + 4, TOP / 2 + 1, 0.95); ix += 20; }

  x.save(); x.translate(0, TOP);
  x.beginPath(); x.rect(0, 0, W, H - TOP); x.clip();
  x.drawImage(staticRoom(g), 0, 0, W, H - TOP);

  // לבה, קוצים, לייזרים, חפצים
  const lon = laserOn(g);
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const ch = map[row][col], X = col * T, Y = row * T;
    if (ch === "~") {
      const surf = tileAt(g, col, row - 1) !== "~";
      const lg = x.createLinearGradient(0, Y, 0, Y + T); lg.addColorStop(0, "#fbbf24"); lg.addColorStop(0.35, "#f97316"); lg.addColorStop(1, "#9a1d0b");
      x.fillStyle = lg; x.fillRect(X, Y + (surf ? 4 : 0), T, T - (surf ? 4 : 0));
      if (surf) {
        x.fillStyle = "#fde68a"; for (let i = 0; i < 4; i++) { const wy = Math.sin(t * 3 + col * 1.3 + i) * 1.5; x.fillRect(X + i * 5, Y + 3 + wy, 5, 2); }
        x.fillStyle = "rgba(251,146,60,.18)"; x.fillRect(X, Y - 18, T, 22);
        if (hash(col, Math.floor(t * 1.5)) > 0.85) { x.fillStyle = "rgba(253,224,71,.8)"; x.beginPath(); x.arc(X + 10, Y + 2 - ((t * 1.5) % 1) * 10, 1.6, 0, Math.PI * 2); x.fill(); }
      }
    } else if (ch === "^") {
      x.fillStyle = "#eef2f8";
      for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(X + i * 5, Y + T); x.lineTo(X + i * 5 + 2.5, Y + 6); x.lineTo(X + i * 5 + 5, Y + T); x.fill(); }
      x.fillStyle = "#ff3b4f"; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(X + i * 5 + 1.4, Y + 9); x.lineTo(X + i * 5 + 2.5, Y + 6); x.lineTo(X + i * 5 + 3.6, Y + 9); x.fill(); }
      x.fillStyle = "#64748b"; for (let i = 0; i < 4; i++) x.fillRect(X + i * 5 + 2, Y + 14, 1, 6);
    } else if (ch === "L") {
      x.fillStyle = "#334155"; x.beginPath(); x.roundRect(X + 3, Y + 4, 14, 12, 3); x.fill();
      x.fillStyle = lon ? "#f43f5e" : "#7f1d1d"; x.beginPath(); x.arc(X + 10, Y + 13, 2.6, 0, Math.PI * 2); x.fill();
    } else if (ch === "<" || ch === ">") {
      // חגורה נעה: מסילה מתכתית עם חיצים שזזים בכיוון הדחיפה
      x.fillStyle = "#3b4a63"; x.fillRect(X, Y, T, T);
      x.fillStyle = "#64748b"; x.fillRect(X, Y, T, 5);
      x.fillStyle = "#0f172a"; x.fillRect(X, Y + 5, T, 1.5);
      const d = ch === ">" ? 1 : -1, off = ((t * 50 * d) % 10 + 10) % 10;
      x.save(); x.beginPath(); x.rect(X, Y, T, 5); x.clip();
      x.strokeStyle = "#7dd3fc"; x.lineWidth = 1.4;
      for (let k = -1; k < 3; k++) { const ax = X + k * 10 + off; x.beginPath(); x.moveTo(ax - 2 * d, Y + 0.5); x.lineTo(ax + 1.5 * d, Y + 2.5); x.lineTo(ax - 2 * d, Y + 4.5); x.stroke(); }
      x.restore();
      x.fillStyle = "#1e293b"; for (const gx of [4, 16]) { x.beginPath(); x.arc(X + gx, Y + 12, 3, 0, Math.PI * 2); x.fill(); }
    } else if (ch === "$") gem(x, X + 10, Y + 10, t);
    else if (ch === "y" || ch === "b" || ch === "r") { const b = Math.sin(t * 3 + col) * 1.5; x.fillStyle = `${KEY_COL[ch]}33`; x.beginPath(); x.arc(X + 10, Y + 10 + b, 10, 0, Math.PI * 2); x.fill(); keyIcon(x, X + 9, Y + 10 + b, KEY_COL[ch], 1.2); }
    else if (ch === "T") torchIcon(x, X + 10, Y + 10, t, 1.3);
    else if (ch === "S") { const b = Math.sin(t * 3) * 1.5; swordIcon(x, X + 10, Y + 10 + b, 1.2); }
    else if (ch === "+") { const b = 1 + Math.sin(t * 5) * 0.08; heartIcon(x, X + 10, Y + 10, 1.25 * b); }
    else if (ch === "G") chalice(x, X + 10, Y + 18, t);
  }
  if (!lon) for (const [col, row] of laserCells(g)) { // כבוי — קו מקווקו עמום שמראה איפה הקרן תידלק
    x.fillStyle = "rgba(255,59,79,.28)"; if (row % 2 === 0) x.fillRect(col * T + T / 2 - 0.75, row * T + 2, 1.5, T - 4);
  }
  if (lon) for (const [col, row] of laserCells(g)) {
    const X = col * T + T / 2, Y = row * T;
    const fl = 0.75 + Math.sin(t * 40 + row) * 0.25;
    x.fillStyle = `rgba(244,63,94,${0.22 * fl})`; x.fillRect(X - 5, Y, 10, T);
    x.fillStyle = `rgba(251,113,133,${0.9 * fl})`; x.fillRect(X - 1.6, Y, 3.2, T);
    x.fillStyle = "rgba(255,241,242,.9)"; x.fillRect(X - 0.5, Y, 1, T);
  }
  // רצפה שנשברה — גרגרים נופלים
  for (const [k, v] of Object.entries(g.crumble)) {
    const [ri, col, row] = k.split(":").map(Number);
    if (ri !== r * GRID_C + c || v >= 0) continue;
    const age = 3.5 + v; if (age > 0.6) continue;
    x.fillStyle = "#8a7558";
    for (let i = 0; i < 5; i++) x.fillRect(col * T + 2 + i * 4, row * T + age * 80 * (0.6 + hash(i, col) * 0.6), 2.5, 2.5);
  }

  // אויבים
  for (const e of g.enemies[r * GRID_C + c]) {
    if (e.dead) continue;
    const p = enemyPos(e, g.t);
    enemy(x, e.kind, p.x, p.y, g.t, e.dir, e.a * T);
  }
  hero(x, g, t);

  // חושך: אלומת אור סביב החוקר
  if (isDark(g)) {
    const P = g.player, rad = g.torch ? 160 : 78;
    const dg = x.createRadialGradient(P.x, P.y - PH / 2, rad * 0.35, P.x, P.y - PH / 2, rad);
    dg.addColorStop(0, "rgba(3,7,20,0)"); dg.addColorStop(1, "rgba(3,7,20,.88)");
    x.fillStyle = dg; x.fillRect(0, 0, W, H - TOP);
    if (g.torch) { x.fillStyle = "rgba(255,170,60,.06)"; x.beginPath(); x.arc(P.x, P.y - PH / 2, rad * 0.5, 0, Math.PI * 2); x.fill(); }
    // לייזרים וסכנות זוהרות נראות גם בחושך
    if (lon) for (const [col, row] of laserCells(g)) { x.fillStyle = "rgba(251,113,133,.5)"; x.fillRect(col * T + T / 2 - 1, row * T, 2, T); }
  }

  // ניקוד קופץ
  x.textAlign = "center"; x.font = "800 12px system-ui, sans-serif";
  for (const p of g.pops) {
    const k = 1 - (p.until - g.t);
    x.direction = /^[+\d]/.test(p.text) ? "ltr" : "rtl";
    x.fillStyle = `rgba(255,226,122,${1 - k})`; x.strokeStyle = `rgba(11,26,63,${0.8 * (1 - k)})`; x.lineWidth = 3;
    x.strokeText(p.text, p.x, p.y - k * 18); x.fillText(p.text, p.x, p.y - k * 18);
  }
  x.direction = "rtl";
  // כרזה
  if (g.banner) {
    const left = g.banner.until - g.t, a = Math.min(1, left * 2, 1);
    x.globalAlpha = a;
    x.fillStyle = "rgba(11,26,63,.78)"; x.beginPath(); x.roundRect(W / 2 - 110, 92, 220, 40, 14); x.fill();
    x.strokeStyle = "rgba(255,210,63,.7)"; x.lineWidth = 1.5; x.stroke();
    x.fillStyle = "#ffd23f"; x.font = "900 19px system-ui, sans-serif"; x.textBaseline = "middle"; x.fillText(g.banner.text, W / 2, 112);
    x.globalAlpha = 1;
  }
  x.restore();
}

const lifeIcon = (
  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
    <path d="M4 14a8 8 0 0 1 16 0z" fill="#ffd23f" /><rect x="3" y="13.2" width="18" height="2.4" rx="1" fill="#b98c00" /><circle cx="15" cy="10" r="2" fill="#fff7d6" />
  </svg>
);

const keys = new Set<string>();
function syncKeys(g: Game) {
  const x = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
  const y = (keys.has("ArrowDown") ? 1 : 0) - (keys.has("ArrowUp") ? 1 : 0);
  setInput(g, x, y);
}

const adapter: RaceAdapter<Game> = {
  id: "gold-cave", title: "מערת הזהב", W, H,
  intro: "חקרו 12 חדרים מחוברים: אספו מפתחות לדלתות באותו צבע, טפסו בסולמות ובחבלים, היזהרו מלייזרים, מלבה ומנפילה גבוהה — ומצאו את גביע הזהב. ג׳ויסטיק משמאל, קפיצה מימין · במקלדת: חיצים ורווח.",
  newGame: () => newGame(),
  step: (g, dt) => step(g, dt),
  render,
  serialize, deserialize,
  isOver: (g) => g.over,
  hud: (g) => ({ score: g.score, level: String(g.level), levelLabel: "קומה", lives: g.lives }),
  sound: (s, e) => {
    if (e === "jump") s.overtake();
    else if (e === "gem") s.coin();
    else if (e === "key") s.ready();
    else if (e === "door") s.lap();
    else if (e === "item" || e === "heart") s.heart();
    else if (e === "die") s.crash();
    else if (e === "over") s.over();
    else if (e === "crumble") s.bump();
    else if (e === "kill") s.near(3);
    else if (e === "treasure") s.finish(1);
    else if (e === "respawn") s.count();
  },
  engine: () => ({ k: 0, on: false }),
  padDown: () => {}, padMove: () => {}, padUp: () => {},
  keyDown: (g, k) => {
    if (k === " " || k === "x" || k === "X" || k === "ז") { pressJump(g); return true; }
    if (k.startsWith("Arrow")) { keys.add(k); syncKeys(g); return true; }
    return false;
  },
  keyUp: (g, k) => { if (keys.delete(k)) syncKeys(g); },
  padLabel: "ג'ויסטיק וכפתור קפיצה",
  lifeIcon,
  controls: "platform",
  stick: (g, x, y) => setInput(g, x, y),
  jump: (g) => pressJump(g),
};

export function GoldCave() {
  return <RaceFrame a={adapter} />;
}

export { ROOMS };
