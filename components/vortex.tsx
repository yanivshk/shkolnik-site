"use client";

import { RaceFrame, type RaceAdapter } from "@/components/race-frame";
import { burst, glow, hash, neonStroke } from "@/components/glow";
import { CX, CY, H, R, SEGMENTS, W, deserialize, movePlayerBy, multiplier, newGame, phased, proj, serialize, setFiring, step, toXY, type Enemy, type Game } from "@/lib/vortex-game";

/**
 * "מערבולת" — מסך המשחק: מנהרה הולוגרפית שמסתובבת לעומק אל ליבה זוהרת. האויבים מוקרנים בפרספקטיבה,
 * החללית רוכבת על שפת המנהרה ויורה פנימה; בכל שלב רביעי — ליבה משוריינת במגן מסתובב עם פתחים.
 */

const TAU = Math.PI * 2;
const C = { cyan: "rgba(34,211,238,1)", violet: "rgba(129,140,248,1)", pink: "rgba(244,114,182,1)", gold: "rgba(255,210,63,1)", lime: "rgba(163,230,53,1)", orange: "rgba(251,146,60,1)" };
const FX_COL = [C.cyan, C.gold, C.pink, C.lime];
/** המנהרה מוצגת כאליפסה שממלאת את גובה המסך (המנוע עובד בזוויות בלבד) */
const SY = 1.28;
const at = (a: number, r: number) => ({ x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r * SY });
const XY = (a: number, z: number) => { const p = toXY(a, z); return { x: p.x, y: CY + (p.y - CY) * SY, s: Math.max(0.55, p.s) }; };
const ring = (x: CanvasRenderingContext2D, r: number, a0 = 0, a1 = TAU, ccw = false) => x.ellipse(CX, CY, r, r * SY, 0, a0, a1, ccw);

function tunnel(x: CanvasRenderingContext2D, g: Game, t: number) {
  const bg = x.createRadialGradient(CX, CY, 0, CX, CY, H * 0.75);
  bg.addColorStop(0, "#0c1a44"); bg.addColorStop(0.5, "#060d26"); bg.addColorStop(1, "#02050f");
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const warp = g.state === "warp";
  // ערפילית עדינה סביב המנהרה
  glow(x, CX - 120, CY - 200, 190, "rgba(99,102,241,.5)", 0.35);
  glow(x, CX + 130, CY + 210, 200, "rgba(236,72,153,.45)", 0.28);
  glow(x, CX, CY, 330, "rgba(34,211,238,.35)", 0.18);
  // כוכבים שנמתחים החוצה
  x.globalCompositeOperation = "lighter";
  for (let i = 0; i < 70; i++) {
    const a = hash(i, 1) * TAU, sp = 0.3 + hash(i, 2) * 0.7;
    const k = ((g.flight * sp * 0.35 + hash(i, 3)) % 1);
    const r0 = 14 + k * k * 380, len = (warp ? 40 : 6) * k * k + 1;
    x.strokeStyle = `rgba(190,220,255,${0.15 + k * 0.6})`; x.lineWidth = 0.6 + k * 1.2;
    const s0 = at(a, r0), s1 = at(a, r0 + len); x.beginPath(); x.moveTo(s0.x, s0.y); x.lineTo(s1.x, s1.y); x.stroke();
  }
  x.globalCompositeOperation = "source-over";
  // טבעות המנהרה (16-גון) שנעות לעברנו
  const N = 16, rot = t * 0.12;
  for (let i = 0; i < 14; i++) {
    const z = ((i / 14 + g.flight * 0.08) % 1);
    const r = proj(z), al = 0.08 + z * 0.35;
    x.beginPath();
    for (let k = 0; k <= N; k++) { const a = rot + (k / N) * TAU; const q = at(a, r); x[k ? "lineTo" : "moveTo"](q.x, q.y); }
    x.globalAlpha = al; neonStroke(x, i % 3 ? C.violet : C.cyan, i % 3 ? "rgba(165,180,252,1)" : "rgba(165,243,252,1)", 0.6 + z * 0.9); x.globalAlpha = 1;
  }
  // קורות אורך
  for (let k = 0; k < N; k++) {
    const a = rot + (k / N) * TAU;
    const q0 = at(a, proj(0)), q1 = at(a, R); x.beginPath(); x.moveTo(q0.x, q0.y); x.lineTo(q1.x, q1.y);
    x.globalAlpha = 0.22; neonStroke(x, C.violet, "rgba(165,180,252,1)", 0.6); x.globalAlpha = 1;
  }
  // שפה בהירה + קטע מודגש מתחת לחללית
  x.beginPath(); for (let k = 0; k <= N; k++) { const a = rot + (k / N) * TAU, q = at(a, R); x[k ? "lineTo" : "moveTo"](q.x, q.y); }
  neonStroke(x, C.cyan, "rgba(207,250,254,.9)", 1.6);
  const pa = g.player.a;
  x.beginPath(); ring(x, R, pa - 0.2, pa + 0.2); neonStroke(x, C.gold, "rgba(254,243,199,1)", 2.4);
  // ליבה פועמת
  const pulse = 0.7 + Math.sin(t * 3) * 0.3;
  glow(x, CX, CY, 70 * pulse + (warp ? 60 : 0), C.violet, 0.8);
  glow(x, CX, CY, 22, "rgba(255,255,255,1)", 0.7 * pulse);
}

function enemyShape(x: CanvasRenderingContext2D, e: Enemy, t: number, s: number) {
  const flash = e.hitT > 0, core = flash ? "#ffffff" : undefined;
  if (e.kind === "spinner") {
    glow(x, 0, 0, 22 * s, C.pink, 0.6);
    x.rotate(t * 4 + e.id); x.beginPath();
    for (let i = 0; i < 10; i++) { const r = (i % 2 ? 5 : 13) * s, a = (i / 10) * TAU; x[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    x.closePath(); x.fillStyle = "rgba(50,8,35,.8)"; x.fill(); neonStroke(x, C.pink, core ?? "#fbcfe8", 1.4 * s);
  } else if (e.kind === "chaser") {
    glow(x, 0, 0, 20 * s, C.orange, 0.6);
    x.beginPath(); x.moveTo(12 * s, 0); x.lineTo(-8 * s, 9 * s); x.lineTo(-3 * s, 0); x.lineTo(-8 * s, -9 * s); x.closePath();
    x.fillStyle = "rgba(55,22,5,.8)"; x.fill(); neonStroke(x, C.orange, core ?? "#fed7aa", 1.4 * s);
  } else if (e.kind === "shooter") {
    glow(x, 0, 0, 24 * s, C.gold, 0.55);
    x.beginPath(); x.arc(0, 0, 11 * s, 0, TAU); x.fillStyle = "rgba(40,30,5,.85)"; x.fill(); neonStroke(x, C.gold, core ?? "#fef3c7", 1.4 * s);
    x.beginPath(); x.arc(0, 0, 16 * s, t * 3, t * 3 + 2); neonStroke(x, C.gold, "#fde68a", 1.1 * s);
    x.fillStyle = core ?? "#fde68a"; x.beginPath(); x.arc(0, 0, 3.5 * s, 0, TAU); x.fill();
  } else if (e.kind === "splitter") {
    glow(x, 0, 0, 24 * s, C.lime, 0.55);
    x.rotate(t * 2); x.beginPath(); x.moveTo(0, -14 * s); x.lineTo(10 * s, 0); x.lineTo(0, 14 * s); x.lineTo(-10 * s, 0); x.closePath();
    x.fillStyle = "rgba(25,45,5,.8)"; x.fill(); neonStroke(x, C.lime, core ?? "#ecfccb", 1.4 * s);
    x.beginPath(); x.moveTo(0, -8 * s); x.lineTo(0, 8 * s); neonStroke(x, C.lime, "#d9f99d", 1 * s);
  } else if (e.kind === "orbiter") {
    // מקיף: טבעת כפולה עם שלוש "שיניים" — יורה צרורות
    glow(x, 0, 0, 24 * s, C.violet, 0.65);
    x.rotate(t * 5); x.beginPath(); x.arc(0, 0, 11 * s, 0, TAU); x.fillStyle = "rgba(20,14,60,.85)"; x.fill(); neonStroke(x, C.violet, core ?? "#e0e7ff", 1.4 * s);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; x.beginPath(); x.moveTo(Math.cos(a) * 11 * s, Math.sin(a) * 11 * s); x.lineTo(Math.cos(a) * 17 * s, Math.sin(a) * 17 * s); neonStroke(x, C.violet, "#c7d2fe", 1.3 * s); }
    x.fillStyle = core ?? "#a5b4fc"; x.beginPath(); x.arc(0, 0, 4 * s, 0, TAU); x.fill();
  } else if (e.kind === "phantom") {
    // רוח: גלויה/שקופה לסירוגין — בשלב השקוף היריות עוברות דרכה
    const ph = phased(e);
    x.globalAlpha = ph ? 0.22 + Math.sin(t * 30) * 0.06 : 1;
    glow(x, 0, 0, 26 * s, "rgba(94,234,212,1)", ph ? 0.3 : 0.7);
    x.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + t; x[i ? "lineTo" : "moveTo"](Math.cos(a) * 13 * s, Math.sin(a) * 13 * s); } x.closePath();
    x.fillStyle = "rgba(4,40,40,.85)"; x.fill(); neonStroke(x, "rgba(94,234,212,1)", core ?? "#ccfbf1", 1.5 * s);
    x.fillStyle = "#ccfbf1"; x.fillRect(-4 * s, -2 * s, 2.5 * s, 2.5 * s); x.fillRect(1.5 * s, -2 * s, 2.5 * s, 2.5 * s);
    x.globalAlpha = 1;
  } else if (e.kind === "crawler") {
    glow(x, 0, 0, 22 * s, C.pink, 0.75);
    x.rotate(-t * 6); x.beginPath();
    for (let i = 0; i < 12; i++) { const r = (i % 2 ? 6 : 12) * s, a = (i / 12) * TAU; x[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    x.closePath(); x.fillStyle = "rgba(70,5,30,.9)"; x.fill(); neonStroke(x, C.pink, core ?? "#fce7f3", 1.6 * s);
  }
}

function drawBoss(x: CanvasRenderingContext2D, e: Enemy, t: number, rage: boolean) {
  const r = proj(e.z) + 18; // חזותית גדולה יותר מהעומק האמיתי — הפגיעה נקבעת לפי זווית
  glow(x, CX, CY, r * 2.4, rage ? "rgba(248,113,113,1)" : C.pink, rage ? 0.6 + Math.sin(t * 10) * 0.15 : 0.45);
  // מגן: קטעים זוגיים סגורים, אי-זוגיים פתוחים
  for (let sgm = 0; sgm < SEGMENTS; sgm++) {
    const a0 = e.a + (sgm / SEGMENTS) * TAU, a1 = a0 + TAU / SEGMENTS;
    if (sgm % 2 === 0) {
      x.beginPath(); ring(x, r + 10, a0 + 0.04, a1 - 0.04); ring(x, r + 2, a1 - 0.04, a0 + 0.04, true); x.closePath();
      x.fillStyle = rage ? "rgba(70,12,16,.85)" : "rgba(10,30,70,.85)"; x.fill(); neonStroke(x, rage ? "rgba(248,113,113,1)" : C.cyan, rage ? "rgba(254,202,202,1)" : "rgba(207,250,254,1)", 1.4);
    } else {
      x.beginPath(); ring(x, r + 6, a0 + 0.1, a1 - 0.1); x.globalAlpha = 0.35 + Math.sin(t * 8) * 0.2; neonStroke(x, C.pink, "rgba(251,207,232,1)", 0.8); x.globalAlpha = 1;
    }
  }
  x.beginPath(); ring(x, r - 4); x.fillStyle = "rgba(30,8,35,.9)"; x.fill();
  neonStroke(x, rage ? "rgba(248,113,113,1)" : C.pink, e.hitT > 0 ? "#fff" : rage ? "rgba(254,202,202,1)" : "rgba(251,207,232,1)", 2);
  glow(x, CX, CY, r * 0.9, C.pink, 0.7 + Math.sin(t * 6) * 0.3);
  // חיים: קשת פנימית
  x.beginPath(); ring(x, r - 10, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, e.hp / e.max)); neonStroke(x, C.gold, "rgba(254,243,199,1)", 2);
}

function drawShip(x: CanvasRenderingContext2D, g: Game, t: number) {
  if (g.state === "dead" || g.state === "over") return;
  const p = g.player;
  if (p.invuln > 0 && Math.floor(t * 14) % 2) return;
  const { x: px, y: py } = XY(p.a, 1);
  // קו כוונה עמום אל הליבה
  x.save(); x.globalCompositeOperation = "lighter";
  const aim = x.createLinearGradient(px, py, CX, CY); aim.addColorStop(0, "rgba(255,210,63,.35)"); aim.addColorStop(1, "rgba(255,210,63,0)");
  x.strokeStyle = aim; x.lineWidth = 1; x.setLineDash([3, 6]); x.beginPath(); x.moveTo(px, py); x.lineTo(CX, CY); x.stroke(); x.setLineDash([]);
  x.restore();
  x.save(); x.translate(px, py); x.rotate(p.a + Math.PI); // מצביעה פנימה
  glow(x, -12, 0, 16, C.cyan, 0.8);
  x.beginPath(); x.moveTo(16, 0); x.lineTo(-8, 13); x.lineTo(-3, 4); x.lineTo(-10, 0); x.lineTo(-3, -4); x.lineTo(-8, -13); x.closePath();
  const body = x.createLinearGradient(0, -13, 0, 13); body.addColorStop(0, "#0e2a5c"); body.addColorStop(0.5, "#1d4aa8"); body.addColorStop(1, "#0e2a5c");
  x.fillStyle = body; x.fill(); neonStroke(x, C.cyan, "#cffafe", 1.4);
  x.beginPath(); x.moveTo(9, 0); x.lineTo(1, 3); x.lineTo(1, -3); x.closePath(); x.fillStyle = "#ffd23f"; x.fill();
  if (p.double > 0) { x.fillStyle = "#a3e635"; x.fillRect(-2, 9, 6, 2); x.fillRect(-2, -11, 6, 2); }
  x.restore();
  if (p.shield) { x.save(); x.translate(px, py); x.beginPath(); x.arc(0, 0, 22, 0, TAU); x.globalAlpha = 0.7 + Math.sin(t * 6) * 0.2; neonStroke(x, C.cyan, "rgba(207,250,254,.9)", 1.2); x.globalAlpha = 1; x.restore(); }
}

function render(x: CanvasRenderingContext2D, g: Game, t: number) {
  const big = g.fx.find((f) => f.kind === "big" && g.t - f.t < 0.35);
  x.save();
  if (big) { const k = 1 - (g.t - big.t) / 0.35; x.translate((hash(t * 60) - 0.5) * 8 * k, (hash(t * 70, 3) - 0.5) * 8 * k); }
  tunnel(x, g, t);

  // מהרחוק לקרוב
  const ens = g.enemies.filter((e) => !e.dead).sort((a, b) => a.z - b.z);
  for (const e of ens) {
    if (e.kind === "boss") { drawBoss(x, e, t, g.rage); continue; }
    const p = XY(e.a, e.z);
    x.save(); x.translate(p.x, p.y); x.rotate(e.a); enemyShape(x, e, t, p.s * 1.25); x.restore();
  }
  for (const u of g.pickups) {
    const p = XY(u.a, u.z), c = u.kind === "D" ? C.lime : u.kind === "R" ? C.gold : C.cyan;
    x.save(); x.translate(p.x, p.y); const s = p.s * 1.2;
    glow(x, 0, 0, 24 * s, c, 0.7);
    x.beginPath(); for (let i = 0; i < 6; i++) { const a = t * 2 + (i / 6) * TAU; x[i ? "lineTo" : "moveTo"](Math.cos(a) * 11 * s, Math.sin(a) * 11 * s); } x.closePath();
    x.fillStyle = "rgba(5,12,30,.85)"; x.fill(); neonStroke(x, c, "#fff", 1.3 * s);
    x.fillStyle = "#fff"; x.font = `900 ${Math.round(11 * s)}px system-ui`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(u.kind, 0, 1);
    x.restore();
  }
  // יריות: קפסולות רדיאליות
  x.globalCompositeOperation = "lighter";
  for (const s of g.shots) {
    const a = XY(s.a, s.z), b = XY(s.a, Math.min(1, s.z + 0.08));
    glow(x, a.x, a.y, 10 * a.s + 3, C.gold, 0.6); x.strokeStyle = "rgba(255,210,63,.55)"; x.lineWidth = 6 * a.s; x.lineCap = "round"; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
    x.strokeStyle = "#fffbeb"; x.lineWidth = 2.4 * a.s; x.stroke();
  }
  x.lineCap = "butt"; x.globalCompositeOperation = "source-over";
  for (const b of g.ebullets) { const p = XY(b.a, b.z); glow(x, p.x, p.y, 12 * p.s + 4, C.pink, 0.9); x.fillStyle = "#fff"; x.beginPath(); x.arc(p.x, p.y, 2.5 * p.s + 1, 0, TAU); x.fill(); }
  drawShip(x, g, t);
  for (const f of g.fx) {
    const age = g.t - f.t, p = XY(f.a, f.z);
    if (f.kind === "spark") glow(x, p.x, p.y, 14 * (1 - age * 3), C.cyan, Math.max(0, 1 - age * 4));
    else if (f.kind === "pick") glow(x, p.x, p.y, 40 * (0.5 + age), C.gold, Math.max(0, 1 - age * 2));
    else burst(x, p.x, p.y, age, FX_COL[f.color] ?? C.pink, f.kind === "big", Math.max(0.5, p.s));
  }
  x.restore();

  // HUD בקנבס: כוחות פעילים ומכפיל
  const p = g.player;
  x.font = "800 12px system-ui"; x.textBaseline = "alphabetic"; x.textAlign = "left"; x.direction = "ltr";
  let hx = 12;
  if (p.double > 0) { x.fillStyle = "#a3e635"; x.fillText(`D ${Math.ceil(p.double)}`, hx, H - 12); hx += 44; }
  if (p.rapid > 0) { x.fillStyle = "#ffd23f"; x.fillText(`R ${Math.ceil(p.rapid)}`, hx, H - 12); }
  const m = multiplier(g);
  if (m > 1) { x.fillStyle = "#ffd23f"; x.font = "900 18px system-ui"; x.textAlign = "right"; x.fillText(`x${m}`, W - 12, H - 12); }
  x.direction = "rtl";
  if (g.banner) {
    const a = Math.min(1, (g.banner.until - g.t) * 2);
    x.globalAlpha = a; x.fillStyle = "rgba(2,5,15,.6)"; x.fillRect(0, 92, W, 50);
    x.fillStyle = "#ffd23f"; x.font = "900 22px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(g.banner.text, W / 2, 117);
    x.globalAlpha = 1; x.textBaseline = "alphabetic";
  }
}

const lifeIcon = <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden><path d="M12 3l7 16-7-4-7 4z" fill="#22d3ee" /><path d="M12 8l2 5h-4z" fill="#ffd23f" /></svg>;

const adapter: RaceAdapter<Game> = {
  id: "vortex", title: "מערבולת", W, H,
  intro: "החללית רוכבת על שפת מנהרה הולוגרפית ויורה פנימה, אל הליבה. גררו ימינה ושמאלה כדי להסתובב סביב המנהרה — כל עוד האצבע על המסך החללית יורה. אויב שמגיע לשפה זוחל אליכם, אז חסלו אותו לפני כן. D — ירי כפול, R — ירי מהיר, S — מגן. מקיפים סגולים יורים צרורות, ורוחות טורקיז נעלמות — פוגעים בהן רק כשהן גלויות. בכל שלב רביעי — ליבה במגן מסתובב: ירו דרך הפתחים. שלב בלי אף פגיעה מזכה בבונוס. במקלדת: חיצים ורווח.",
  newGame, step: (g, dt) => step(g, dt), render, serialize, deserialize,
  isOver: (g) => g.state === "over",
  hud: (g) => ({ score: g.score, level: String(g.stage), levelLabel: "שלב", lives: g.lives }),
  sound: (s, e) => {
    if (e === "shot") s.pew(1.25); else if (e === "boom") s.boom(); else if (e === "bigboom" || e === "die") s.boom(true);
    else if (e === "power") s.power(); else if (e === "shield" || e === "life") s.heart(); else if (e === "shieldhit" || e === "block") s.shieldHit();
    else if (e === "boss" || e === "rage") s.warn(); else if (e === "flawless") { s.stage(); s.chain(12); } else if (e === "stage" || e === "bosskill") s.stage(); else if (e === "over") s.over(); else if (e === "chain") s.chain(5);
  },
  engine: () => ({ k: 0, on: false }),
  padDown: (g) => setFiring(g, true),
  padMove: (g, dx) => movePlayerBy(g, dx),
  padUp: (g) => setFiring(g, false),
  keyDown: (g, k) => {
    if (k === " ") { setFiring(g, true); return true; }
    if (k === "ArrowLeft") { g.keys.l = true; return true; }
    if (k === "ArrowRight") { g.keys.r = true; return true; }
    return false;
  },
  keyUp: (g, k) => { if (k === " ") setFiring(g, false); if (k === "ArrowLeft") g.keys.l = false; if (k === "ArrowRight") g.keys.r = false; },
  padLabel: "משטח שליטה — גררו ימינה ושמאלה להסתובב; אצבע על המסך יורה",
  lifeIcon,
};

export function Vortex() { return <RaceFrame a={adapter} />; }
