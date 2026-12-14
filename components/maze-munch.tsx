"use client";

import { menuCovering } from "@/lib/menu-cover";
import { SoundIcon } from "@/components/sound-icon";
import { useCallback, useEffect, useRef, useState } from "react";
import { TouchSurface } from "@/components/touch-surface";
import { NewRecordForm, RecordHud, beatsRecord, useSiteRecord } from "@/components/game-record";
import { COIN_TIME, COLS, ITEM_TIME, MAZE_NAMES, ROWS, deserializeGame, mazeOf, newGame, serializeGame, setWant, step, type Dir, type Event, type Game, type ItemType } from "@/lib/maze-game";

/**
 * "מבוך הזלילה" — מסך המשחק: ציור ב-canvas, דמויות מקוריות (רובוט "זוללון" ורודפים-כוכבים),
 * צלילים מקוריים מסונתזים (Web Audio), ושליטה: חיצים/WASD, החלקה על המסך וכפתורי כיוון גדולים.
 */

const T = 20; // גודל משבצת בפיקסלים לוגיים
const W = COLS * T, H = ROWS * T;
const HI_KEY = "maze-munch-hi";
const SAVE_KEY = "maze-munch-save";
const totalDots = (m: string[]) => m.join("").split("").filter((ch) => ch === "." || ch === "o").length;

/* ---------------- צלילי ארקייד מקוריים (Web Audio) ----------------
 * כל הצלילים מסונתזים כאן — קסילופון, בועות, משרוקיות ו"בוינג" — צלילים שמחים, ילדותיים ונעימים.
 * הלחנים והצלילים מקוריים ואינם מועתקים ממשחק קיים.
 */
type Loop = "none" | "siren" | "fright" | "eyes";
class Sound {
  ctx: AudioContext | null = null;
  muted = false;
  private bus: GainNode | null = null;
  private tick = 0;
  private loopKind: Loop = "none";
  private loopOsc: OscillatorNode | null = null;
  private loopLfo: OscillatorNode | null = null;
  private loopLfoGain: GainNode | null = null;
  private loopGain: GainNode | null = null;
  private loopK = -1;
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (C) {
        this.ctx = new C();
        // ערוץ ראשי: מסנן עדין + מדחס — צליל "קופסת ארקייד" אחיד ולא צורם
        const lp = this.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 4200; lp.Q.value = 0.4;
        const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
        this.bus = this.ctx.createGain(); this.bus.gain.value = 2.4;
        // הד קצר ועדין — מוסיף חום ומרכך את הקצוות
        const dl = this.ctx.createDelay(1); dl.delayTime.value = 0.11;
        const fb = this.ctx.createGain(); fb.gain.value = 0.22;
        const wet = this.ctx.createGain(); wet.gain.value = 0.16;
        this.bus.connect(lp);
        lp.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(comp);
        lp.connect(comp).connect(this.ctx.destination);
      }
    }
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }
  private tone(freq: number, dur: number, type: OscillatorType = "triangle", vol = 0.06, slideTo?: number, delay = 0, attack = 0.012) {
    if (this.muted || !this.ctx || !this.bus) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.bus); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  /** צליל "קסילופון/תיבת נגינה": סינוס עם הרמוניות עדינות, הקשה רכה ודעיכה מהירה */
  private pluck(freq: number, vol = 0.06, delay = 0, decay = 0.3) {
    if (this.muted || !this.ctx || !this.bus) return;
    const t0 = this.ctx.currentTime + delay;
    for (const [mul, v] of [[1, 1], [2, 0.28], [4.01, 0.08]] as const) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = "sine"; o.frequency.value = freq * mul;
      const d = decay / (mul > 1 ? mul * 0.8 : 1);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol * v, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g).connect(this.bus); o.start(t0); o.stop(t0 + d + 0.02);
    }
  }
  private midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
  /** מנגינה בצלילי קסילופון: [תו MIDI או 0 להפסקה, אורך בפעימות] */
  private tune(notes: [number, number][], beat: number, vol: number, delay = 0, decay = 0.35) {
    let t = delay;
    for (const [n, len] of notes) { if (n) this.pluck(this.midi(n), vol, t, decay); t += len * beat; }
  }
  /** גלישת "משרוקית" מצחיקה עם רטט קל */
  private whistle(from: number, to: number, dur: number, vol = 0.05, delay = 0, wobble = 0) {
    if (this.muted || !this.ctx || !this.bus) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(from, t0); o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    let lfo: OscillatorNode | null = null;
    if (wobble) { lfo = this.ctx.createOscillator(); const lg = this.ctx.createGain(); lfo.frequency.value = 7; lg.gain.value = wobble; lfo.connect(lg).connect(o.frequency); lfo.start(t0); lfo.stop(t0 + dur + 0.05); }
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03);
    g.gain.setValueAtTime(vol, t0 + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.bus); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  /**
   * אכילת נקודה: "בלופ" קטן וברור — בועה שעולה + צליל קסילופון,
   * שמטייל בסולם פנטטוני עולה-יורד, כך שרצף אכילה נשמע כמו מנגינה קטנה ושמחה.
   */
  pellet() {
    const scale = [72, 74, 76, 79, 81, 84, 81, 79, 76, 74];
    const n = scale[this.tick % scale.length]; this.tick++;
    this.tone(this.midi(n) * 0.75, 0.05, "sine", 0.07, this.midi(n) * 1.5, 0, 0.003);
    this.pluck(this.midi(n), 0.075, 0.012, 0.16);
  }
  /** אבן זהב: משרוקית עולה + נצנוצים */
  power() { this.whistle(380, 1150, 0.32, 0.055, 0, 18); this.tune([[84, 1], [88, 1], [91, 1], [96, 1]], 0.05, 0.045, 0.3, 0.25); }
  /** אכילת כוכב: "בוינג" קפיצי ומצחיק */
  eatChaser() {
    if (this.muted || !this.ctx || !this.bus) return;
    const t0 = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(180, t0); o.frequency.exponentialRampToValueAtTime(520, t0 + 0.12);
    lfo.frequency.value = 16; lg.gain.setValueAtTime(90, t0); lg.gain.exponentialRampToValueAtTime(1, t0 + 0.45);
    lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.48);
    o.connect(g).connect(this.bus); o.start(t0); lfo.start(t0); o.stop(t0 + 0.5); lfo.stop(t0 + 0.5);
    this.tune([[79, 1], [84, 1]], 0.07, 0.04, 0.12, 0.25);
  }
  bonus() { this.tune([[84, 1], [88, 1], [91, 1], [96, 1], [91, 1], [96, 2]], 0.06, 0.055); }
  /** פסילה: "וואה-וואה-וואה-וואאאה" מצויר ועצוב-מצחיק */
  death() {
    [67, 66, 65].forEach((n, i) => this.whistle(this.midi(n) * 1.03, this.midi(n), 0.26, 0.05, i * 0.3));
    this.whistle(this.midi(64), this.midi(64) * 0.97, 0.75, 0.05, 0.9, 10);
  }
  /** סיום שלב: מנגינת ניצחון קופצנית */
  level() {
    this.tune([[72, 1], [76, 1], [79, 1], [84, 1], [0, 1], [79, 1], [84, 3]], 0.11, 0.065);
    this.tune([[48, 3], [55, 3], [60, 3]], 0.11, 0.07, 0, 0.6);
  }
  /** מנגינת פתיחה מקורית וקופצנית — כשתי שניות, כמו זמן ה"היכונו" */
  start() {
    this.tune([[72, 1], [76, 1], [79, 1], [76, 1], [81, 1], [79, 1], [76, 2], [74, 1], [77, 1], [81, 1], [77, 1], [79, 1], [83, 1], [84, 2]], 0.1, 0.06);
    this.tune([[48, 2], [55, 2], [53, 2], [55, 2], [50, 2], [53, 2], [55, 2], [48, 2]], 0.1, 0.06, 0, 0.5);
  }
  coin() { this.pluck(this.midi(91 + Math.floor(Math.random() * 3) * 2), 0.035, 0, 0.12); }
  item() { this.tune([[79, 1], [83, 1], [86, 1], [91, 1], [95, 2]], 0.045, 0.06); }
  shieldBreak() { this.tone(1800, 0.25, "triangle", 0.04, 400); this.pluck(this.midi(93), 0.05, 0.05, 0.2); }
  allFour() { this.tune([[84, 1], [88, 1], [91, 1], [96, 1], [100, 3]], 0.07, 0.065); }
  bonusEnd() { this.tune([[86, 1], [83, 1], [86, 2]], 0.09, 0.06); }
  perfect() { this.tune([[84, 1], [88, 1], [91, 1], [96, 2], [0, 1], [91, 1], [96, 4]], 0.1, 0.07); this.tune([[48, 4], [55, 4], [60, 4]], 0.1, 0.07, 0, 0.7); }
  extra() { this.tune([[84, 1], [88, 1], [91, 1], [96, 2], [91, 1], [96, 3]], 0.06, 0.06); }

  /**
   * צליל רקע רציף:
   * siren — סירנה עולה-יורדת, מואצת וגבוהה יותר ככל שנשארות פחות נקודות;
   * fright — רטט מהיר כשהכוכבים פגיעים; eyes — סוויפים חוזרים כשכוכב שנאכל חוזר לבית.
   */
  setLoop(kind: Loop, intensity = 0) {
    if (!this.ctx || !this.bus) return;
    if (this.muted || kind === "siren") kind = "none"; // בלי סירנת רקע — שקט נעים בין הצלילים
    const now = this.ctx.currentTime;
    if (kind !== this.loopKind) {
      if (this.loopOsc) {
        const o = this.loopOsc, l = this.loopLfo;
        this.loopGain?.gain.setTargetAtTime(0, now, 0.06);
        o.stop(now + 0.35); l?.stop(now + 0.35);
        this.loopOsc = this.loopLfo = null; this.loopGain = this.loopLfoGain = null;
      }
      this.loopKind = kind; this.loopK = -1;
      if (kind === "none") return;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain();
      o.type = "sine";
      lfo.type = kind === "eyes" ? "triangle" : "sine";
      lfo.connect(lg).connect(o.frequency);
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.013, now + 0.25);
      o.connect(g).connect(this.bus); o.start(now); lfo.start(now);
      this.loopOsc = o; this.loopLfo = lfo; this.loopLfoGain = lg; this.loopGain = g;
    }
    const o = this.loopOsc, lfo = this.loopLfo, lg = this.loopLfoGain;
    if (!o || !lfo || !lg) return;
    const k = Math.max(0, Math.min(1, intensity));
    // עדכון רק כשמשהו השתנה (הלולאה קוראת לזה בכל פריים)
    if (Math.abs(k - this.loopK) < 0.02 && this.loopK >= 0) return;
    this.loopK = k;
    if (kind === "fright") { o.frequency.setTargetAtTime(330, now, 0.05); lg.gain.setTargetAtTime(40, now, 0.05); lfo.frequency.setTargetAtTime(4, now, 0.05); }
    else { o.frequency.setTargetAtTime(700, now, 0.05); lg.gain.setTargetAtTime(200, now, 0.05); lfo.frequency.setTargetAtTime(3, now, 0.05); }
  }
  /** יציאה מהמשחק: עוצרים מיד כל צליל ומשהים את מנוע השמע */
  silence() { this.setLoop("none"); if (this.ctx?.state === "running") void this.ctx.suspend(); }
}

/* ---------------- ציור ---------------- */

const isWallAt = (m: string[], r: number, c: number) => r >= 0 && r < ROWS && c >= 0 && c < COLS && m[r][c] === "#";

/** קירות: קו מעוגל כפול (זוהר) לאורך גבולות הקירות */
/** מבוך בסגנון ארקייד קלאסי: קירות כפסים מלאים ושטוחים (בלי זוהר), פינות מעוגלות וגושים מלאים — בצבעי האתר */
function drawMaze(ctx: CanvasRenderingContext2D, m: string[]) {
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  const w = T * 0.56;
  const bars = (lw: number, color: string, dx = 0, dy = 0) => {
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    ctx.beginPath();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (!isWallAt(m, r, c)) continue;
      const x = c * T + T / 2 + dx, y = r * T + T / 2 + dy;
      ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y);
      if (isWallAt(m, r, c + 1)) { ctx.moveTo(x, y); ctx.lineTo(x + T, y); }
      if (isWallAt(m, r + 1, c)) { ctx.moveTo(x, y); ctx.lineTo(x, y + T); }
    }
    ctx.stroke();
  };
  // גוף הקיר, ומילוי של גושים (2×2 קירות) כדי שלא יישארו חורים
  bars(w, "#2a59c0");
  ctx.fillStyle = "#2a59c0";
  for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) {
    if (isWallAt(m, r, c) && isWallAt(m, r, c + 1) && isWallAt(m, r + 1, c) && isWallAt(m, r + 1, c + 1)) ctx.fillRect(c * T + T / 2, r * T + T / 2, T, T);
  }
  // הבלטה עדינה: קו בהיר דק בצד העליון של כל פס
  bars(2, "rgba(159,192,255,.55)", 0, -w / 2 + 1.5);
  // שער הבית
  ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 3; ctx.lineCap = "butt";
  ctx.beginPath(); ctx.moveTo(9 * T + 2, 8 * T + T / 2); ctx.lineTo(10 * T - 2, 8 * T + T / 2); ctx.stroke();
  ctx.restore();
}

/** כיתוב בפיקסלים (כמו בארקייד): מציירים קטן על קנבס צדדי ומגדילים בלי החלקה */
const pixCache = new Map<string, HTMLCanvasElement>();
function pixelText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, color: string, scale = 3, size = 9) {
  const key = `${text}|${color}|${size}`;
  let c = pixCache.get(key);
  if (!c) {
    c = document.createElement("canvas");
    const g0 = c.getContext("2d")!; g0.font = `900 ${size}px Heebo, sans-serif`;
    const tw = Math.ceil(g0.measureText(text).width) + 4;
    c.width = tw; c.height = size + 6;
    const g = c.getContext("2d")!; g.font = `900 ${size}px Heebo, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.direction = "rtl";
    g.fillStyle = color; g.fillText(text, tw / 2, c.height / 2);
    // סף אלפא — פיקסלים חדים, בלי החלקה
    const img = g.getImageData(0, 0, c.width, c.height); for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > 110 ? 255 : 0; g.putImageData(img, 0, 0);
    pixCache.set(key, c);
  }
  const was = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(c, Math.round(cx - (c.width * scale) / 2), Math.round(cy - (c.height * scale) / 2), c.width * scale, c.height * scale);
  ctx.imageSmoothingEnabled = was;
}

/* ---------- מבט טבעי: העיניים מביטות לכיוון התנועה, ומדי פעם "קופצות" (סקאדה) אל רודף קרוב או סתם מסביב, וממצמצות ---------- */
const gaze = { x: 0, y: 0, tx: 0, ty: 0, until: 0, next: 1.5, blink: 0, nextBlink: 3 };
function updateGaze(g: Game, now: number, dx: number, dy: number) {
  if (now > gaze.next) {
    // מבט חטוף: 60% אל הרודף הקרוב (אם קרוב), אחרת לכיוון אקראי
    const p = g.player;
    let best: { x: number; y: number } | null = null, bd = 7;
    for (const ch of g.chasers) { if (ch.mode === "house" || ch.mode === "eyes") continue; const d = Math.hypot(ch.x - p.x, ch.y - p.y); if (d < bd) { bd = d; best = ch; } }
    if (best && Math.random() < 0.6) { const d = Math.hypot(best.x - p.x, best.y - p.y) || 1; gaze.tx = (best.x - p.x) / d; gaze.ty = (best.y - p.y) / d; }
    else { const a = Math.random() * Math.PI * 2; gaze.tx = Math.cos(a) * 0.9; gaze.ty = Math.sin(a) * 0.9; }
    gaze.until = now + 0.35 + Math.random() * 0.5;
    gaze.next = now + 1.2 + Math.random() * 2.2;
  }
  const tx = now < gaze.until ? gaze.tx : dx * 0.85, ty = now < gaze.until ? gaze.ty : dy * 0.85;
  // תנועת עין מהירה ורכה (כמו סקאדה אמיתית) — מתקרבים ליעד בכל פריים
  gaze.x += (tx - gaze.x) * 0.32; gaze.y += (ty - gaze.y) * 0.32;
  if (now > gaze.nextBlink) { gaze.blink = now + 0.13; gaze.nextBlink = now + 2.5 + Math.random() * 3.5; }
}

/** פאצ'י: כדור כחול עם טבעת זהב, עיניים גדולות שמביטות מסביב בתנועות טבעיות, ופה קטן ועגול שנפתח כשאוכלים */
function drawPlayer(ctx: CanvasRenderingContext2D, g: Game, dying: number, now: number) {
  const p = g.player, x = p.x * T, y = p.y * T;
  const d: Dir = p.dir === "none" ? p.want : p.dir;
  const [dx, dy] = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1], none: [0, 0] }[d];
  const s = T * 0.5 * (1 - dying);
  if (s <= 0.5) return;
  updateGaze(g, now, dx, dy);
  ctx.save(); ctx.translate(x, y); ctx.rotate(dying * Math.PI * 3);
  const grd = ctx.createRadialGradient(-s * 0.35, -s * 0.4, 1, 0, 0, s * 1.15);
  grd.addColorStop(0, "#8db4ff"); grd.addColorStop(0.55, "#3f6fd0"); grd.addColorStop(1, "#1d4aa8");
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 2; ctx.stroke(); // טבעת זהב
  const blinking = now < gaze.blink || dying > 0.3;
  for (const ex of [-s * 0.36, s * 0.36]) {
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(ex, -s * 0.22, s * 0.3, s * (blinking ? 0.05 : 0.36), 0, 0, Math.PI * 2); ctx.fill();
    if (!blinking) {
      ctx.fillStyle = "#1d4aa8"; ctx.beginPath(); ctx.arc(ex + gaze.x * s * 0.14, -s * 0.22 + gaze.y * s * 0.17, s * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.beginPath(); ctx.arc(ex + gaze.x * s * 0.14 - s * 0.05, -s * 0.28 + gaze.y * s * 0.17, s * 0.05, 0, Math.PI * 2); ctx.fill();
    }
  }
  const open = Math.abs(Math.sin(p.mouth));
  ctx.fillStyle = "#13306e"; ctx.beginPath(); ctx.ellipse(dx * s * 0.12, s * 0.42 + dy * s * 0.06, s * 0.22, s * (0.06 + open * 0.16), 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** רודף: כוכב מסתובב עם עיניים; פגיע — כחול-חיוור ומהבהב; "eyes" — רק עיניים שחוזרות הביתה */
function drawChaser(ctx: CanvasRenderingContext2D, g: Game, i: number, now: number) {
  const ch = g.chasers[i], x = ch.x * T, y = ch.y * T, s = T * 0.48;
  ctx.save(); ctx.translate(x, y);
  const eyesOnly = ch.mode === "eyes";
  if (!eyesOnly) {
    const fright = ch.mode === "fright";
    const flash = fright && g.fright < 2 && Math.floor(now * 6) % 2 === 0;
    const frozen = g.effects?.freeze > 0 && !fright;
    const color = fright ? (flash ? "#f5f7ff" : "#7d8fd6") : frozen ? "#bae6fd" : ch.color;
    ctx.save(); ctx.rotate(frozen ? i : now * (fright ? 1 : 2.4) + i);
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 10;
    ctx.beginPath();
    for (let k = 0; k < 16; k++) { const rr = k % 2 ? s * 0.62 : s; const a = (k / 16) * Math.PI * 2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
    if (fright) { ctx.strokeStyle = flash ? "#d6182a" : "#fff"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.3); for (let k = 0; k < 4; k++) ctx.lineTo(-s * 0.4 + (k + 1) * s * 0.2, s * (k % 2 ? 0.3 : 0.15)); ctx.stroke(); }
  }
  // עיניים מסתכלות לכיוון התנועה
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], none: [0, 0] }[ch.dir];
  if (ch.mode !== "fright") {
    for (const ex of [-s * 0.3, s * 0.3]) {
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, -s * 0.12, s * 0.24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#13306e"; ctx.beginPath(); ctx.arc(ex + dx * s * 0.1, -s * 0.12 + dy * s * 0.1, s * 0.12, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.fillStyle = "#fff"; for (const ex of [-s * 0.25, s * 0.25]) { ctx.beginPath(); ctx.arc(ex, -s * 0.15, s * 0.09, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

/** פריטים: צבע + אייקון מצויר */
const ITEM_LOOK: Record<ItemType, { color: string }> = { speed: { color: "#fb923c" }, freeze: { color: "#7dd3fc" }, magnet: { color: "#f472b6" }, shield: { color: "#22d3ee" } };
function drawItem(ctx: CanvasRenderingContext2D, type: ItemType, x: number, y: number, now: number, fading: boolean, scale = 1) {
  if (fading && Math.floor(now * 8) % 2) return;
  const c = ITEM_LOOK[type].color;
  ctx.save(); ctx.translate(x, y + Math.sin(now * 4) * 1.5 * scale); ctx.scale(scale, scale);
  ctx.fillStyle = "#0b1a3f"; ctx.strokeStyle = c; ctx.lineWidth = 1.6; ctx.shadowColor = c; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.roundRect(-8, -8, 16, 16, 5); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = 1.8; ctx.lineCap = "round";
  ctx.beginPath();
  if (type === "speed") { ctx.moveTo(1.5, -5.5); ctx.lineTo(-3, 0.5); ctx.lineTo(0.5, 0.5); ctx.lineTo(-1.5, 5.5); ctx.lineTo(3.5, -1); ctx.lineTo(0, -1); ctx.closePath(); ctx.fill(); }
  else if (type === "freeze") { for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5); ctx.lineTo(-Math.cos(a) * 5, -Math.sin(a) * 5); } ctx.stroke(); }
  else if (type === "magnet") { ctx.arc(0, -0.5, 4, Math.PI, 0); ctx.moveTo(-4, -0.5); ctx.lineTo(-4, 4.5); ctx.moveTo(4, -0.5); ctx.lineTo(4, 4.5); ctx.stroke(); }
  else { ctx.moveTo(0, -5.5); ctx.lineTo(4.5, -3.5); ctx.lineTo(4, 1); ctx.quadraticCurveTo(3, 4, 0, 5.5); ctx.quadraticCurveTo(-3, 4, -4, 1); ctx.lineTo(-4.5, -3.5); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}

function render(ctx: CanvasRenderingContext2D, g: Game, now: number) {
  ctx.setTransform(2, 0, 0, 2, 0, 0); // הקנבס ברזולוציה כפולה — חד במסכי רטינה
  ctx.fillStyle = "#0b1a3f"; ctx.fillRect(0, 0, W, H);
  drawMaze(ctx, mazeOf(g));
  // נקודות ואבני כוח
  if (g.stage === "coins") {
    // מטבעות זהב מסתובבים
    for (const k of g.pellets) {
      const [r, c] = k.split(",").map(Number), sx = Math.abs(Math.cos(now * 3 + r * 0.7 + c * 0.4));
      ctx.fillStyle = "#f59e0b"; ctx.beginPath(); ctx.ellipse(c * T + T / 2, r * T + T / 2, 4.6 * sx + 0.6, 4.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fde68a"; ctx.beginPath(); ctx.ellipse(c * T + T / 2, r * T + T / 2, 2.6 * sx + 0.3, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.fillStyle = "#ffe9a3";
    for (const k of g.pellets) { const [r, c] = k.split(",").map(Number); ctx.fillRect(Math.round(c * T + T / 2 - 2), Math.round(r * T + T / 2 - 2), 4, 4); }
  }
  if (g.item) drawItem(ctx, g.item.type, g.item.c * T + T / 2, g.item.r * T + T / 2, now, g.item.until - g.t < 3);
  const pulse = 0.75 + Math.sin(now * 6) * 0.25;
  for (const k of g.powers) {
    const [r, c] = k.split(",").map(Number);
    ctx.save(); ctx.fillStyle = "#ffd23f"; ctx.shadowColor = "#ffd23f"; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(c * T + T / 2, r * T + T / 2, 5.5 * pulse, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  // בונוס: יהלום מסתובב
  if (g.bonus) {
    const bx = g.bonus.x * T, by = g.bonus.y * T;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(now * 3) * 0.3);
    ctx.fillStyle = "#2c8f66"; ctx.shadowColor = "#6ee7b7"; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(7, -1); ctx.lineTo(0, 8); ctx.lineTo(-7, -1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#b7f5d8"; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(3, -1); ctx.lineTo(-3, -1); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const dying = g.state === "dying" ? Math.min(1, g.stateT / 1.3) : 0;
  if (g.state !== "dying" || g.stateT < 0.3) g.chasers.forEach((_, i) => drawChaser(ctx, g, i, now));
  // השפעות על הזוללון: מגן, מגנט, טורבו
  if (g.state !== "dying") {
    const px = g.player.x * T, py = g.player.y * T;
    if (g.effects?.magnet > 0) { ctx.strokeStyle = `rgba(244,114,182,${0.35 + 0.2 * Math.sin(now * 8)})`; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(px, py, T * 2.2, now * 2, now * 2 + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    if (g.effects?.speed > 0) { ctx.fillStyle = "rgba(251,146,60,.35)"; const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], none: [0, 0] }[g.player.dir]; for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.arc(px - dx * k * 6, py - dy * k * 6, 6 - k * 1.4, 0, Math.PI * 2); ctx.fill(); } }
  }
  drawPlayer(ctx, g, dying, now);
  if (g.shield && g.state !== "dying") { ctx.strokeStyle = `rgba(34,211,238,${0.6 + 0.3 * Math.sin(now * 6)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(g.player.x * T, g.player.y * T, T * 0.72, 0, Math.PI * 2); ctx.stroke(); }
  // חושך: רואים רק סביב הזוללון (אבן כוח מאירה יותר)
  if (g.stage === "dark" && g.state !== "cleared") {
    const px = g.player.x * T, py = g.player.y * T, rad = T * (g.fright > 0 ? 6.5 : 3.8);
    const dk = ctx.createRadialGradient(px, py, rad * 0.55, px, py, rad);
    dk.addColorStop(0, "rgba(3,7,20,0)"); dk.addColorStop(1, "rgba(3,7,20,.97)");
    ctx.fillStyle = dk; ctx.fillRect(0, 0, W, H);
    // עיני הרודפים זוהרות בחושך
    for (const ch of g.chasers) {
      if (Math.hypot(ch.x * T - px, ch.y * T - py) < rad * 0.6) continue;
      ctx.fillStyle = ch.mode === "fright" ? "#93c5fd" : "#fecaca";
      for (const ex of [-4, 4]) { ctx.beginPath(); ctx.arc(ch.x * T + ex, ch.y * T - 2, 1.8, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  // פריט שנמצא בחושך — זוהר מעל החושך כדי שאפשר יהיה לחפש אותו
  if (g.stage === "dark" && g.item) drawItem(ctx, g.item.type, g.item.c * T + T / 2, g.item.r * T + T / 2, now, g.item.until - g.t < 3);
  // מרוץ מטבעות: שעון
  if (g.stage === "coins" && (g.state === "play" || g.state === "ready")) {
    const k = g.timer / COIN_TIME;
    ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(T, 4, W - 2 * T, 6);
    ctx.fillStyle = k < 0.25 ? "#f43f5e" : "#ffd23f"; ctx.fillRect(T, 4, (W - 2 * T) * k, 6);
  }
  // פריטים פעילים (פינה תחתונה)
  const act = (["speed", "freeze", "magnet"] as const).filter((t) => g.effects?.[t] > 0);
  act.forEach((t, i) => {
    const x = W - T * 1.2 - i * T * 1.6, y = H - T * 0.5;
    drawItem(ctx, t, x, y - 4, now, false, 0.75);
    ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.fillRect(x - 8, y + 5, 16, 2);
    ctx.fillStyle = ITEM_LOOK[t].color; ctx.fillRect(x - 8, y + 5, (16 * g.effects[t]) / ITEM_TIME[t], 2);
  });
  // ניקוד קופץ
  ctx.font = "bold 11px Heebo, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#7ee0ff";
  for (const p of g.popups) ctx.fillText(p.text, p.x * T, p.y * T - 4);
  // הודעות
  ctx.textAlign = "center";
  if (g.state === "ready") {
    const title = g.stage === "coins" ? "מרוץ מטבעות!" : g.stage === "dark" ? "שלב החושך!" : g.level === 1 ? "מוכנים!" : g.level % 2 === 1 ? `מבוך חדש: ${MAZE_NAMES[g.maze]}!` : `שלב ${g.level}`;
    pixelText(ctx, title, W / 2, 11 * T + 10, "#ffd23f", 2, 13);
    const tip = g.stage === "coins" ? `אספו את כל המטבעות ב-${COIN_TIME} שניות` : g.stage === "dark" ? "רואים רק מסביב — ו״צל״ הסגול מצטרף" : g.hunter && g.level === 5 ? "״צל״ הסגול מצטרף — הוא מאיץ כשהוא רחוק" : "";
    if (tip) {
      ctx.font = "700 12px Heebo, sans-serif";
      const tw = ctx.measureText(tip).width + 18;
      ctx.fillStyle = "rgba(11,26,63,.88)"; ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, 13 * T, tw, 20, 10); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.95)"; ctx.fillText(tip, W / 2, 13 * T + 14);
    }
  }
  if (g.state === "bonus-result") {
    const got = g.coinsTotal - g.pellets.size, perfect = g.pellets.size === 0;
    ctx.fillStyle = "rgba(11,26,63,.7)"; ctx.fillRect(T * 2, 10 * T, W - 4 * T, T * 3.4);
    ctx.fillStyle = "#ffd23f"; ctx.font = "900 18px Heebo, sans-serif"; ctx.fillText(`${got} מתוך ${g.coinsTotal} מטבעות`, W / 2, 11 * T + 8);
    ctx.font = "900 15px Heebo, sans-serif"; ctx.fillStyle = perfect ? "#fde68a" : "#fff";
    ctx.fillText(perfect ? `מושלם! +${(5000 + Math.ceil(g.timer) * 100).toLocaleString("he-IL")}` : `${(got * 20).toLocaleString("he-IL")} נקודות`, W / 2, 12 * T + 14);
  }
  if (g.state === "cleared" && Math.floor(now * 4) % 2 === 0) pixelText(ctx, "כל הכבוד!", W / 2, 11 * T + 10, "#ffd23f", 2, 13);
}

/* ---------------- הרכיב ---------------- */

type Phase = "intro" | "running" | "paused" | "over";

export function MazeMunch() {
  // שיא האתר (משותף לכל המשחקים מכל המכשירים) וזמן משחק — לבדיקת סבירות בשרת
  const site = useSiteRecord("maze-munch");
  const played = useRef(0);
  const [recordOpen, setRecordOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game>(newGame());
  const sound = useRef<Sound | null>(null);
  const [phase, setPhase] = useState<Phase>("intro");
  const phaseRef = useRef<Phase>("intro");
  const [hud, setHud] = useState({ score: 0, hi: 0, lives: 3, level: 1 });
  const [muted, setMuted] = useState(false);

  const setP = (p: Phase) => { phaseRef.current = p; setPhase(p); };
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    sound.current = new Sound();
    try {
      const hi = Number(localStorage.getItem(HI_KEY)) || 0;
      setHud((h) => ({ ...h, hi }));
      setMuted(localStorage.getItem("maze-munch-mute") === "1");
      // משחק שנשמר ביציאה הקודמת — מוצג מושהה עם אפשרות להמשיך
      const saved = deserializeGame(localStorage.getItem(SAVE_KEY));
      if (saved) { played.current = Number(localStorage.getItem(SAVE_KEY + "-t")) || 0; game.current = saved; setHud({ score: saved.score, hi: Math.max(hi, saved.score), lives: saved.lives, level: saved.level }); setResumed(true); setP("paused"); }
    } catch { /* ignore */ }
  }, []);
  /** שמירת המשחק הנוכחי (אם הוא באמצע) — נקרא ביציאה מהדף או מהאפליקציה */
  const save = useCallback(() => {
    try {
      const g = game.current;
      if ((phaseRef.current === "running" || phaseRef.current === "paused") && g.state !== "over") { localStorage.setItem(SAVE_KEY, serializeGame(g)); localStorage.setItem(SAVE_KEY + "-t", String(Math.round(played.current))); }
      else localStorage.removeItem(SAVE_KEY);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { if (sound.current) { sound.current.muted = muted; if (muted) sound.current.setLoop("none"); } try { localStorage.setItem("maze-munch-mute", muted ? "1" : "0"); } catch { /* ignore */ } }, [muted]);

  const start = useCallback(() => {
    sound.current?.unlock();
    if (phaseRef.current === "over" || phaseRef.current === "intro") { game.current = newGame(); played.current = 0; sound.current?.start(); try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_KEY + "-t"); } catch { /* ignore */ } }
    setResumed(false);
    setP("running");
  }, []);
  const turn = useCallback((d: Dir) => {
    if (phaseRef.current === "intro" || phaseRef.current === "over") start();
    else if (phaseRef.current === "paused") { sound.current?.unlock(); setResumed(false); setP("running"); }
    setWant(game.current, d);
  }, [start]);
  const togglePause = useCallback(() => { if (phaseRef.current === "running") setP("paused"); else if (phaseRef.current === "paused") { sound.current?.unlock(); setResumed(false); setP("running"); } }, []);
  const newRound = useCallback(() => { setP("intro"); start(); }, [start]);

  // לולאת המשחק: צעד קבוע של 1/120 שנייה
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let raf = 0, last = performance.now(), acc = 0, lastHud = "";
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (menuCovering() && phaseRef.current !== "running") { raf = requestAnimationFrame(loop); return; } // התפריט מכסה — לא מציירים
      const g = game.current;
      if (phaseRef.current === "running") {
        acc += dt;
        played.current += dt;
        while (acc >= 1 / 120) {
          acc -= 1 / 120;
          const ev = step(g, 1 / 120);
          for (const e of ev) play(e);
          if (g.state === "over") { setP("over"); setRecordOpen(true); try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } break; }
        }
        const total = g.pellets.size + g.powers.size;
        sound.current?.setLoop(
          g.state !== "play" || g.stage === "coins" ? "none" : g.chasers.some((ch) => ch.mode === "eyes") ? "eyes" : g.fright > 0 ? "fright" : "siren",
          1 - total / totalDots(mazeOf(g)),
        );
      } else sound.current?.setLoop("none");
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
    const play = (e: Event) => {
      const s = sound.current; if (!s) return;
      ({ pellet: () => s.pellet(), power: () => s.power(), "eat-chaser": () => s.eatChaser(), death: () => { s.setLoop("none"); s.death(); }, level: () => s.level(), bonus: () => s.bonus(), "extra-life": () => s.extra(), coin: () => s.coin(), item: () => s.item(), "shield-break": () => s.shieldBreak(), "all-four": () => s.allFour(), "bonus-end": () => { s.setLoop("none"); s.bonusEnd(); }, perfect: () => { s.setLoop("none"); s.perfect(); } })[e]();
    };
    raf = requestAnimationFrame(loop);
    // יציאה (מסך הבית, אפליקציה אחרת, נעילה, סגירה): השהיה, השתקה מיידית ושמירת המשחק
    const vis = () => {
      if (!document.hidden) return;
      if (phaseRef.current === "running") setP("paused");
      sound.current?.silence();
      save();
    };
    const hide = () => { sound.current?.silence(); save(); };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", hide);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", vis); window.removeEventListener("pagehide", hide); hide(); };
  }, [save]);

  // מקלדת
  useEffect(() => {
    const map: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right" };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return; // הקלדה בשדה (למשל שם לשיא) — לא משפיעה על המשחק
      if (map[e.key]) { e.preventDefault(); turn(map[e.key]); }
      else if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (phaseRef.current === "intro" || phaseRef.current === "over") start(); else togglePause(); }
      else if (e.key === "p" || e.key === "P" || e.key === "Escape") togglePause();
      else if (e.key === "m" || e.key === "M") setMuted((m) => !m);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn, start, togglePause]);

  // החלקה על המסך
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; sound.current?.unlock(); };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!touch.current) return;
    const t = e.touches[0], dx = t.clientX - touch.current.x, dy = t.clientY - touch.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
    touch.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = () => { if (touch.current && (phaseRef.current === "intro" || phaseRef.current === "over")) start(); touch.current = null; };

  return (
    <div className="select-none">
      {/* לוח תוצאות — שורה אחת דקה */}
      <div className="mb-2 flex items-center justify-between gap-1.5 rounded-2xl border border-royal/10 bg-white px-3 py-1.5" dir="rtl">
        <span className="flex items-baseline gap-1"><span className="text-[11.5px] font-bold text-muted">ניקוד</span><span className="tabular text-[17px] font-black text-navy">{hud.score}</span></span>
        <span className="min-w-0"><RecordHud enabled={site.enabled} record={site.record} personal={hud.hi} /></span>
        <span className="flex items-baseline gap-1"><span className="text-[11.5px] font-bold text-muted">שלב</span><span className="tabular text-[17px] font-black text-navy">{hud.level}</span></span>
        <span className="flex items-center gap-0.5" aria-label={`חיים: ${hud.lives}`}>{Array.from({ length: Math.max(0, Math.min(5, hud.lives)) }, (_, i) => <LifeIcon key={i} />)}</span>
        <span className="flex items-center gap-1">
          <button type="button" onClick={() => { sound.current?.unlock(); setMuted((m) => !m); }} aria-label={muted ? "הפעלת צליל" : "השתקה"} className="grid h-8 w-8 place-items-center rounded-xl bg-royal/[0.06] text-royal"><SoundIcon muted={muted} /></button>
          <button type="button" onClick={togglePause} disabled={phase === "intro" || phase === "over"} aria-label={phase === "paused" ? "המשך" : "הפסקה"} className="grid h-8 w-8 place-items-center rounded-xl bg-royal/[0.06] text-[12px] font-black text-royal disabled:opacity-40">{phase === "paused" ? "▶" : "❚❚"}</button>
        </span>
      </div>

      <div className="relative mx-auto overflow-hidden rounded-[22px] shadow-[0_20px_44px_-22px_rgba(11,26,63,.9)] ring-1 ring-royal/20" style={{ maxWidth: `min(460px, calc((100svh - 350px) * ${W / H}))` }}>
        <canvas
          ref={canvas}
          width={W * 2}
          height={H * 2}
          className="block w-full touch-none bg-[#0b1a3f]"
          style={{ aspectRatio: `${W} / ${H}` }}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onClick={() => { if (phase === "intro" || phase === "over") start(); }}
          aria-label="מסך המשחק — החליקו או השתמשו בחיצים"
        />
        {phase === "over" && recordOpen && beatsRecord(site.enabled, site.record, hud.score) && (
          <NewRecordForm game="maze-munch" score={hud.score} seconds={played.current} previous={site.record} onDone={(r) => { if (r) site.setRecord(r); setRecordOpen(false); }} />
        )}
        {phase !== "running" && (resumed ? (
          <div className="absolute inset-0 grid place-items-center bg-[#0b1a3f]/75 text-center text-white backdrop-blur-[2px]">
            <span>
              <span className="block text-[30px] font-black text-gold">המשחק נשמר</span>
              <span className="mt-1 block text-[15px] font-bold text-white/85">ניקוד {hud.score} · שלב {hud.level}</span>
              <button type="button" onClick={togglePause} className="mx-auto mt-4 flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-[17px] font-black text-navy shadow-[0_4px_0_#b98c00]">▶ המשך משחק</button>
              <button type="button" onClick={newRound} className="mx-auto mt-3 block rounded-full px-4 py-1.5 text-[14px] font-bold text-white/85 underline underline-offset-4">משחק חדש</button>
            </span>
          </div>
        ) : (
          <button type="button" onClick={phase === "paused" ? togglePause : start} className="absolute inset-0 grid place-items-center bg-[#0b1a3f]/70 text-center text-white backdrop-blur-[2px]">
            <span>
              <span className="block text-[30px] font-black text-gold">{phase === "over" ? "המשחק נגמר" : phase === "paused" ? "הפסקה" : "Paci"}</span>
              {phase === "over" && <span className="mt-1 block text-[16px] font-bold">ניקוד: {hud.score}</span>}
              {phase === "over" && site.record && <span className="mt-1 block text-[13px] font-bold text-white/80">🏆 שיא האתר: {site.record.score.toLocaleString("he-IL")} · {site.record.name}</span>}
              <span className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-[17px] font-black text-navy shadow-[0_4px_0_#b98c00]">
                ▶ {phase === "paused" ? "המשך" : phase === "over" ? "משחק חדש" : "התחלה"}
              </span>
              {phase === "intro" && <span className="mt-4 block px-6 text-[13px] leading-relaxed text-white/80">אספו את כל הנקודות. אבן זהב הופכת את הכוכבים לפגיעים. בכל מחזור: מרוץ מטבעות ושלב חושך. אספו פריטים — טורבו, קפאון, מגנט ומגן. גררו אצבע בחצי התחתון של המסך — לכל כיוון.</span>}
            </span>
          </button>
        ))}
      </div>

      {/* קוביית שליטה: אצבע אחת שנגררת בתוכה לכל כיוון — כמו משטח מגע במחשב נייד */}
      <div className="mt-2.5 flex justify-center">
        <TouchPad onDir={turn} active={phase === "running"} />
      </div>
    </div>
  );
}

/**
 * קוביית מגע: גוררים אצבע בתוכה — כשהיא זזה כ-14 פיקסלים, הכיוון הדומיננטי (ימינה/שמאלה/למעלה/למטה)
 * נשלח לדמות, ונקודת העיגון מתחדשת כך שאפשר להמשיך ולפנות בלי להרים את האצבע.
 */
function TouchPad({ onDir, active }: { onDir: (d: Dir) => void; active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ id: number; x: number; y: number } | null>(null);
  const [lit, setLit] = useState<Dir>("none");
  const litTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // העיגול שמתחת לאצבע זז ישירות ב-DOM (בלי רינדור של React) — תגובה מיידית
  const knobEl = useRef<HTMLSpanElement>(null);
  const last = useRef<Dir>("none");
  // העיגול בקובייה מראה את תנועת האצבע מנקודת ההתחלה — גם כשהאצבע בכל מקום בחצי התחתון של המסך
  const start = useRef<{ x: number; y: number } | null>(null);
  const place = (x: number, y: number) => {
    const r = ref.current?.getBoundingClientRect(), k = knobEl.current, s = start.current;
    if (!r || !k || !s) return;
    k.style.opacity = "1";
    const kx = Math.min(r.width - 20, Math.max(20, r.width / 2 + (x - s.x) * 0.8)), ky = Math.min(r.height - 20, Math.max(20, r.height / 2 + (y - s.y) * 0.8));
    k.style.transform = `translate(${kx - 20}px, ${ky - 20}px)`;
  };
  const fire = (d: Dir) => {
    onDir(d);
    if (d === last.current) return;
    last.current = d; setLit(d);
    if (litTimer.current) clearTimeout(litTimer.current);
    litTimer.current = setTimeout(() => { setLit("none"); }, 350);
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    if (anchor.current) return; // אצבע אחת בלבד
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    anchor.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    start.current = { x: e.clientX, y: e.clientY };
    last.current = "none";
    place(e.clientX, e.clientY);
  };
  // רגישות: מספיקה תזוזה של 5 פיקסלים (10% פחות רגיש מ-4.5), ונבדקות גם נקודות הביניים שהדפדפן מאחד (coalesced) — כך הכיוון מזוהה כבר בתחילת התנועה
  const SENS = 5;
  const move = (e: React.PointerEvent) => {
    const a = anchor.current;
    if (!a || a.id !== e.pointerId) return;
    const native = e.nativeEvent as PointerEvent;
    const pts = native.getCoalescedEvents?.().length ? native.getCoalescedEvents() : [native];
    for (const pt of pts) {
      const cur = anchor.current!;
      const dx = pt.clientX - cur.x, dy = pt.clientY - cur.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= SENS) {
        fire(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
        anchor.current = { id: cur.id, x: pt.clientX, y: pt.clientY };
      }
    }
    place(e.clientX, e.clientY);
  };
  const up = (e: React.PointerEvent) => { if (anchor.current?.id === e.pointerId) { anchor.current = null; last.current = "none"; if (knobEl.current) knobEl.current.style.opacity = "0"; } };

  const arrow = (d: Dir) => ({ left: "M15 6l-6 6 6 6", right: "M9 6l6 6-6 6", up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6", none: "" })[d];
  const surface = <TouchSurface active={active} onDown={down} onMove={move} onUp={up} label="משטח שליטה — גררו אצבע לכל כיוון בכל מקום בחצי התחתון של המסך" />;
  const pos: Record<string, string> = {
    up: "left-1/2 top-1 -translate-x-1/2", down: "left-1/2 bottom-1 -translate-x-1/2",
    left: "top-1/2 left-1 -translate-y-1/2", right: "top-1/2 right-1 -translate-y-1/2",
  };
  return (
    <>{surface}<div
      ref={ref}
      role="group"
      aria-label="קוביית שליטה — גררו אצבע לכל כיוון"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      dir="ltr"
      className="pad relative h-[128px] w-[128px] touch-none select-none overflow-hidden rounded-[26px]"
    >
      <span className="absolute inset-x-8 top-1/2 h-px bg-royal/15" aria-hidden />
      <span className="absolute inset-y-8 left-1/2 w-px bg-royal/15" aria-hidden />
      {(["up", "down", "left", "right"] as Dir[]).map((d) => (
        <span key={d} aria-hidden className={`absolute grid h-9 w-9 place-items-center rounded-full transition-colors ${lit === d ? "bg-gold text-navy" : "text-royal/60"} ${pos[d]}`}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d={arrow(d)} /></svg>
        </span>
      ))}
      <span ref={knobEl} aria-hidden className="pointer-events-none absolute left-0 top-0 h-10 w-10 rounded-full bg-royal/25 opacity-0 ring-2 ring-royal/40 transition-opacity duration-100" />
    </div></>
  );
}

/** אייקון חיים: הדמות של Paci בקטן — רובוט כחול עם מגן זהב, פה, עיניים ואנטנה (כמו במסך המשחק) */
function LifeIcon() {
  return (
    <svg viewBox="-12 -12 24 24" className="h-[18px] w-[18px]" aria-hidden>
      <defs>
        <radialGradient id="life-body" cx="35%" cy="30%" r="80%"><stop offset="0" stopColor="#8db4ff" /><stop offset=".55" stopColor="#3f6fd0" /><stop offset="1" stopColor="#1d4aa8" /></radialGradient>
      </defs>
      <circle r="10" fill="url(#life-body)" stroke="#ffd23f" strokeWidth="1.8" />
      <ellipse cx="-3.6" cy="-2.2" rx="3" ry="3.6" fill="#fff" /><ellipse cx="3.6" cy="-2.2" rx="3" ry="3.6" fill="#fff" />
      <circle cx="-2.6" cy="-2.2" r="1.6" fill="#1d4aa8" /><circle cx="4.6" cy="-2.2" r="1.6" fill="#1d4aa8" />
      <ellipse cx="0.8" cy="4.4" rx="2.2" ry="1" fill="#13306e" />
    </svg>
  );
}
