"use client";

import { menuCovering } from "@/lib/menu-cover";
import { SoundIcon } from "@/components/sound-icon";
import { useCallback, useEffect, useRef, useState } from "react";
import { NewRecordForm, RecordHud, beatsRecord, useSiteRecord } from "@/components/game-record";
import { ShooterPad } from "@/components/space-invasion";
import { BOSS_H, BOSS_W, H, PLAYER_Y, PLAYER_W, SAVE_VERSION, W, WEAPON_TIME, isBossLevel, movePlayerBy, newGame, step, type Enemy, type Event, type Game, type Power } from "@/lib/galgal-game";

/**
 * "גאלגאל" — מסך המשחק: ציור פיקסלים ב-canvas עם שדה כוכבים זורם, דמויות מקוריות שמסתובבות בכיוון הטיסה,
 * צלילים מקוריים (Web Audio), שליטה בחצי התחתון של המסך (גרירה = תזוזה, אצבע על המסך = ירי) ובמקלדת.
 */

const HI_KEY = "galgal-hi";
const SAVE_KEY = "galgal-save";
const MUTE_KEY = "galgal-mute";
const SCALE = 3;

/* ---------------- דמויות פיקסלים מקוריות (שני פריימים לנפנוף כנפיים) ---------------- */
const SPRITES: Record<0 | 1 | 2 | 3, [string[], string[]]> = {
  // מפקד: ספינת כתר עם ליבה
  0: [
    ["..#..#.#..#..", ".###.###.###.", "#############", "##.##ooo##.##", ".####ooo####.", "..#########..", "...#.....#...", "..#.......#.."],
    ["..#..#.#..#..", ".###.###.###.", "#############", "##.##ooo##.##", ".####ooo####.", "..#########..", "...#.....#...", "...#.....#..."],
  ],
  // עש: כנפיים רחבות שמנפנפות
  1: [
    ["##.........##", "###.......###", ".###.###.###.", "..#########..", "...##ooo##...", "..#########..", ".###.....###.", "##.........##"],
    [".............", "#...........#", "###.......###", ".#####.#####.", "...##ooo##...", "..#########..", ".##.......##.", "............."],
  ],
  // חץ: ראש חץ עם זנב
  2: [
    ["......#......", ".....###.....", "....##o##....", "...#######...", "..##.###.##..", ".##..###..##.", "##...#.#...##", ".....#.#....."],
    ["......#......", ".....###.....", "....##o##....", "...#######...", "..##.###.##..", "..#..###..#..", ".#...#.#...#.", "....#...#...."],
  ],
  // מתפצל: שתי אונות מחוברות בגשר — נפרדות כשנפגע
  3: [
    [".###.....###.", "#ooo#...#ooo#", "#ooo#####ooo#", "#############", ".###.###.###.", "..#.......#..", ".#.........#.", "............."],
    [".###.....###.", "#ooo#...#ooo#", "#ooo#####ooo#", "#############", ".###.###.###.", "..#.......#..", "..#.......#..", "............."],
  ],
};
const SHARD = ["..#..", ".###.", "##o##", ".#.#.", "#...#"];
const ENEMY_COLORS: Record<0 | 1 | 2 | 3 | 4, [string, string]> = { 0: ["#fbbf24", "#22d3ee"], 1: ["#f472b6", "#fde68a"], 2: ["#2dd4bf", "#f8fafc"], 3: ["#a78bfa", "#f0abfc"], 4: ["#e879f9", "#ffffff"] };
const DAMAGED: [string, string] = ["#fb923c", "#fecaca"];
const SHIP = [".......#.......", "......###......", "......#o#......", ".....#####.....", "#...#######...#", "#..####.####..#", "###############", "##.###...###.##", "#...#.....#...#"];
/** ספינת-האם: חצי שמאלי שמשוכפל במראה (22×11, מצוירת פי 2) */
const BOSS_HALF = ["......#####", "....##ooooo", "..##oo#####", ".#oo##..###", "####****###", "##.##****##", "#.#########", "..##.##.###", ".##..#...##", "##...#....#", "#....#....."];
const BOSS = BOSS_HALF.map((r) => r + [...r].reverse().join(""));

/** קפסולות שדרוג: צבע + אייקון פיקסלים 5×5 */
const POWER_LOOK: Record<Power, { color: string; icon: string[]; name: string }> = {
  double: { color: "#38bdf8", icon: [".#.#.", ".#.#.", ".#.#.", ".#.#.", "....."], name: "ירי כפול" },
  spread: { color: "#4ade80", icon: ["#.#.#", ".###.", "..#..", "..#..", "....."], name: "מניפה" },
  rapid: { color: "#fb923c", icon: ["..#..", ".#.#.", "#...#", "..#..", ".#.#."], name: "ירי מהיר" },
  shield: { color: "#22d3ee", icon: [".###.", "#...#", "#...#", "#...#", ".###."], name: "מגן" },
  bomb: { color: "#f43f5e", icon: ["...#.", ".##..", "####.", "####.", ".##.."], name: "פצצה" },
};
/** צבעי רקע מתחלפים כל מחזור של 4 שלבים; בשלב ספינת-האם — גוון אדום */
const THEMES: [string, string][] = [["#070f2b", "#0b1a3f"], ["#120a2e", "#241050"], ["#04201f", "#0a3a3a"], ["#1a0f05", "#3a2208"]];

function drawSprite(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, color: string, accent: string, core = accent) {
  rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) { const ch = row[c]; if (ch === ".") continue; ctx.fillStyle = ch === "o" ? accent : ch === "*" ? core : color; ctx.fillRect(Math.round(x) + c, Math.round(y) + r, 1, 1); } });
}

/* שדה כוכבים בשלוש שכבות שזורם למטה (תחושת טיסה) */
const STARS = Array.from({ length: 70 }, (_, i) => ({ x: (i * 97.3) % W, y: (i * 53.7 + 11) % H, layer: i % 3, hue: ["#ffffff", "#93c5fd", "#fde68a"][i % 3] }));
const lastPos = new Map<number, { x: number; y: number; a: number }>();

function enemyAngle(e: Enemy) {
  const prev = lastPos.get(e.id);
  let a = 0;
  if (e.state !== "form" && prev) {
    const dx = e.x - prev.x, dy = e.y - prev.y;
    a = Math.hypot(dx, dy) > 0.05 ? Math.atan2(dy, dx) - Math.PI / 2 + Math.PI : prev.a;
  }
  lastPos.set(e.id, { x: e.x, y: e.y, a });
  return a;
}

function render(ctx: CanvasRenderingContext2D, g: Game, now: number) {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  const [c1, c2] = isBossLevel(g.level) ? ["#1f0614", "#3b0a1e"] : THEMES[Math.floor((g.level - 1) / 4) % THEMES.length];
  const grd = ctx.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, c1); grd.addColorStop(1, c2);
  ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
  const warp = g.state === "cleared" || g.state === "bonus-result" ? 4 : 1; // בין שלבים — "קפיצה" מהירה
  for (const s of STARS) {
    const y = (s.y + now * (8 + s.layer * 14) * warp) % H;
    ctx.globalAlpha = 0.25 + 0.25 * s.layer + 0.2 * Math.sin(now * 3 + s.x);
    ctx.fillStyle = s.hue; ctx.fillRect(Math.round(s.x), Math.round(y), 1, s.layer === 2 ? 2 * warp : 1);
  }
  ctx.globalAlpha = 1;

  // ספינת-האם + מד חיים
  const b = g.boss;
  if (b && b.hp > 0 && b.delay <= 0) {
    ctx.save(); ctx.translate(Math.round(b.x - BOSS_W / 2), Math.round(b.y - BOSS_H / 2)); ctx.scale(2, 2);
    const flash = b.flash > 0;
    drawSprite(ctx, BOSS, 0, 0, flash ? "#ffffff" : b.hp < b.max / 2 ? "#f472b6" : "#a78bfa", flash ? "#ffffff" : "#fbbf24", Math.sin(now * 10) > 0 ? "#f43f5e" : "#fde047");
    ctx.restore();
    const bw = 120, bx = (W - bw) / 2;
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(bx, 6, bw, 4);
    ctx.fillStyle = b.hp < b.max / 3 ? "#f43f5e" : b.hp < b.max / 2 ? "#fb923c" : "#4ade80"; ctx.fillRect(bx, 6, (bw * b.hp) / b.max, 4);
  }

  // חייזרים (מסתובבים בכיוון הטיסה)
  const frame = Math.floor(now * 3) % 2;
  for (const e of g.enemies) {
    if (e.state === "dead" || e.state === "wait") { lastPos.delete(e.id); continue; }
    const [col, acc] = e.kind === 0 && e.hp < 2 ? DAMAGED : ENEMY_COLORS[e.kind];
    const a = enemyAngle(e);
    ctx.save(); ctx.translate(Math.round(e.x), Math.round(e.y)); if (a) ctx.rotate(a);
    if (e.kind === 4) drawSprite(ctx, SHARD, -2, -2, col, acc);
    else drawSprite(ctx, SPRITES[e.kind][e.state === "form" ? frame : 0], -6, -4, col, acc);
    ctx.restore();
  }

  // קפסולות שדרוג (מהבהבות)
  for (const d of g.drops) {
    const look = POWER_LOOK[d.type];
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(now * 12);
    ctx.fillStyle = look.color; ctx.fillRect(Math.round(d.x) - 5, Math.round(d.y) - 4, 11, 9);
    ctx.fillStyle = "#0b1a3f"; ctx.fillRect(Math.round(d.x) - 4, Math.round(d.y) - 3, 9, 7);
    ctx.globalAlpha = 1;
    drawSprite(ctx, look.icon, d.x - 2, d.y - 2, look.color, look.color);
  }

  // תותח (מהבהב אחרי פגיעה) + מגן
  const blink = g.state === "hit";
  if (g.state !== "over" && !blink) {
    const tint = g.weapon === "single" ? "#ef4444" : POWER_LOOK[g.weapon].color;
    drawSprite(ctx, SHIP, g.player.x - PLAYER_W / 2, PLAYER_Y - 5, "#e2e8f0", tint);
    if (g.weapon === "double") { ctx.fillStyle = tint; ctx.fillRect(Math.round(g.player.x) - 6, PLAYER_Y - 7, 1, 4); ctx.fillRect(Math.round(g.player.x) + 5, PLAYER_Y - 7, 1, 4); }
    ctx.fillStyle = "#5b8def"; ctx.fillRect(Math.round(g.player.x) - 7, PLAYER_Y + 1, 3, 2); ctx.fillRect(Math.round(g.player.x) + 4, PLAYER_Y + 1, 3, 2);
    if (g.shield) {
      ctx.strokeStyle = `rgba(34,211,238,${0.55 + 0.3 * Math.sin(now * 6)})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(g.player.x, PLAYER_Y - 1, 11, 9, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // יריות
  for (const s of g.shots) { ctx.fillStyle = g.weapon === "rapid" ? "#fdba74" : g.weapon === "spread" ? "#bbf7d0" : "#fff7c2"; ctx.fillRect(Math.round(s.x) - 0.5, Math.round(s.y), 1.5, 5); }
  for (const s of g.enemyShots) { ctx.fillStyle = "#fda4af"; ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y), 2, 4); ctx.fillStyle = "#fff"; ctx.fillRect(Math.round(s.x) - 0.5, Math.round(s.y) + 1, 1, 2); }

  // פיצוצים, טבעות וניקוד צף
  for (const bl of g.blasts) {
    if (bl.text) { ctx.fillStyle = "#ffd23f"; ctx.font = "bold 8px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(bl.text, bl.x, bl.y); continue; }
    const life = bl.ring ? (bl.big ? 0.7 : 0.5) : bl.big ? 1.4 : 0.35;
    const k = 1 - (bl.until - g.t) / life;
    if (bl.ring) {
      ctx.strokeStyle = bl.big ? `rgba(244,63,94,${1 - k})` : `rgba(34,211,238,${1 - k})`; ctx.lineWidth = bl.big ? 3 : 1.5;
      ctx.beginPath(); ctx.arc(bl.x, bl.y, (bl.big ? 160 : 18) * k + 4, 0, Math.PI * 2); ctx.stroke();
      continue;
    }
    const rads = (bl.big ? 10 : 6) * (0.4 + k);
    for (let i = 0; i < 10; i++) { const ang = (i / 10) * Math.PI * 2; ctx.fillStyle = i % 2 ? "#fde68a" : "#fb7185"; ctx.fillRect(Math.round(bl.x + Math.cos(ang) * rads), Math.round(bl.y + Math.sin(ang) * rads), 1.5, 1.5); }
  }

  // נשק פעיל + זמן שנותר (פינה תחתונה)
  ctx.textAlign = "right";
  if (g.weapon !== "single" && g.state === "play") {
    const look = POWER_LOOK[g.weapon];
    ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(W - 46, H - 6, 40, 2);
    ctx.fillStyle = look.color; ctx.fillRect(W - 46, H - 6, (40 * g.weaponT) / WEAPON_TIME, 2);
    ctx.font = "bold 7px system-ui, sans-serif"; ctx.fillText(look.name, W - 6, H - 9);
  }

  // כותרות מצב
  ctx.textAlign = "center";
  const say = (t: string, y: number, size = 12, color = "#ffd23f") => { ctx.fillStyle = color; ctx.font = `bold ${size}px system-ui, sans-serif`; ctx.fillText(t, W / 2, y); };
  if (g.state === "ready") {
    if (g.bonus) { say("שלב בונוס!", H * 0.55); say("פגעו בכמה שיותר — הם לא יורים", H * 0.55 + 14, 8, "rgba(255,255,255,.85)"); }
    else if (g.boss) { say(`שלב ${g.level}`, H * 0.55); say("ספינת-האם מתקרבת!", H * 0.55 + 15, 10, "#fb7185"); }
    else say(`שלב ${g.level}`, H * 0.55);
  }
  if (g.boss && g.state === "play" && g.boss.delay > 0 && g.boss.delay < 2 && Math.floor(now * 4) % 2) say("⚠ ספינת-האם ⚠", H * 0.45, 11, "#fb7185");
  if (g.state === "cleared") say(g.boss ? "ספינת-האם הושמדה!" : "כל הכבוד!", H * 0.55);
  if (g.state === "bonus-result") {
    const perfect = g.bonusHits === g.bonusTotal;
    say(`פגעתם ב-${g.bonusHits} מתוך ${g.bonusTotal}`, H * 0.5);
    say(perfect ? "מושלם! 10,000" : `בונוס ${(g.bonusHits * 100).toLocaleString("he-IL")}`, H * 0.5 + 16, perfect ? 14 : 11, perfect ? "#fde68a" : "#ffffff");
  }
}

/* ---------------- צלילים מקוריים, שמחים ועדינים ---------------- */
class Sound {
  ctx: AudioContext | null = null;
  muted = false;
  private bus: GainNode | null = null;
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (C) {
        this.ctx = new C();
        const lp = this.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 4200;
        const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
        this.bus = this.ctx.createGain(); this.bus.gain.value = 2.4;
        const dl = this.ctx.createDelay(1); dl.delayTime.value = 0.12;
        const fb = this.ctx.createGain(); fb.gain.value = 0.22;
        const wet = this.ctx.createGain(); wet.gain.value = 0.16;
        this.bus.connect(lp); lp.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(comp);
        lp.connect(comp).connect(this.ctx.destination);
      }
    }
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }
  private midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
  private tone(freq: number, dur: number, vol: number, slideTo?: number, delay = 0, type: OscillatorType = "sine") {
    if (this.muted || !this.ctx || !this.bus) return;
    const t0 = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.bus); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  private pluck(freq: number, vol = 0.06, delay = 0, decay = 0.3) {
    this.tone(freq, decay, vol, undefined, delay);
    this.tone(freq * 2, decay * 0.6, vol * 0.28, undefined, delay);
    this.tone(freq * 3.01, decay * 0.3, vol * 0.1, undefined, delay);
  }
  private tune(notes: [number, number][], beat: number, vol: number, delay = 0, decay = 0.35) {
    let t = delay;
    for (const [n, len] of notes) { if (n) this.pluck(this.midi(n), vol, t, decay); t += len * beat; }
  }
  /** "צ'יו" קצר וגבוה ביריה */
  shoot() { this.tone(1500, 0.09, 0.03, 700, 0, "triangle"); }
  /** פגיעה: "פופ" + צליל פעמון */
  hit() { this.tone(420, 0.05, 0.06, 900); this.pluck(this.midi(86), 0.055, 0.01, 0.16); }
  armor() { this.pluck(this.midi(98), 0.045, 0, 0.12); this.tone(2100, 0.05, 0.02, 1600); }
  /** הפלת מפקד: ארפג'ו קטן */
  kill() { this.tune([[81, 1], [86, 1], [90, 2]], 0.05, 0.06); }
  /** צלילה: שריקה יורדת ושקטה */
  dive() { this.tone(1250, 0.55, 0.022, 480); }
  enemyShot() { this.tone(760, 0.05, 0.012, 520, 0, "triangle"); }
  /** פגיעה בתותח: "בום" רך ואז "וואה" יורד */
  playerHit() { this.tone(220, 0.35, 0.07, 60); [69, 66, 62].forEach((n, i) => this.tone(this.midi(n) * 1.03, 0.26, 0.045, this.midi(n), 0.3 + i * 0.27)); }
  level() { this.tune([[74, 1], [78, 1], [81, 1], [86, 2], [81, 1], [86, 3]], 0.09, 0.062); this.tune([[50, 3], [57, 3], [62, 3]], 0.09, 0.07, 0, 0.6); }
  bonusStart() { this.tune([[79, 1], [83, 1], [86, 1], [91, 1], [86, 1], [91, 1], [95, 2]], 0.075, 0.055); }
  bonusEnd() { this.tune([[86, 1], [83, 1], [86, 2]], 0.09, 0.06); }
  perfect() { this.tune([[84, 1], [88, 1], [91, 1], [96, 2], [0, 1], [91, 1], [96, 4]], 0.1, 0.07); this.tune([[48, 4], [55, 4], [60, 4]], 0.1, 0.07, 0, 0.7); }
  extra() { this.tune([[88, 1], [91, 1], [96, 3]], 0.07, 0.06); }
  over() { this.tune([[69, 2], [65, 2], [62, 2], [57, 4]], 0.13, 0.06); }
  /** מנגינת פתיחה מקורית — כשתי שניות */
  start() {
    this.tune([[74, 1], [81, 1], [78, 1], [86, 1], [81, 1], [90, 2], [88, 1], [86, 1], [81, 1], [86, 3]], 0.1, 0.06);
    this.tune([[50, 4], [45, 4], [50, 6]], 0.1, 0.06, 0, 0.5);
  }
  /** קפסולה: ארפג'ו עולה ומבריק */
  powerup() { this.tune([[79, 1], [83, 1], [86, 1], [91, 1], [95, 2]], 0.045, 0.06); }
  shieldBreak() { this.tone(1800, 0.25, 0.04, 400, 0, "triangle"); this.pluck(this.midi(93), 0.05, 0.05, 0.2); }
  /** פצצה: "בום" עמוק עם שריקה יורדת */
  bomb() { this.tone(160, 0.7, 0.09, 40); this.tone(2400, 0.6, 0.03, 200, 0, "triangle"); this.tone(90, 0.9, 0.07, 30, 0.08); }
  squad() { this.tune([[86, 1], [90, 1], [93, 1], [98, 3]], 0.055, 0.06); }
  split() { this.tone(900, 0.12, 0.03, 1700, 0, "triangle"); }
  /** ספינת-האם מגיעה: צליל מאיים נמוך */
  bossStart() { this.tune([[45, 2], [44, 2], [45, 2], [41, 4]], 0.16, 0.08, 0, 0.6); this.tone(110, 1.4, 0.03, 55, 0, "triangle"); }
  bossHit() { this.tone(1300, 0.04, 0.025, 900, 0, "square"); }
  bossDown() {
    this.tone(140, 1.1, 0.1, 30); this.tone(90, 1.3, 0.08, 25, 0.2);
    this.tune([[74, 1], [78, 1], [81, 1], [86, 2], [0, 1], [81, 1], [86, 1], [90, 4]], 0.1, 0.07, 0.6);
    this.tune([[50, 4], [57, 4], [62, 6]], 0.1, 0.07, 0.6, 0.7);
  }
  silence() { if (this.ctx?.state === "running") void this.ctx.suspend(); }
}

/** אייקון חיים: התותח בקטן */
function ShipIcon() {
  return (
    <svg viewBox="0 0 15 9" className="h-[13px] w-[20px]" shapeRendering="crispEdges" aria-hidden>
      {SHIP.flatMap((row, r) => [...row].map((ch, c) => (ch === "." ? null : <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill={ch === "o" ? "#ef4444" : "#1d4aa8"} />)))}
    </svg>
  );
}

type Phase = "intro" | "running" | "paused" | "over";

function loadSave(): Game | null {
  try {
    const o = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
    if (!o || o.v !== SAVE_VERSION || !Array.isArray(o.enemies) || !(o.lives > 0) || o.state === "over" || !Number.isFinite(o.score)) return null;
    o.fireHeld = false; o.player.move = 0;
    return o as Game;
  } catch { return null; }
}

export function Galgal() {
  // שיא האתר (משותף לכל המשחקים מכל המכשירים) וזמן משחק — לבדיקת סבירות בשרת
  const site = useSiteRecord("galgal");
  const played = useRef(0);
  const [recordOpen, setRecordOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game>(newGame());
  const sound = useRef<Sound | null>(null);
  const [phase, setPhase] = useState<Phase>("intro");
  const phaseRef = useRef<Phase>("intro");
  const [hud, setHud] = useState({ score: 0, hi: 0, lives: 3, level: 1 });
  const [muted, setMuted] = useState(false);
  const [resumed, setResumed] = useState(false);
  const setP = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  useEffect(() => {
    sound.current = new Sound();
    try {
      const hi = Number(localStorage.getItem(HI_KEY)) || 0;
      setHud((h) => ({ ...h, hi }));
      setMuted(localStorage.getItem(MUTE_KEY) === "1");
      const saved = loadSave();
      if (saved) { played.current = Number(localStorage.getItem(SAVE_KEY + "-t")) || 0; game.current = saved; setHud({ score: saved.score, hi: Math.max(hi, saved.score), lives: saved.lives, level: saved.level }); setResumed(true); setP("paused"); }
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { if (sound.current) sound.current.muted = muted; try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch { /* ignore */ } }, [muted]);

  const save = useCallback(() => {
    try {
      const g = game.current;
      if ((phaseRef.current === "running" || phaseRef.current === "paused") && g.state !== "over") { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...g, fireHeld: false })); localStorage.setItem(SAVE_KEY + "-t", String(Math.round(played.current))); }
      else localStorage.removeItem(SAVE_KEY);
    } catch { /* ignore */ }
  }, []);

  const start = useCallback(() => {
    sound.current?.unlock();
    if (phaseRef.current === "over" || phaseRef.current === "intro") { game.current = newGame(); played.current = 0; sound.current?.start(); try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_KEY + "-t"); } catch { /* ignore */ } }
    setResumed(false);
    setP("running");
  }, []);
  const resume = useCallback(() => { sound.current?.unlock(); setResumed(false); setP("running"); }, []);
  const togglePause = useCallback(() => { if (phaseRef.current === "running") setP("paused"); else if (phaseRef.current === "paused") resume(); }, [resume]);
  const newRound = useCallback(() => { setP("intro"); start(); }, [start]);

  /** קוביית המגע: אצבע נגעה — מתחילים/ממשיכים ויורים; גרירה — מזיזה את התותח */
  const padDown = useCallback(() => {
    if (phaseRef.current === "intro" || phaseRef.current === "over") start();
    else if (phaseRef.current === "paused") resume();
    game.current.fireHeld = true;
  }, [start, resume]);
  const padMove = useCallback((dx: number) => { if (phaseRef.current === "running") movePlayerBy(game.current, dx); }, []);
  const padUp = useCallback(() => { game.current.fireHeld = false; }, []);

  // לולאת המשחק
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let raf = 0, last = performance.now(), acc = 0, lastHud = "";
    const play = (e: Event) => {
      const s = sound.current; if (!s) return;
      ({ shoot: () => s.shoot(), hit: () => s.hit(), armor: () => s.armor(), kill: () => s.kill(), dive: () => s.dive(), "enemy-shot": () => s.enemyShot(), "player-hit": () => s.playerHit(), level: () => s.level(), "bonus-start": () => s.bonusStart(), "bonus-end": () => s.bonusEnd(), perfect: () => s.perfect(), "extra-life": () => s.extra(), over: () => s.over(), powerup: () => s.powerup(), "shield-break": () => s.shieldBreak(), bomb: () => s.bomb(), squad: () => s.squad(), split: () => s.split(), "boss-start": () => s.bossStart(), "boss-hit": () => s.bossHit(), "boss-down": () => s.bossDown() })[e]();
    };
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (menuCovering() && phaseRef.current !== "running") { raf = requestAnimationFrame(loop); return; } // התפריט מכסה — לא מציירים
      const g = game.current;
      if (phaseRef.current === "running") {
        acc += dt;
        played.current += dt;
        while (acc >= 1 / 120) {
          acc -= 1 / 120;
          for (const e of step(g, 1 / 120)) play(e);
          if (g.state === "over") { setP("over"); setRecordOpen(true); try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } break; }
        }
      }
      render(ctx, g, now / 1000);
      const h = `${g.score}|${g.lives}|${g.level}`;
      if (h !== lastHud) {
        lastHud = h;
        setHud((o) => {
          const hi = Math.max(o.hi, g.score);
          if (hi > o.hi) try { localStorage.setItem(HI_KEY, String(hi)); } catch { /* ignore */ }
          return { score: g.score, hi, lives: g.lives, level: g.level };
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    // יציאה (מסך הבית, אפליקציה אחרת, נעילה, סגירה): השהיה, השתקה ושמירה
    const vis = () => { if (!document.hidden) return; if (phaseRef.current === "running") setP("paused"); game.current.fireHeld = false; sound.current?.silence(); save(); };
    const hide = () => { sound.current?.silence(); save(); };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", hide);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", vis); window.removeEventListener("pagehide", hide); hide(); };
  }, [save]);

  // מקלדת: חצים לתזוזה, רווח לירי, P להפסקה
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return; // הקלדה בשדה (למשל שם לשיא) — לא משפיעה על המשחק
      const g = game.current;
      if (e.key === "ArrowLeft") { g.player.move = -1; e.preventDefault(); }
      else if (e.key === "ArrowRight") { g.player.move = 1; e.preventDefault(); }
      else if (e.key === " ") { e.preventDefault(); if (phaseRef.current !== "running") { if (phaseRef.current === "paused") resume(); else start(); } g.fireHeld = true; }
      else if (e.key === "p" || e.key === "P" || e.key === "פ") togglePause();
    };
    const up = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return; // הקלדה בשדה (למשל שם לשיא) — לא משפיעה על המשחק
      const g = game.current;
      if ((e.key === "ArrowLeft" && g.player.move < 0) || (e.key === "ArrowRight" && g.player.move > 0)) g.player.move = 0;
      if (e.key === " ") g.fireHeld = false;
    };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [start, resume, togglePause]);

  return (
    <div className="select-none">
      {/* לוח תוצאות — שורה אחת דקה */}
      <div className="mb-2 flex items-center justify-between gap-1.5 rounded-2xl border border-royal/10 bg-white px-3 py-1.5" dir="rtl">
        <span className="flex items-baseline gap-1"><span className="text-[11.5px] font-bold text-muted">ניקוד</span><span className="tabular text-[17px] font-black text-navy">{hud.score}</span></span>
        <span className="min-w-0"><RecordHud enabled={site.enabled} record={site.record} personal={hud.hi} /></span>
        <span className="flex items-baseline gap-1"><span className="text-[11.5px] font-bold text-muted">שלב</span><span className="tabular text-[17px] font-black text-navy">{hud.level}</span></span>
        <span className="flex items-center gap-0.5" aria-label={`חיים: ${hud.lives}`}>{Array.from({ length: Math.max(0, Math.min(5, hud.lives)) }, (_, i) => <ShipIcon key={i} />)}</span>
        <span className="flex items-center gap-1">
          <button type="button" onClick={() => { sound.current?.unlock(); setMuted((m) => !m); }} aria-label={muted ? "הפעלת צליל" : "השתקה"} className="grid h-8 w-8 place-items-center rounded-xl bg-royal/[0.06] text-royal"><SoundIcon muted={muted} /></button>
          <button type="button" onClick={togglePause} disabled={phase === "intro" || phase === "over"} aria-label={phase === "paused" ? "המשך" : "הפסקה"} className="grid h-8 w-8 place-items-center rounded-xl bg-royal/[0.06] text-[12px] font-black text-royal disabled:opacity-40">{phase === "paused" ? "▶" : "❚❚"}</button>
        </span>
      </div>

      <div className="relative mx-auto overflow-hidden rounded-[22px] shadow-[0_20px_44px_-22px_rgba(11,26,63,.9)] ring-1 ring-royal/20" style={{ maxWidth: `min(460px, calc((100svh - 350px) * ${W / H}))` }}>
        <canvas ref={canvas} width={W * SCALE} height={H * SCALE} className="block w-full touch-none bg-[#0b1a3f]" style={{ aspectRatio: `${W} / ${H}`, imageRendering: "pixelated" }} aria-label="מסך המשחק" />
        {phase === "over" && recordOpen && beatsRecord(site.enabled, site.record, hud.score) && (
          <NewRecordForm game="galgal" score={hud.score} seconds={played.current} previous={site.record} onDone={(r) => { if (r) site.setRecord(r); setRecordOpen(false); }} />
        )}
        {phase !== "running" && (resumed ? (
          <div className="absolute inset-0 grid place-items-center bg-[#0b1a3f]/75 text-center text-white backdrop-blur-[2px]">
            <span>
              <span className="block text-[30px] font-black text-gold">המשחק נשמר</span>
              <span className="mt-1 block text-[15px] font-bold text-white/85">ניקוד {hud.score} · שלב {hud.level}</span>
              <button type="button" onClick={resume} className="mx-auto mt-4 flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-[17px] font-black text-navy shadow-[0_4px_0_#b98c00]">▶ המשך משחק</button>
              <button type="button" onClick={newRound} className="mx-auto mt-3 block rounded-full px-4 py-1.5 text-[14px] font-bold text-white/85 underline underline-offset-4">משחק חדש</button>
            </span>
          </div>
        ) : (
          <button type="button" onClick={phase === "paused" ? resume : start} className="absolute inset-0 grid place-items-center bg-[#0b1a3f]/70 text-center text-white backdrop-blur-[2px]">
            <span>
              <span className="block text-[30px] font-black text-gold">{phase === "over" ? "המשחק נגמר" : phase === "paused" ? "הפסקה" : "גאלגאל"}</span>
              {phase === "over" && <span className="mt-1 block text-[16px] font-bold">ניקוד: {hud.score}</span>}
              {phase === "over" && site.record && <span className="mt-1 block text-[13px] font-bold text-white/80">🏆 שיא האתר: {site.record.score.toLocaleString("he-IL")} · {site.record.name}</span>}
              <span className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-[17px] font-black text-navy shadow-[0_4px_0_#b98c00]">
                ▶ {phase === "paused" ? "המשך" : phase === "over" ? "משחק חדש" : "התחלה"}
              </span>
              {phase === "intro" && <span className="mt-4 block px-6 text-[13px] leading-relaxed text-white/80">להקות חייזרים במערך משתנה, שלב בונוס וספינת-אם בכל מחזור. אספו קפסולות: ירי כפול, מניפה, ירי מהיר, מגן ופצצה. השמידו להקה צוללת שלמה לבונוס. גררו אצבע בחצי התחתון של המסך — וכל עוד האצבע על המסך, התותח יורה.</span>}
            </span>
          </button>
        ))}
      </div>

      {/* קוביית שליטה: גרירה ימינה/שמאלה מזיזה את התותח, אצבע על הקובייה = ירי */}
      <div className="mt-2.5 flex justify-center">
        <ShooterPad onDown={padDown} onMove={padMove} onUp={padUp} active={phase === "running"} />
      </div>
    </div>
  );
}
