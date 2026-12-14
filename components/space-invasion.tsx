"use client";

import { menuCovering } from "@/lib/menu-cover";
import { SoundIcon } from "@/components/sound-icon";
import { useCallback, useEffect, useRef, useState } from "react";
import { TouchSurface } from "@/components/touch-surface";
import { NewRecordForm, RecordHud, beatsRecord, useSiteRecord } from "@/components/game-record";
import {
  ALIEN_H, ALIEN_W, BOSS_H, BOSS_W, H, PLAYER_W, PLAYER_Y, SAVE_VERSION, SHIELD_CELL, SHIELD_Y, W, WEAPON_TIME,
  THEMES, alienX, alienY, movePlayerBy, newGame, shieldX, step, type Event, type Game, type Power,
} from "@/lib/space-game";

/**
 * "פלישת חלל" — מסך המשחק: ציור פיקסלים ב-canvas, דמויות מקוריות, צלילים מקוריים (Web Audio),
 * שליטה בקוביית מגע (גרירה = תזוזה, אצבע על הקובייה = ירי אוטומטי) ובמקלדת.
 */

const HI_KEY = "space-invasion-hi";
const SAVE_KEY = "space-invasion-save";
const MUTE_KEY = "space-invasion-mute";
const SCALE = 3;

/* ---------------- דמויות פיקסלים מקוריות ---------------- */
const SPRITES: Record<0 | 1 | 2, [string[], string[]]> = {
  // מדוזה ורודה
  0: [
    ["....####....", "..########..", ".##.####.##.", "############", "############", "..#..##..#..", ".#.#....#.#.", "#..........#"],
    ["....####....", "..########..", ".##.####.##.", "############", "############", "..#..##..#..", "..#......#..", ".#........#."],
  ],
  // כדור-עין טורקיז
  1: [
    ["....####....", "..########..", ".###....###.", "###..##..###", ".###....###.", "..########..", ".#.#.##.#.#.", "#.#......#.#"],
    ["....####....", "..########..", ".###....###.", "###..##..###", ".###....###.", "..########..", ".#.#.##.#.#.", ".#.#....#.#."],
  ],
  // בועה מחייכת בצבע ענבר
  2: [
    ["..########..", ".##########.", "##..####..##", "##..####..##", "############", "####....####", ".##########.", ".##.##.##.##"],
    ["..########..", ".##########.", "##..####..##", "##..####..##", "############", "####....####", ".##########.", "##.##.##.##."],
  ],
};
const ALIEN_COLORS = ["#f472b6", "#22d3ee", "#fbbf24"];
/** צבעי רקע ומחסות לכל "עולם" (מתחלף כל שני שלבים) */
const PALETTE = [
  { bg: "#0b1a3f", shield: "#4ade80" },
  { bg: "#1a1240", shield: "#fb923c" },
  { bg: "#062a36", shield: "#a78bfa" },
  { bg: "#2a0f2e", shield: "#38bdf8" },
];
const SHIP = [".......#.......", "......###......", "......###......", "....#######....", "..###########..", ".#############.", "###############", "##.##.....##.##"];
const UFO = [".....######.....", "...##########...", ".##.##.##.##.##.", "################", "..###......###.."];

function drawSprite(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, color: string) {
  ctx.fillStyle = color;
  rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === "#") ctx.fillRect(Math.round(x) + c, Math.round(y) + r, 1, 1); });
}

/** ספינת-האם: חצי שמאלי שמשוכפל במראה (20×9, מצוירת פי 2) */
const BOSS_HALF = ["......####", "...#######", "..##oo####", ".####oo###", "##########", "#.##**####", "##########", ".#..#..#..", "#..#...#.."];
const BOSS = BOSS_HALF.map((r) => r + [...r].reverse().join(""));
/** קפסולות שדרוג: צבע + אייקון 5×5 + שם */
const POWER_LOOK: Record<Power, { color: string; icon: string[]; name: string }> = {
  double: { color: "#38bdf8", icon: [".#.#.", ".#.#.", ".#.#.", ".#.#.", "....."], name: "ירי כפול" },
  laser: { color: "#f472b6", icon: ["..#..", "..#..", "..#..", "..#..", "..#.."], name: "לייזר חודר" },
  rapid: { color: "#fb923c", icon: ["..#..", ".#.#.", "#...#", "..#..", ".#.#."], name: "ירי מהיר" },
  repair: { color: "#4ade80", icon: ["..#..", "..#..", "#####", "..#..", "..#.."], name: "תיקון" },
  shield: { color: "#22d3ee", icon: [".###.", "#...#", "#...#", "#...#", ".###."], name: "מגן" },
};

function drawPix(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, color: string, accent: string, core: string) {
  rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) { const ch = row[c]; if (ch === ".") continue; ctx.fillStyle = ch === "o" ? accent : ch === "*" ? core : color; ctx.fillRect(Math.round(x) + c, Math.round(y) + r, 1, 1); } });
}

/* כוכבים ברקע — קבועים */
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 97.3) % W, y: (i * 53.7 + 11) % H, s: i % 3 }));

function render(ctx: CanvasRenderingContext2D, g: Game, now: number) {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  const pal = PALETTE[g.theme ?? 0] ?? PALETTE[0];
  ctx.fillStyle = g.stage === "boss" ? "#22081c" : g.stage === "bonus" ? "#081c33" : pal.bg; ctx.fillRect(0, 0, W, H);
  const warp = g.stage === "bonus" ? 30 : 0;
  for (const s of STARS) { ctx.fillStyle = `rgba(255,255,255,${0.18 + 0.25 * Math.abs(Math.sin(now * (0.6 + s.s * 0.4) + s.x))})`; ctx.fillRect(Math.round(s.x), Math.round((s.y + now * warp * (1 + s.s)) % H), 1, warp ? 2 : 1); }
  ctx.fillStyle = "rgba(79,127,214,.55)"; ctx.fillRect(0, H - 8, W, 1);

  // מחסות
  ctx.fillStyle = pal.shield;
  g.shields.forEach((s, i) => s.forEach((row, r) => row.forEach((on, c) => { if (on) ctx.fillRect(shieldX(i) + c * SHIELD_CELL, SHIELD_Y + r * SHIELD_CELL, SHIELD_CELL, SHIELD_CELL); })));

  // קרן הלייזר של ספינת-האם: קו אזהרה מהבהב ואז קרן
  if (g.beam && g.boss) {
    const top = g.boss.y + BOSS_H / 2;
    if (g.beam.t < 0.9) { if (Math.floor(now * 14) % 2) { ctx.fillStyle = "rgba(244,63,94,.55)"; ctx.fillRect(Math.round(g.beam.x), top, 1, H - top); } }
    else { ctx.fillStyle = "rgba(244,63,94,.85)"; ctx.fillRect(Math.round(g.beam.x) - 3, top, 7, H - top); ctx.fillStyle = "#fff1f2"; ctx.fillRect(Math.round(g.beam.x) - 1, top, 3, H - top); }
  }

  // ספינת-האם + מד חיים
  const b = g.boss;
  if (b && b.hp > 0 && b.y > -BOSS_H) {
    ctx.save(); ctx.translate(Math.round(b.x - BOSS_W / 2), Math.round(b.y - BOSS_H / 2)); ctx.scale(2, 2);
    const flash = b.flash > 0;
    drawPix(ctx, BOSS, 0, 0, flash ? "#fff" : b.hp < b.max / 2 ? "#fb7185" : "#c084fc", flash ? "#fff" : "#22d3ee", g.beam && g.beam.t < 0.9 ? "#fff" : Math.sin(now * 9) > 0 ? "#f43f5e" : "#fde047");
    ctx.restore();
    const bw = 120, bx = (W - bw) / 2;
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(bx, 6, bw, 4);
    ctx.fillStyle = b.hp < b.max / 3 ? "#f43f5e" : b.hp < b.max / 2 ? "#fb923c" : "#4ade80"; ctx.fillRect(bx, 6, (bw * b.hp) / b.max, 4);
  }

  // חייזרים
  for (const a of g.aliens) {
    if (!a.alive) continue;
    const x = alienX(g, a), y = alienY(g, a);
    drawSprite(ctx, SPRITES[a.kind][g.frame], x, y, ALIEN_COLORS[a.kind]);
    if ((a.hp ?? 1) > 1) { ctx.fillStyle = "#ffd23f"; ctx.fillRect(Math.round(x) + 2, Math.round(y) - 2, ALIEN_W - 4, 1); ctx.fillRect(Math.round(x) + 4, Math.round(y) - 3, ALIEN_W - 8, 1); }
  }
  // צוללים (עם שובל)
  for (const d of g.divers) {
    ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(Math.round(d.x) - 1, Math.round(d.y) - 10, 2, 6);
    drawSprite(ctx, SPRITES[d.kind][Math.floor(now * 8) % 2 as 0 | 1], d.x - ALIEN_W / 2, d.y - ALIEN_H / 2, ALIEN_COLORS[d.kind]);
  }
  // מטר חלליות
  for (const r of g.raiders) if (r.state === "fly") drawSprite(ctx, UFO, r.x - 8, r.y - 2, ["#f87171", "#fbbf24", "#a78bfa", "#34d399"][r.pattern % 4]);

  if (g.ufo) drawSprite(ctx, UFO, g.ufo.x - 8, 18, Math.floor(now * 6) % 2 ? "#f87171" : "#fb923c");

  // קפסולות
  for (const d of g.drops) {
    const look = POWER_LOOK[d.type];
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(now * 12);
    ctx.fillStyle = look.color; ctx.fillRect(Math.round(d.x) - 5, Math.round(d.y) - 4, 11, 9);
    ctx.fillStyle = "#0b1a3f"; ctx.fillRect(Math.round(d.x) - 4, Math.round(d.y) - 3, 9, 7);
    ctx.globalAlpha = 1;
    drawPix(ctx, look.icon, d.x - 2, d.y - 2, look.color, look.color, look.color);
  }

  // תותח (מהבהב רגע אחרי פגיעה) + מגן
  const blink = g.state === "hit" && Math.floor(now * 10) % 2 === 0;
  if (g.state !== "over" && !blink) {
    drawSprite(ctx, SHIP, g.player.x - PLAYER_W / 2, PLAYER_Y - 4, "#5b8def");
    ctx.fillStyle = g.weapon === "single" ? "#ffd23f" : POWER_LOOK[g.weapon].color; ctx.fillRect(Math.round(g.player.x) - 1, PLAYER_Y + 1, 2, 2);
    if (g.weapon === "double") { ctx.fillRect(Math.round(g.player.x) - 6, PLAYER_Y - 4, 1, 3); ctx.fillRect(Math.round(g.player.x) + 5, PLAYER_Y - 4, 1, 3); }
    if (g.shield) { ctx.strokeStyle = `rgba(34,211,238,${0.55 + 0.3 * Math.sin(now * 6)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(g.player.x, PLAYER_Y, 11, 8, 0, 0, Math.PI * 2); ctx.stroke(); }
  }

  // יריות ופצצות
  for (const s of g.shots) {
    if (g.weapon === "laser") { ctx.fillStyle = "#f9a8d4"; ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y), 2, 9); ctx.fillStyle = "#fff"; ctx.fillRect(Math.round(s.x) - 0.5, Math.round(s.y), 1, 9); }
    else { ctx.fillStyle = g.weapon === "rapid" ? "#fdba74" : "#fff7c2"; ctx.fillRect(Math.round(s.x) - 0.5, Math.round(s.y), 1.5, 5); }
  }
  for (const bm of g.bombs) {
    if (bm.type === "fast") { ctx.fillStyle = "#fde047"; ctx.fillRect(Math.round(bm.x) - 1, Math.round(bm.y), 2, 5); continue; }
    if (bm.type === "zig") { ctx.fillStyle = "#c4b5fd"; ctx.fillRect(Math.round(bm.x) - 1, Math.round(bm.y), 3, 3); ctx.fillStyle = "#fff"; ctx.fillRect(Math.round(bm.x), Math.round(bm.y) + 1, 1, 1); continue; }
    ctx.fillStyle = "#fda4af";
    const wob = Math.sin(now * 18 + bm.wiggle) > 0 ? 1 : 0; ctx.fillRect(Math.round(bm.x) - 1 + wob, Math.round(bm.y), 1, 2); ctx.fillRect(Math.round(bm.x) - wob, Math.round(bm.y) + 2, 1, 2);
  }

  // פיצוצים וניקוד צף
  for (const bl of g.blasts) {
    if (bl.text) { ctx.fillStyle = "#ffd23f"; ctx.font = "bold 8px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(bl.text, bl.x, bl.y + 3); continue; }
    ctx.fillStyle = bl.big ? "#fb7185" : "#fff1a8";
    const rad = bl.big ? 9 : 5;
    for (let k = 0; k < 8; k++) { const ang = (k / 8) * Math.PI * 2 + now; ctx.fillRect(Math.round(bl.x + Math.cos(ang) * rad), Math.round(bl.y + Math.sin(ang) * rad * 0.8), bl.big ? 2 : 1, bl.big ? 2 : 1); }
  }

  // נשק פעיל + זמן שנותר
  if (g.weapon !== "single" && g.state === "play") {
    const look = POWER_LOOK[g.weapon];
    ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(W - 46, H - 5, 40, 2);
    ctx.fillStyle = look.color; ctx.fillRect(W - 46, H - 5, (40 * g.weaponT) / WEAPON_TIME, 2);
    ctx.textAlign = "right"; ctx.font = "bold 7px system-ui, sans-serif"; ctx.fillText(look.name, W - 6, H - 9);
  }

  ctx.textAlign = "center";
  const say = (t: string, y: number, size = 12, color = "#ffd23f") => { ctx.fillStyle = color; ctx.font = `bold ${size}px system-ui, sans-serif`; ctx.fillText(t, W / 2, y); };
  if (g.state === "ready") {
    if (g.stage === "bonus") { say("מטר חלליות!", SHIELD_Y - 30); say("פגעו בכמה שיותר — הן לא יורות", SHIELD_Y - 16, 8, "rgba(255,255,255,.85)"); }
    else if (g.stage === "boss") { say(`שלב ${g.level}`, SHIELD_Y - 30); say("ספינת-האם מתקרבת! היזהרו מהקרן", SHIELD_Y - 16, 8, "#fb7185"); }
    else {
      say(`שלב ${g.level}: ${THEMES[g.theme ?? 0].name}`, SHIELD_Y - 30);
      const th = THEMES[g.theme ?? 0];
      const tip = th.armorRow >= 0 ? "לחייזרים עם קסדה צריך שתי פגיעות" : th.wave ? "המערך מתנדנד והפצצות מהירות יותר" : g.level >= 2 ? "חייזרים מתנתקים וצוללים — פגיעה בהם שווה פי 3" : "";
      if (tip) say(tip, SHIELD_Y - 16, 8, "rgba(255,255,255,.85)");
    }
  }
  if (g.state === "cleared") say(g.stage === "boss" ? "ספינת-האם הושמדה!" : "כל הכבוד!", SHIELD_Y - 20);
  if (g.state === "bonus-result") {
    const perfect = g.bonusHits === g.raiders.length;
    say(`פגעתם ב-${g.bonusHits} מתוך ${g.raiders.length}`, SHIELD_Y - 34);
    say(perfect ? "מושלם! +5,000" : `${(g.bonusHits * 100).toLocaleString("he-IL")} נקודות`, SHIELD_Y - 18, perfect ? 13 : 10, perfect ? "#fde68a" : "#fff");
  }
}

/* ---------------- צלילים שמחים ועדינים (מסונתזים, מקוריים) ---------------- */
class Sound {
  ctx: AudioContext | null = null;
  muted = false;
  private bus: GainNode | null = null;
  private beat = 0;
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (C) {
        this.ctx = new C();
        const lp = this.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 4200;
        const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
        this.bus = this.ctx.createGain(); this.bus.gain.value = 2.4;
        const dl = this.ctx.createDelay(1); dl.delayTime.value = 0.11;
        const fb = this.ctx.createGain(); fb.gain.value = 0.2;
        const wet = this.ctx.createGain(); wet.gain.value = 0.14;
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
  /** צליל קסילופון: סינוס עם הרמוניות עדינות */
  private pluck(freq: number, vol = 0.06, delay = 0, decay = 0.3) {
    this.tone(freq, decay, vol, undefined, delay);
    this.tone(freq * 2, decay * 0.6, vol * 0.28, undefined, delay);
    this.tone(freq * 4.01, decay * 0.3, vol * 0.08, undefined, delay);
  }
  private tune(notes: [number, number][], beat: number, vol: number, delay = 0, decay = 0.35) {
    let t = delay;
    for (const [n, len] of notes) { if (n) this.pluck(this.midi(n), vol, t, decay); t += len * beat; }
  }
  /** "פיו" רך ביריה */
  shoot() { this.tone(1150, 0.11, 0.035, 520); }
  /** פגיעה בחייזר: "פופ" של בועה + צליל קסילופון */
  /** פגיעה בשריון: "טינג" מתכתי קטן */
  armor() { this.pluck(this.midi(96), 0.045, 0, 0.12); this.tone(1800, 0.05, 0.02, 1400); }
  hit() { this.tone(500, 0.06, 0.06, 1100); this.pluck(this.midi(84), 0.06, 0.01, 0.18); }
  /** צעדי המערך: שני צלילי בס רכים לסירוגין */
  step() { this.beat = 1 - this.beat; this.pluck(this.midi(this.beat ? 45 : 40), 0.05, 0, 0.16); }
  ufo() { this.tone(700, 0.5, 0.025, 980); this.tone(980, 0.5, 0.025, 700, 0.5); }
  ufoHit() { this.tune([[84, 1], [88, 1], [91, 1], [96, 2]], 0.06, 0.06); }
  /** פגיעה בתותח: "וואה-וואה" מצויר */
  playerHit() { [67, 65, 62].forEach((n, i) => this.tone(this.midi(n) * 1.03, 0.28, 0.05, this.midi(n), i * 0.3)); }
  level() { this.tune([[72, 1], [76, 1], [79, 1], [84, 2], [79, 1], [84, 3]], 0.1, 0.065); this.tune([[48, 3], [55, 3], [60, 3]], 0.1, 0.07, 0, 0.6); }
  extra() { this.tune([[84, 1], [88, 1], [91, 1], [96, 2]], 0.06, 0.06); }
  over() { this.tune([[67, 2], [64, 2], [60, 2], [55, 4]], 0.13, 0.06); }
  start() { this.tune([[72, 1], [79, 1], [76, 1], [84, 1], [79, 1], [88, 2], [86, 1], [84, 3]], 0.1, 0.06); this.tune([[48, 4], [43, 4], [48, 4]], 0.1, 0.06, 0, 0.5); }
  powerup() { this.tune([[79, 1], [83, 1], [86, 1], [91, 1], [95, 2]], 0.045, 0.06); }
  shieldBreak() { this.tone(1800, 0.25, 0.04, 400, 0, "triangle"); this.pluck(this.midi(93), 0.05, 0.05, 0.2); }
  dive() { this.tone(1100, 0.5, 0.022, 420); }
  bonusStart() { this.tune([[79, 1], [83, 1], [86, 1], [91, 1], [86, 1], [91, 1], [95, 2]], 0.075, 0.055); }
  bonusEnd() { this.tune([[86, 1], [83, 1], [86, 2]], 0.09, 0.06); }
  perfect() { this.tune([[84, 1], [88, 1], [91, 1], [96, 2], [0, 1], [91, 1], [96, 4]], 0.1, 0.07); this.tune([[48, 4], [55, 4], [60, 4]], 0.1, 0.07, 0, 0.7); }
  bossStart() { this.tune([[45, 2], [44, 2], [45, 2], [41, 4]], 0.16, 0.08, 0, 0.6); this.tone(110, 1.4, 0.03, 55, 0, "triangle"); }
  bossHit() { this.tone(1300, 0.04, 0.025, 900, 0, "square"); }
  bossDown() { this.tone(140, 1.1, 0.1, 30); this.tune([[72, 1], [76, 1], [79, 1], [84, 2], [0, 1], [79, 1], [84, 1], [88, 4]], 0.1, 0.07, 0.6); this.tune([[48, 4], [55, 4], [60, 6]], 0.1, 0.07, 0.6, 0.7); }
  /** טעינת קרן: צליל עולה ומאיים */
  beamCharge() { this.tone(200, 0.9, 0.035, 900, 0, "triangle"); }
  beam() { this.tone(520, 0.45, 0.05, 300, 0, "sawtooth"); }
  silence() { if (this.ctx?.state === "running") void this.ctx.suspend(); }
}

type Phase = "intro" | "running" | "paused" | "over";

function loadSave(): Game | null {
  try {
    const o = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
    if (!o || o.v !== SAVE_VERSION || !Array.isArray(o.aliens) || !Array.isArray(o.shields) || !(o.lives > 0) || o.state === "over" || !Number.isFinite(o.score)) return null;
    o.fireHeld = false; o.player.move = 0;
    return o as Game;
  } catch { return null; }
}

export function SpaceInvasion() {
  // שיא האתר (משותף לכל המשחקים מכל המכשירים) וזמן משחק — לבדיקת סבירות בשרת
  const site = useSiteRecord("space-invasion");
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
      ({ shoot: () => s.shoot(), hit: () => s.hit(), armor: () => s.armor(), "ufo-hit": () => s.ufoHit(), "player-hit": () => s.playerHit(), step: () => s.step(), level: () => s.level(), ufo: () => s.ufo(), "extra-life": () => s.extra(), over: () => s.over(), powerup: () => s.powerup(), "shield-break": () => s.shieldBreak(), dive: () => s.dive(), "bonus-start": () => s.bonusStart(), "bonus-end": () => s.bonusEnd(), perfect: () => s.perfect(), "boss-start": () => s.bossStart(), "boss-hit": () => s.bossHit(), "boss-down": () => s.bossDown(), "beam-charge": () => s.beamCharge(), beam: () => s.beam() })[e]();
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
        <span className="flex items-center gap-0.5" aria-label={`חיים: ${hud.lives}`}>{Array.from({ length: Math.max(0, Math.min(5, hud.lives)) }, (_, i) => <span key={i} className="h-3 w-3 rounded-[4px] bg-royal shadow-[inset_0_-2px_0_#ffd23f]" />)}</span>
        <span className="flex items-center gap-1">
          <button type="button" onClick={() => { sound.current?.unlock(); setMuted((m) => !m); }} aria-label={muted ? "הפעלת צליל" : "השתקה"} className="grid h-8 w-8 place-items-center rounded-xl bg-royal/[0.06] text-royal"><SoundIcon muted={muted} /></button>
          <button type="button" onClick={togglePause} disabled={phase === "intro" || phase === "over"} aria-label={phase === "paused" ? "המשך" : "הפסקה"} className="grid h-8 w-8 place-items-center rounded-xl bg-royal/[0.06] text-[12px] font-black text-royal disabled:opacity-40">{phase === "paused" ? "▶" : "❚❚"}</button>
        </span>
      </div>

      <div className="relative mx-auto overflow-hidden rounded-[22px] shadow-[0_20px_44px_-22px_rgba(11,26,63,.9)] ring-1 ring-royal/20" style={{ maxWidth: `min(460px, calc((100svh - 350px) * ${W / H}))` }}>
        <canvas ref={canvas} width={W * SCALE} height={H * SCALE} className="block w-full touch-none bg-[#0b1a3f]" style={{ aspectRatio: `${W} / ${H}`, imageRendering: "pixelated" }} aria-label="מסך המשחק" />
        {phase === "over" && recordOpen && beatsRecord(site.enabled, site.record, hud.score) && (
          <NewRecordForm game="space-invasion" score={hud.score} seconds={played.current} previous={site.record} onDone={(r) => { if (r) site.setRecord(r); setRecordOpen(false); }} />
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
              <span className="block text-[30px] font-black text-gold">{phase === "over" ? "המשחק נגמר" : phase === "paused" ? "הפסקה" : "פלישת חלל"}</span>
              {phase === "over" && <span className="mt-1 block text-[16px] font-bold">ניקוד: {hud.score}</span>}
              {phase === "over" && site.record && <span className="mt-1 block text-[13px] font-bold text-white/80">🏆 שיא האתר: {site.record.score.toLocaleString("he-IL")} · {site.record.name}</span>}
              <span className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-[17px] font-black text-navy shadow-[0_4px_0_#b98c00]">
                ▶ {phase === "paused" ? "המשך" : phase === "over" ? "משחק חדש" : "התחלה"}
              </span>
              {phase === "intro" && <span className="mt-4 block px-6 text-[13px] leading-relaxed text-white/80">עצרו את הפלישה לפני שהחייזרים נוחתים. בכל מחזור: שני שלבי פלישה, מטר חלליות וספינת-אם. אספו קפסולות — ירי כפול, לייזר חודר, ירי מהיר, תיקון מחסות ומגן. גררו אצבע בחצי התחתון של המסך — וכל עוד האצבע על המסך, התותח יורה.</span>}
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

/**
 * קוביית מגע לירי: כמו משטח מגע במחשב נייד — התותח זז באותה מידה שהאצבע זזה (ביחס קבוע),
 * וכל עוד האצבע על הקובייה התותח יורה. אצבע אחת בלבד.
 */
const GAIN = 1.215; // יחידות משחק לכל פיקסל גרירה (10% פחות רגיש מ-1.35)
export function ShooterPad({ onDown, onMove, onMoveY, onUp, active, label }: { onDown: () => void; onMove: (dx: number) => void; onMoveY?: (dyFromStart: number) => void; onUp: () => void; active: boolean; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const knobEl = useRef<HTMLSpanElement>(null);
  const finger = useRef<{ id: number; x: number } | null>(null);
  const [lit, setLit] = useState<"left" | "right" | "none">("none");
  const [firing, setFiring] = useState(false);
  const litTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // העיגול בקובייה מראה את תנועת האצבע מנקודת ההתחלה — גם כשהאצבע בכל מקום בחצי התחתון של המסך
  const start = useRef<{ x: number; y: number } | null>(null);
  const place = (x: number, y: number) => {
    const r = ref.current?.getBoundingClientRect(), k = knobEl.current, s = start.current;
    if (!r || !k || !s) return;
    k.style.opacity = "1";
    const kx = Math.min(r.width - 20, Math.max(20, r.width / 2 + (x - s.x) * 0.8)), ky = Math.min(r.height - 20, Math.max(20, r.height / 2 + (y - s.y) * 0.8));
    k.style.transform = `translate(${kx - 20}px, ${ky - 20}px)`;
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    if (finger.current) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    finger.current = { id: e.pointerId, x: e.clientX };
    start.current = { x: e.clientX, y: e.clientY };
    place(e.clientX, e.clientY);
    setFiring(true);
    onDown();
  };
  const move = (e: React.PointerEvent) => {
    const f = finger.current;
    if (!f || f.id !== e.pointerId) return;
    const native = e.nativeEvent as PointerEvent;
    const pts = native.getCoalescedEvents?.().length ? native.getCoalescedEvents() : [native];
    let dx = 0;
    for (const pt of pts) { dx += pt.clientX - f.x; f.x = pt.clientX; }
    if (dx) {
      onMove(dx * GAIN);
      const d = dx > 0 ? "right" : "left";
      setLit(d);
      if (litTimer.current) clearTimeout(litTimer.current);
      litTimer.current = setTimeout(() => setLit("none"), 160);
    }
    if (onMoveY && start.current) onMoveY(e.clientY - start.current.y);
    place(e.clientX, e.clientY);
  };
  const up = (e: React.PointerEvent) => {
    if (finger.current?.id !== e.pointerId) return;
    finger.current = null; setFiring(false); onUp();
    if (knobEl.current) knobEl.current.style.opacity = "0";
  };

  const arrow = { left: "M15 6l-6 6 6 6", right: "M9 6l6 6-6 6" };
  return (
    <><TouchSurface active={active} onDown={down} onMove={move} onUp={up} label={label ?? "משטח שליטה — גררו ימינה ושמאלה בכל מקום בחצי התחתון של המסך; אצבע על המסך יורה"} /><div
      ref={ref}
      role="group"
      aria-label={label ?? "קוביית שליטה — גררו ימינה ושמאלה, אצבע על הקובייה יורה"}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      dir="ltr"
      className="pad relative h-[128px] w-[128px] touch-none select-none overflow-hidden rounded-[26px]"
    >
      <span className="absolute inset-x-8 top-1/2 h-px bg-royal/15" aria-hidden />
      {(["left", "right"] as const).map((d) => (
        <span key={d} aria-hidden className={`absolute top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full transition-colors ${d === "left" ? "left-1" : "right-1"} ${lit === d ? "bg-gold text-navy" : "text-royal/60"}`}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d={arrow[d]} /></svg>
        </span>
      ))}
      {/* מחוון ירי */}
      <span aria-hidden className={`absolute left-1/2 top-3 grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full transition-colors ${firing ? "bg-gold text-navy" : "text-royal/50"}`}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 4v6M12 14v6M4 12h6M14 12h6" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /></svg>
      </span>
      <span ref={knobEl} aria-hidden className="pointer-events-none absolute left-0 top-0 h-10 w-10 rounded-full bg-royal/25 opacity-0 ring-2 ring-royal/40 transition-opacity duration-100" />
    </div></>
  );
}
