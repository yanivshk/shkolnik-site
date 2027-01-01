/**
 * זוהר מהיר לקנבס: כתמי אור רדיאליים מצוירים פעם אחת לקנבס נסתר ונשמרים,
 * ואז מודבקים במצב "lighter" (חיבור אור) — בלי shadowBlur בכל פריים, כדי לשמור על 60 פריימים בטלפון.
 */
const cache = new Map<string, HTMLCanvasElement>();

export function glowSprite(color: string, size = 64): HTMLCanvasElement {
  const key = `${color}|${size}`;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, color);
  g.addColorStop(0.25, color.replace(/[\d.]+\)$/, (m) => `${parseFloat(m) * 0.55})`));
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  cache.set(key, c);
  return c;
}

/** כתם אור במרכז (x,y) ברדיוס r; color בפורמט rgba(...) */
export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1) {
  if (r <= 0 || alpha <= 0) return;
  const prevA = ctx.globalAlpha, prevC = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = prevA * alpha;
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = prevA; ctx.globalCompositeOperation = prevC;
}

/** קו ניאון: שכבה רחבה ועמומה + ליבה בהירה */
export function neonStroke(ctx: CanvasRenderingContext2D, color: string, core: string, width = 2) {
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = color; ctx.lineWidth = width * 3.2; ctx.globalAlpha *= 0.28; ctx.stroke(); ctx.globalAlpha /= 0.28;
  ctx.strokeStyle = core; ctx.lineWidth = width; ctx.stroke();
  ctx.globalCompositeOperation = prev;
}

/** פסאודו-אקראי יציב (לחלקיקים שנגזרים מזמן ומיקום — בלי לשמור מצב) */
export const hash = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** פיצוץ: ניצוצות שמתפזרים + הבזק, לפי גיל (שניות) */
export function burst(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, color: string, big = false, scale = 1) {
  const life = big ? 0.9 : 0.6, k = age / life;
  if (k >= 1) return;
  const n = big ? 26 : 12, dist = (big ? 90 : 34) * scale;
  glow(ctx, x, y, (big ? 70 : 26) * scale * (1 - k * 0.6), color, (1 - k) * 0.9);
  if (k < 0.18) glow(ctx, x, y, (big ? 40 : 14) * scale, "rgba(255,255,255,1)", 1 - k / 0.18);
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const a = hash(i, x + y) * Math.PI * 2, sp = 0.45 + hash(i + 7, x) * 0.55;
    const d = dist * sp * (1 - (1 - k) * (1 - k));
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = i % 3 ? color : "#ffffff"; ctx.lineWidth = (big ? 2.2 : 1.6) * scale;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - Math.cos(a) * 6 * scale * (1 - k), py - Math.sin(a) * 6 * scale * (1 - k)); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = prev;
}
