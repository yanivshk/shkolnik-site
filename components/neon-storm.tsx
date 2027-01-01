"use client";

import { RaceFrame, type RaceAdapter } from "@/components/race-frame";
import { burst, glow, hash, neonStroke } from "@/components/glow";
import { H, PLAYER_Y, W, deserialize, movePlayerBy, multiplier, newGame, serialize, setFiring, step, type Enemy, type Game } from "@/lib/neon-game";

/**
 * "סערת ניאון" — מסך המשחק: עיר ניאון לילית בשתי שכבות פרלקסה, חללית דלתא עם להבת מנוע,
 * אויבים גאומטריים זוהרים, קרן לייזר, מגן משושה, פיצוצי חלקיקים ובוס "ליבה" עם שריון מסתובב.
 */

const COL = { cyan: "rgba(34,211,238,1)", pink: "rgba(244,114,182,1)", gold: "rgba(255,210,63,1)", lime: "rgba(163,230,53,1)", orange: "rgba(251,146,60,1)", white: "rgba(255,255,255,1)" };
const FX_COL = [COL.pink, COL.lime, COL.gold];

/* ---------- רקע: עיר ניאון מצוירת פעם אחת, נגללת ---------- */
let city: { far: HTMLCanvasElement; near: HTMLCanvasElement } | null = null;
function buildCity() {
  const mk = (seed: number, near: boolean) => {
    const c = document.createElement("canvas"); c.width = W * 2; c.height = 1200 * 2;
    const x = c.getContext("2d")!; x.scale(2, 2);
    // רחובות
    x.strokeStyle = near ? "rgba(34,211,238,.10)" : "rgba(80,120,220,.10)"; x.lineWidth = near ? 1.2 : 1;
    for (let gx = 0; gx <= W; gx += near ? 100 : 50) { x.beginPath(); x.moveTo(gx + 0.5, 0); x.lineTo(gx + 0.5, 1200); x.stroke(); }
    for (let gy = 0; gy <= 1200; gy += near ? 120 : 60) { x.beginPath(); x.moveTo(0, gy + 0.5); x.lineTo(W, gy + 0.5); x.stroke(); }
    // מבנים: גגות עם קווי מתאר זוהרים וחלונות
    const n = near ? 18 : 60;
    for (let i = 0; i < n; i++) {
      const w = (near ? 34 : 18) + hash(i, seed) * (near ? 46 : 26), h = (near ? 34 : 18) + hash(i + 3, seed) * (near ? 60 : 30);
      const bx = hash(i + 9, seed) * (W - w), by = hash(i + 17, seed) * (1200 - h);
      const bf = x.createLinearGradient(bx, by, bx + w, by + h); bf.addColorStop(0, near ? "rgba(16,34,84,.95)" : "rgba(12,26,64,.55)"); bf.addColorStop(1, near ? "rgba(5,11,30,.95)" : "rgba(6,14,36,.55)");
      x.fillStyle = bf; x.fillRect(bx, by, w, h);
      x.strokeStyle = near ? (i % 4 === 0 ? "rgba(244,114,182,.4)" : "rgba(34,211,238,.28)") : "rgba(90,140,230,.16)";
      x.lineWidth = 1; x.strokeRect(bx + 0.5, by + 0.5, w - 1, h - 1);
      if (near) { x.save(); x.shadowBlur = 6; for (let k = 0; k < 4; k++) { const c = hash(i, k) > 0.5 ? "rgba(255,210,63,.55)" : "rgba(125,211,252,.5)"; x.shadowColor = c; x.fillStyle = c; x.fillRect(bx + 4 + hash(k, i) * (w - 8), by + 4 + hash(k + 2, i) * (h - 8), 2.5, 2.5); } x.restore(); }
      if (near && i % 3 === 1) { const gl = x.createLinearGradient(bx, 0, bx + w, 0); gl.addColorStop(0, "rgba(34,211,238,0)"); gl.addColorStop(0.5, i % 2 ? "rgba(244,114,182,.75)" : "rgba(34,211,238,.75)"); gl.addColorStop(1, "rgba(34,211,238,0)"); x.fillStyle = gl; x.fillRect(bx + 3, by + 3, w - 6, 1.5); }
      if (near && i % 5 === 0) { x.fillStyle = "rgba(34,211,238,.35)"; x.beginPath(); x.arc(bx + w / 2, by + h / 2, 3, 0, Math.PI * 2); x.fill(); } // אורות גג
    }
    return c;
  };
  city = { far: mk(3, false), near: mk(11, true) };
}

function drawBg(x: CanvasRenderingContext2D, g: Game, t: number) {
  if (!city) buildCity();
  const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#040a1c"); bg.addColorStop(1, "#0a1838");
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const lay = (c: HTMLCanvasElement, speed: number) => { const off = (g.scroll * speed) % 1200; x.drawImage(c, 0, off - 1200, W, 1200); x.drawImage(c, 0, off, W, 1200); };
  lay(city!.far, 0.45); lay(city!.near, 1);
  // פסי אור נעים ברחובות (תנועה)
  x.globalCompositeOperation = "lighter";
  for (let i = 0; i < 7; i++) {
    const lane = 50 + (i % 4) * 100, y = ((t * (90 + i * 23) + i * 157) % (H + 80)) - 40;
    x.fillStyle = i % 2 ? "rgba(255,210,63,.5)" : "rgba(244,114,182,.5)"; x.fillRect(lane - 1, y, 2, 16);
  }
  x.globalCompositeOperation = "source-over";
  // ערפל עומק בתחתית ובראש
  const v = x.createLinearGradient(0, 0, 0, H); v.addColorStop(0, "rgba(4,10,28,.75)"); v.addColorStop(0.18, "rgba(4,10,28,0)"); v.addColorStop(0.85, "rgba(4,10,28,0)"); v.addColorStop(1, "rgba(4,10,28,.6)");
  x.fillStyle = v; x.fillRect(0, 0, W, H);
}

function poly(x: CanvasRenderingContext2D, n: number, r: number, rot = 0) { x.beginPath(); for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; x[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); }

function drawEnemy(x: CanvasRenderingContext2D, e: Enemy, g: Game, t: number) {
  const flash = e.hitT > 0;
  x.save(); x.translate(e.x, e.y);
  if (e.kind === "drone") {
    glow(x, 0, 0, 26, COL.pink, 0.55);
    poly(x, 6, 12, t * 1.5); x.fillStyle = "rgba(60,10,40,.75)"; x.fill(); neonStroke(x, COL.pink, flash ? "#fff" : "#fbcfe8", 1.6);
    x.fillStyle = flash ? "#fff" : "#f472b6"; x.beginPath(); x.arc(0, 0, 3.5 + Math.sin(t * 8 + e.id) * 1, 0, Math.PI * 2); x.fill();
  } else if (e.kind === "dart") {
    glow(x, 0, -8, 18, COL.orange, 0.7);
    x.beginPath(); x.moveTo(0, 13); x.lineTo(10, -9); x.lineTo(0, -4); x.lineTo(-10, -9); x.closePath();
    x.fillStyle = "rgba(60,25,5,.8)"; x.fill(); neonStroke(x, COL.orange, flash ? "#fff" : "#fed7aa", 1.6);
  } else if (e.kind === "turret") {
    glow(x, 0, 0, 30, COL.gold, 0.45);
    x.fillStyle = "rgba(40,30,5,.85)"; x.fillRect(-13, -13, 26, 26);
    x.beginPath(); x.rect(-13, -13, 26, 26); neonStroke(x, COL.gold, flash ? "#fff" : "#fef3c7", 1.5);
    x.beginPath(); x.arc(0, 0, 18, t * 2, t * 2 + Math.PI * 1.3); neonStroke(x, COL.gold, "#fde68a", 1.2);
    const a = Math.atan2(PLAYER_Y - e.y, g.player.x - e.x);
    x.rotate(a); x.fillStyle = "#fde68a"; x.fillRect(4, -2, 14, 4);
  } else if (e.kind === "splitter" || e.kind === "mini") {
    const r = e.kind === "mini" ? 8 : 15;
    glow(x, 0, 0, r * 1.9, COL.lime, 0.5);
    poly(x, 4, r, t * 2 + e.id); x.fillStyle = "rgba(25,45,5,.8)"; x.fill(); neonStroke(x, COL.lime, flash ? "#fff" : "#ecfccb", 1.5);
    if (e.kind === "splitter") { x.beginPath(); x.moveTo(-r * 0.7, 0); x.lineTo(r * 0.7, 0); neonStroke(x, COL.lime, "#d9f99d", 1); }
  } else if (e.kind === "pod") {
    glow(x, 0, 0, 30, COL.gold, 0.6);
    x.fillStyle = "rgba(40,30,5,.9)"; x.beginPath(); x.arc(0, 0, 14, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(0, 0, 14, 0, Math.PI * 2); neonStroke(x, COL.gold, flash ? "#fff" : "#fef3c7", 1.8);
    x.beginPath(); x.arc(0, 0, 7, t * 4, t * 4 + Math.PI); neonStroke(x, COL.gold, "#fde68a", 1.4);
  } else if (e.kind === "seeker") {
    // צייד: עין אדומה; בזמן נעילה — קו סימון אל השחקן, ואז צלילה
    const red = "rgba(248,113,113,1)";
    if (!e.a) { x.save(); x.globalAlpha = Math.min(1, 0.3 + e.t / 1.2) * (0.6 + Math.sin(t * 20) * 0.3); x.strokeStyle = "rgba(252,165,165,1)"; x.setLineDash([5, 6]); x.lineWidth = 1.8; x.beginPath(); x.moveTo(0, 14); x.lineTo(0, PLAYER_Y - e.y); x.stroke(); x.restore(); }
    else { x.globalCompositeOperation = "lighter"; const tr = x.createLinearGradient(0, -50, 0, 0); tr.addColorStop(0, "rgba(248,113,113,0)"); tr.addColorStop(1, "rgba(248,113,113,.7)"); x.fillStyle = tr; x.fillRect(-5, -50, 10, 50); x.globalCompositeOperation = "source-over"; }
    glow(x, 0, 0, 24, red, 0.7);
    x.beginPath(); x.moveTo(0, 15); x.lineTo(12, -4); x.lineTo(6, -12); x.lineTo(-6, -12); x.lineTo(-12, -4); x.closePath();
    x.fillStyle = "rgba(60,8,12,.88)"; x.fill(); neonStroke(x, red, flash ? "#fff" : "#fecaca", 1.6);
    x.fillStyle = flash ? "#fff" : "#fee2e2"; x.beginPath(); x.arc(0, 0, 3 + (e.a ? 1.5 : Math.sin(t * 14)), 0, Math.PI * 2); x.fill();
  } else if (e.kind === "mine") {
    // מוקש: מסתובב ומהבהב — פיצוץ מפזר 8 כדורים
    const blink = Math.sin(t * 9 + e.id) > 0.3;
    glow(x, 0, 0, 26, COL.orange, blink ? 0.8 : 0.35);
    x.rotate(t * 1.6 + e.id);
    x.beginPath();
    for (let i = 0; i < 16; i++) { const r = i % 2 ? 9 : 15, a = (i / 16) * Math.PI * 2; x[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    x.closePath(); x.fillStyle = "rgba(55,20,4,.9)"; x.fill(); neonStroke(x, COL.orange, flash ? "#fff" : "#fed7aa", 1.4);
    x.fillStyle = blink ? "#fff7ed" : "#fb923c"; x.beginPath(); x.arc(0, 0, 4, 0, Math.PI * 2); x.fill();
  } else if (e.kind === "boss") {
    const shielded = g.enemies.some((q) => q.kind === "pod" && !q.dead);
    glow(x, 0, 0, 110, g.rage ? "rgba(248,113,113,1)" : COL.pink, g.rage ? 0.5 + Math.sin(t * 10) * 0.15 : 0.35);
    // שריון מסתובב (מהר יותר כשהוא משתולל)
    for (let i = 0; i < 8; i++) {
      const a = t * (g.rage ? 2.2 : 0.8) + (i / 8) * Math.PI * 2;
      x.save(); x.rotate(a); x.beginPath(); x.moveTo(36, -9); x.lineTo(52, -6); x.lineTo(52, 6); x.lineTo(36, 9); x.closePath();
      x.fillStyle = "rgba(10,30,60,.9)"; x.fill(); neonStroke(x, COL.cyan, "#cffafe", 1.4); x.restore();
    }
    poly(x, 8, 34, -t * 0.5); x.fillStyle = "rgba(30,8,35,.92)"; x.fill(); neonStroke(x, COL.pink, flash ? "#fff" : "#fbcfe8", 2);
    const pulse = 0.6 + Math.sin(t * 6) * 0.4;
    glow(x, 0, 0, 30, COL.pink, pulse);
    x.fillStyle = flash ? "#fff" : "#fdf2f8"; x.beginPath(); x.arc(0, 0, 9, 0, Math.PI * 2); x.fill();
    if (shielded) { x.beginPath(); x.arc(0, 0, 58, 0, Math.PI * 2); x.globalAlpha = 0.5 + Math.sin(t * 5) * 0.2; neonStroke(x, COL.cyan, "rgba(207,250,254,.8)", 1.2); x.globalAlpha = 1; }
  }
  x.restore();
}

function drawShip(x: CanvasRenderingContext2D, g: Game, t: number) {
  const p = g.player;
  if (g.state === "dead" || g.state === "over") return;
  if (p.invuln > 0 && Math.floor(t * 14) % 2) return;
  x.save(); x.translate(p.x, PLAYER_Y);
  // להבות מנוע
  const fl = 14 + Math.sin(t * 40) * 4 + (g.firing ? 4 : 0);
  glow(x, -7, 16, 12, COL.cyan, 0.9); glow(x, 7, 16, 12, COL.cyan, 0.9);
  x.globalCompositeOperation = "lighter";
  for (const sx of [-7, 7]) { const gr = x.createLinearGradient(0, 10, 0, 10 + fl); gr.addColorStop(0, "rgba(207,250,254,1)"); gr.addColorStop(0.4, "rgba(34,211,238,.9)"); gr.addColorStop(1, "rgba(34,211,238,0)"); x.fillStyle = gr; x.beginPath(); x.moveTo(sx - 3.5, 10); x.lineTo(sx + 3.5, 10); x.lineTo(sx, 10 + fl); x.fill(); }
  x.globalCompositeOperation = "source-over";
  x.scale(1 - Math.abs(p.tilt) * 0.22, 1); x.rotate(p.tilt * 0.12);
  // גוף דלתא
  x.beginPath(); x.moveTo(0, -22); x.lineTo(7, -6); x.lineTo(20, 10); x.lineTo(8, 8); x.lineTo(5, 13); x.lineTo(-5, 13); x.lineTo(-8, 8); x.lineTo(-20, 10); x.lineTo(-7, -6); x.closePath();
  const body = x.createLinearGradient(-20, 0, 20, 0); body.addColorStop(0, "#0e2a5c"); body.addColorStop(0.5, "#1d4aa8"); body.addColorStop(1, "#0e2a5c");
  x.fillStyle = body; x.fill(); neonStroke(x, COL.cyan, "#cffafe", 1.4);
  x.beginPath(); x.moveTo(0, -14); x.lineTo(3.5, -3); x.lineTo(-3.5, -3); x.closePath(); x.fillStyle = "#ffd23f"; x.fill(); // תא טייס
  glow(x, 0, -8, 9, COL.gold, 0.6);
  x.restore();
  if (p.shield) { x.save(); x.translate(p.x, PLAYER_Y); poly(x, 6, 28, t); x.globalAlpha = 0.75 + Math.sin(t * 6) * 0.2; neonStroke(x, COL.cyan, "rgba(207,250,254,.9)", 1.3); x.globalAlpha = 1; glow(x, 0, 0, 34, "rgba(34,211,238,.6)", 0.35); x.restore(); }
  // קרן לייזר
  if (p.laser > 0 && g.firing) {
    const w = 7 + Math.sin(t * 50) * 2;
    x.globalCompositeOperation = "lighter";
    const lg = x.createLinearGradient(p.x - 16, 0, p.x + 16, 0); lg.addColorStop(0, "rgba(244,114,182,0)"); lg.addColorStop(0.5, "rgba(244,114,182,.55)"); lg.addColorStop(1, "rgba(244,114,182,0)");
    x.fillStyle = lg; x.fillRect(p.x - 16, 0, 32, PLAYER_Y - 18);
    x.fillStyle = "rgba(255,255,255,.95)"; x.fillRect(p.x - w / 4, 0, w / 2, PLAYER_Y - 18);
    x.globalCompositeOperation = "source-over";
  }
}

function render(x: CanvasRenderingContext2D, g: Game, t: number) {
  // רעידה קצרה בפיצוץ גדול
  const big = g.fx.find((f) => f.kind === "big" && g.t - f.t < 0.35);
  x.save();
  if (big) { const k = 1 - (g.t - big.t) / 0.35; x.translate((hash(t * 60) - 0.5) * 8 * k, (hash(t * 70, 3) - 0.5) * 8 * k); }
  drawBg(x, g, t);

  // שדרוגים
  for (const u of g.pickups) {
    const c = u.kind === "P" ? COL.gold : u.kind === "S" ? COL.cyan : COL.pink;
    x.save(); x.translate(u.x, u.y);
    glow(x, 0, 0, 26, c, 0.6 + Math.sin(u.t * 6) * 0.2);
    poly(x, 6, 12, u.t * 2); x.fillStyle = "rgba(5,12,30,.85)"; x.fill(); neonStroke(x, c, "#fff", 1.4);
    x.fillStyle = "#fff"; x.font = "900 12px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(u.kind === "P" ? "P" : u.kind === "S" ? "S" : "L", 0, 1);
    x.restore();
  }
  for (const e of g.enemies) drawEnemy(x, e, g, t);

  // יריות השחקן
  x.globalCompositeOperation = "lighter";
  for (const s of g.shots) { x.lineCap = "round"; x.strokeStyle = "rgba(255,210,63,.55)"; x.lineWidth = 7; x.beginPath(); x.moveTo(s.x, s.y); x.lineTo(s.x - s.vx * 0.026, s.y - s.vy * 0.026); x.stroke(); x.strokeStyle = "#fffbeb"; x.lineWidth = 2.6; x.stroke(); }
  x.lineCap = "butt";
  for (const s of g.shots) glow(x, s.x, s.y, 9, COL.gold, 0.55);
  x.globalCompositeOperation = "source-over";
  drawShip(x, g, t);
  // כדורי אויב
  for (const b of g.ebullets) { glow(x, b.x, b.y, b.r * 3.2, COL.pink, 0.8); x.fillStyle = "#fff"; x.beginPath(); x.arc(b.x, b.y, b.r * 0.55, 0, Math.PI * 2); x.fill(); }
  // פיצוצים
  for (const f of g.fx) {
    const age = g.t - f.t;
    if (f.kind === "spark") glow(x, f.x, f.y, 10 * (1 - age * 3), COL.cyan, Math.max(0, 1 - age * 4));
    else if (f.kind === "pick") glow(x, f.x, f.y, 40 * (0.5 + age), COL.gold, Math.max(0, 1 - age * 2));
    else burst(x, f.x, f.y, age, FX_COL[f.color] ?? COL.pink, f.kind === "big", f.kind === "big" ? 1.2 : 1);
  }
  x.restore();

  // בוס: פס חיים
  const boss = g.enemies.find((e) => e.kind === "boss" && !e.dead);
  if (boss && boss.y > 0) {
    x.fillStyle = "rgba(4,10,28,.7)"; x.fillRect(40, 10, W - 80, 8);
    const gr = x.createLinearGradient(40, 0, W - 40, 0); gr.addColorStop(0, "#f472b6"); gr.addColorStop(1, "#ffd23f");
    x.fillStyle = gr; x.fillRect(40, 10, (W - 80) * Math.max(0, boss.hp / boss.max), 8);
  }
  // HUD: עוצמת נשק, מכפיל
  for (let i = 0; i < 4; i++) { x.fillStyle = i < g.player.power ? "#22d3ee" : "rgba(34,211,238,.18)"; x.fillRect(12 + i * 11, H - 16, 8, 6); }
  if (g.player.laser > 0) { x.fillStyle = "rgba(244,114,182,.9)"; x.fillRect(12, H - 24, 41 * (g.player.laser / 6), 3); }
  const m = multiplier(g);
  if (m > 1) { x.fillStyle = "#ffd23f"; x.font = "900 18px system-ui"; x.textAlign = "right"; x.direction = "ltr"; x.fillText(`x${m}`, W - 12, H - 12); x.direction = "rtl"; }
  // כרזה
  if (g.banner) {
    const a = Math.min(1, (g.banner.until - g.t) * 2);
    x.globalAlpha = a; x.fillStyle = "rgba(4,10,28,.7)"; x.fillRect(0, H / 2 - 34, W, 56);
    x.fillStyle = "#ffd23f"; x.font = "900 24px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(g.banner.text, W / 2, H / 2 - 6);
    x.globalAlpha = 1; x.textBaseline = "alphabetic";
  }
}

const lifeIcon = <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden><path d="M12 2l3 7 7 6-7-1-1 4h-4l-1-4-7 1 7-6z" fill="#22d3ee" /><path d="M12 6l1.5 4h-3z" fill="#ffd23f" /></svg>;

const adapter: RaceAdapter<Game> = {
  id: "neon-storm", title: "סערת ניאון", W, H,
  intro: "גלים של אויבים מעל עיר ניאון. גררו ימינה ושמאלה כדי לזוז — כל עוד האצבע על המסך החללית יורה. אספו P לנשק חזק יותר, S למגן ו-L ללייזר, שרשרו פגיעות למכפיל, ציידים אדומים ננעלים עליכם וצוללים — זוזו מהקו, ומוקשים מתפוצצים לכל הכיוונים. בכל שלב שלישי — ליבת אויב, ושלב בלי אף פגיעה מזכה בבונוס. במקלדת: חיצים ורווח.",
  newGame, step: (g, dt) => step(g, dt), render, serialize, deserialize,
  isOver: (g) => g.state === "over",
  hud: (g) => ({ score: g.score, level: String(g.stage), levelLabel: "שלב", lives: g.lives }),
  sound: (s, e) => {
    if (e === "shot") s.pew(); else if (e === "laser") s.pew(0.6); else if (e === "boom") s.boom(); else if (e === "bigboom" || e === "die") s.boom(true);
    else if (e === "power") s.power(); else if (e === "shield") s.heart(); else if (e === "shieldhit") s.shieldHit(); else if (e === "boss" || e === "rage") s.warn(); else if (e === "lock") s.near(2); else if (e === "flawless") { s.stage(); s.chain(12); }
    else if (e === "stage" || e === "bosskill") s.stage(); else if (e === "over") s.over(); else if (e === "chain") s.chain(5); else if (e === "life") s.heart();
  },
  engine: () => ({ k: 0, on: false }),
  padDown: (g) => setFiring(g, true),
  padMove: (g, dx) => movePlayerBy(g, dx * 1.35),
  padUp: (g) => setFiring(g, false),
  keyDown: (g, k) => {
    if (k === " ") { setFiring(g, true); return true; }
    if (k === "ArrowLeft") { g.keys.l = true; return true; }
    if (k === "ArrowRight") { g.keys.r = true; return true; }
    return false;
  },
  keyUp: (g, k) => { if (k === " ") setFiring(g, false); if (k === "ArrowLeft") g.keys.l = false; if (k === "ArrowRight") g.keys.r = false; },
  padLabel: "משטח שליטה — גררו ימינה ושמאלה; אצבע על המסך יורה",
  lifeIcon,
};

export function NeonStorm() { return <RaceFrame a={adapter} />; }
