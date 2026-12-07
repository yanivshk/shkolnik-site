/**
 * השוואת מחירי סל קניות — הלוגיקה הטהורה (בלי רשת): פענוח קבצי המחירים והמבצעים של הרשתות
 * (חוק המזון — שקיפות מחירים), בחירת מבצעים בטוחים, וחישוב מחיר הסל בכל סניף.
 * נבדק ב-tests/grocery.test.mts.
 */
import { gunzipSync, inflateRawSync } from "node:zlib";

/* ---------------- קבצים ---------------- */

/** פתיחת קובץ שהורד: gzip / zip (קובץ יחיד) / טקסט, ופענוח UTF-8 או UTF-16 */
export function decodeFile(buf: Uint8Array): string {
  let raw = Buffer.from(buf);
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = gunzipSync(raw);
  else if (raw[0] === 0x50 && raw[1] === 0x4b) {
    // zip: כותרת הקובץ המקומי הראשון
    const method = raw.readUInt16LE(8), size = raw.readUInt32LE(18), nameLen = raw.readUInt16LE(26), extra = raw.readUInt16LE(28);
    const start = 30 + nameLen + extra;
    const body = raw.subarray(start, size ? start + size : undefined);
    raw = method === 8 ? inflateRawSync(body) : Buffer.from(body);
  }
  if (raw[0] === 0xff && raw[1] === 0xfe) return raw.subarray(2).toString("utf16le");
  const s = raw.toString("utf8");
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

const tag = (block: string, name: string): string => {
  const m = block.match(new RegExp(`<${name}>([^<]*)</${name}>`, "i"));
  return m ? decodeEntities(m[1].trim()) : "";
};
const decodeEntities = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const blocks = (xml: string, name: string): string[] => xml.match(new RegExp(`<${name}>[\\s\\S]*?</${name}>`, "gi")) ?? [];

/* ---------------- מחירים ---------------- */

/** שם לתצוגה וחיפוש: רווחים אחידים */
export const cleanName = (s: string) => s.replace(/\s+/g, " ").trim();

/** רבים → יחיד, כדי ש"עגבניות" ו"עגבניה" יהיו אותו מוצר (רק שמות מוכרים — לא כלל כללי שעלול לאחד מוצרים שונים) */
const PLURALS: Record<string, string> = {
  עגבניות: "עגבניה", מלפפונים: "מלפפון", בננות: "בננה", תפוחים: "תפוח", תפוזים: "תפוז", לימונים: "לימון", בצלים: "בצל", גזרים: "גזר",
  פלפלים: "פלפל", קישואים: "קישוא", חצילים: "חציל", אגסים: "אגס", אפרסקים: "אפרסק", שזיפים: "שזיף", קלמנטינות: "קלמנטינה", אשכוליות: "אשכולית",
  אבטיחים: "אבטיח", מלונים: "מלון", רימונים: "רימון", אפרסמונים: "אפרסמון", קיווים: "קיווי", תמרים: "תמר", שומים: "שום", צנוניות: "צנונית",
  סלקים: "סלק", כרובים: "כרוב", חסות: "חסה", פטריות: "פטריה", מנגו: "מנגו", אבוקדו: "אבוקדו", ענבים: "ענבים", תותים: "תות", נקטרינות: "נקטרינה",
  עגבנית: "עגבניה", עגבנייה: "עגבניה", "פטרייה": "פטריה",
};
/** מילים שלא משנות את המוצר: אופן מכירה ודרגות גודל ("55", "65") */
const NOISE = new Set(["במשקל", "תפזורת", "שקיל", "ארוז", "ארוזה", "ארוזים", "ארוזות", "לקג", "קג", "בתפזורת", "מובחר", "מובחרים", "סוג", "א", "טרי", "טריים", "טריה"]);

/** מפתח למוצר במשקל (ירקות, פירות): לכל רשת קוד פנימי אחר, ולכן משווים לפי שם מנורמל */
export const weightedKey = (name: string) => {
  const words = cleanName(name).replace(/["'״׳.,()*\-/]/g, " ").split(/\s+/).filter(Boolean)
    .map((w) => PLURALS[w] ?? w)
    .filter((w) => !NOISE.has(w) && !/^\d{1,3}$/.test(w));
  return "w:" + words.join(" ");
};

export type StoreItems = {
  /** קוד מוצר (ברקוד, או w:שם למוצר במשקל) */
  codes: string[];
  names: string[];
  /** מחיר ליחידה (במשקל: לק״ג) */
  prices: number[];
};

/** קובץ PriceFull → מוצרים. מוצרים במשקל נשמרים לפי שם (מחיר לק״ג) */
export function parsePrices(xml: string): StoreItems {
  const out: StoreItems = { codes: [], names: [], prices: [] };
  const seen = new Set<string>();
  for (const b of blocks(xml, "Item")) {
    const code = tag(b, "ItemCode"), name = cleanName(tag(b, "ItemName") || tag(b, "ManufacturerItemDescription"));
    const price = Number(tag(b, "ItemPrice"));
    if (!code || !name || !(price > 0) || price > 5000) continue;
    const weighted = tag(b, "bIsWeighted") === "1";
    if (weighted && price < 1) continue; // מחיר ל-100 ג׳ או שגוי — לא משווים
    const key = weighted ? weightedKey(name) : code.replace(/^0+(?=\d{8,})/, "");
    if (key === "w:" || seen.has(key)) continue;
    seen.add(key);
    out.codes.push(key); out.names.push(name); out.prices.push(Math.round(price * 100) / 100);
  }
  return out;
}

/** מועד הקובץ לפי השם: "...-20261207-004032.gz" או "...-202612070510.xml" (שעון ישראל) → ISO עם אזור הזמן, או null */
export function fileTime(name: string): string | null {
  const m = name.match(/-(20\d{6})-?(\d{4})(?:\d{2})?(?:\.|$)/);
  if (!m) return null;
  const [d, t] = [m[1], m[2]];
  const local = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:00`;
  // היסט שעון ישראל לאותו תאריך (+02:00 חורף / +03:00 קיץ)
  const guess = new Date(`${local}Z`);
  const off = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", timeZoneName: "shortOffset" }).formatToParts(guess).find((p) => p.type === "timeZoneName")?.value ?? "GMT+2";
  const h = Number(off.replace("GMT", "")) || 2;
  const iso = new Date(`${local}+0${h}:00`);
  return Number.isNaN(iso.getTime()) ? null : iso.toISOString();
}

/* ---------------- מבצעים ---------------- */

/** מבצע על מוצר: k יחידות במחיר total (k=1: מחיר ליחידה) */
export type Promo = { k: number; total: number; desc: string; end?: string };

/** "2026-12-07T23:59:00" בשעון ישראל */
export function israelNow(d = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}

/**
 * קובץ PromoFull → מבצעים בטוחים לחישוב בלבד:
 * לכלל הלקוחות (בלי מועדון), בלי קופון, בלי סכום קנייה מינימלי, בלי הגבלת ימים/שעות, בתוקף עכשיו, לא במשקל,
 * ועם מחיר מפורש: מוצר יחיד — מחיר ליחידה או "k ב-X"; כמה מוצרים — רק "k ב-X" (נחשב על אותו מוצר בלבד).
 * מבצע שלא ברור איך לחשב (אחוזים, מתנה, מחיר אחד לקבוצה) — לא נכלל.
 */
export function parsePromos(xml: string, now = israelNow()): Map<string, Promo[]> {
  const out = new Map<string, Promo[]>();
  for (const b of blocks(xml, "Promotion")) {
    const club = tag(b, "ClubID");
    if (club && !/^0(\D|$)/.test(club)) continue;
    if (tag(b, "AdditionalIsCoupon") === "1") continue;
    if (Number(tag(b, "MinPurchaseAmount")) > 0) continue;
    if (tag(b, "PromotionDays") || tag(b, "PromotionStartHour") || tag(b, "PromotionEndHour")) continue;
    const start = tag(b, "PromotionStartDateTime").slice(0, 19), end = tag(b, "PromotionEndDateTime").slice(0, 19);
    if ((start && start > now) || (end && end < now)) continue;
    const items = blocks(b, "PromotionItem");
    const list = items.length ? items : [b];
    const codes = list.map((x) => tag(x, "ItemCode")).filter(Boolean);
    if (!codes.length) continue;
    const first = list[0];
    if (list.some((x) => tag(x, "bIsWeighted") === "1")) continue;
    const k = Number(tag(first, "MinQty") || tag(b, "MinQty") || "1");
    const total = Number(tag(first, "DiscountedPrice") || tag(b, "DiscountedPrice"));
    if (!(total > 0) || !Number.isInteger(k) || k < 1 || k > 12) continue;
    if (codes.length > 1 && k === 1) continue; // מחיר אחד לקבוצת מוצרים שונים — לא חד-משמעי
    const desc = cleanName(tag(b, "PromotionDescription")).slice(0, 60);
    for (const c of codes) {
      const key = c.replace(/^0+(?=\d{8,})/, "");
      const arr = out.get(key) ?? [];
      arr.push({ k, total: Math.round(total * 100) / 100, desc, ...(end ? { end } : {}) });
      out.set(key, arr);
    }
  }
  return out;
}

/** מחיר לכמות q: מחיר רגיל, או המבצע הזול ביותר שחל על הכמות (ורק אם באמת זול יותר) */
export function linePrice(unit: number, q: number, promos: Promo[] = [], now = israelNow()): { total: number; promo: Promo | null } {
  let best = { total: Math.round(unit * q * 100) / 100, promo: null as Promo | null };
  for (const p of promos) {
    if (q < p.k || (p.end && p.end < now)) continue;
    if (p.total >= unit * p.k - 0.005) continue; // לא הנחה
    if (p.total < unit * p.k * 0.25) continue; // הנחה לא סבירה — כנראה פירוש שגוי של הקובץ
    const t = Math.round((Math.floor(q / p.k) * p.total + (q % p.k) * unit) * 100) / 100;
    if (t < best.total) best = { total: t, promo: p };
  }
  return best;
}

/* ---------------- סניפים ---------------- */

export type StoreRef = { chain: string; id: string; name: string };

/** קובץ Stores → רשימת סניפים (מזהה, שם, עיר, סוג) */
export function parseStores(xml: string): { id: string; name: string; city: string; address: string; type: string }[] {
  return blocks(xml, "Store").map((b) => ({ id: tag(b, "StoreID") || tag(b, "StoreId"), name: cleanName(tag(b, "StoreName")), city: tag(b, "City"), address: cleanName(tag(b, "Address")), type: tag(b, "StoreType") })).filter((s) => s.id);
}

/* ---------------- חישוב הסל ---------------- */

export type BasketItem = { code: string; qty: number };
export type StoreData = { ref: StoreRef; items: Map<string, number>; promos: Map<string, Promo[]> };
export type StoreResult = { ref: StoreRef; total: number; missing: string[]; lines: Record<string, { total: number; unit: number; promo: string | null } | null> };

export function priceBasket(store: StoreData, basket: BasketItem[], now = israelNow()): StoreResult {
  let total = 0;
  const missing: string[] = [];
  const lines: StoreResult["lines"] = {};
  for (const it of basket) {
    const unit = store.items.get(it.code);
    if (unit == null) { missing.push(it.code); lines[it.code] = null; continue; }
    const lp = linePrice(unit, it.qty, store.promos.get(it.code), now);
    total += lp.total;
    lines[it.code] = { total: lp.total, unit, promo: lp.promo?.desc ?? null };
  }
  return { ref: store.ref, total: Math.round(total * 100) / 100, missing, lines };
}

/** לכל רשת — הסניף הזול ביותר לסל (קודם הכי פחות מוצרים חסרים), ואז דירוג הרשתות לפי מחיר הסל */
export function rankChains(results: StoreResult[]): StoreResult[] {
  const byChain = new Map<string, StoreResult>();
  for (const r of results) {
    const cur = byChain.get(r.ref.chain);
    if (!cur || r.missing.length < cur.missing.length || (r.missing.length === cur.missing.length && r.total < cur.total)) byChain.set(r.ref.chain, r);
  }
  return [...byChain.values()].filter((r) => r.missing.length < Object.keys(r.lines).length).sort((a, b) => a.total - b.total);
}

/**
 * בדיקה עצמית לכל תוצאה: הסכום שווה לסכום השורות, אף שורה לא יקרה מהמחיר הרגיל (מבצע לא מייקר),
 * ומוצר חסר באמת חסר. תוצאה שנכשלת — לא מוצגת.
 */
export function verifyResult(r: StoreResult, basket: BasketItem[]): string[] {
  const errs: string[] = [];
  let sum = 0;
  for (const it of basket) {
    const l = r.lines[it.code];
    if (l === undefined) { errs.push(`שורה חסרה ${it.code}`); continue; }
    if (l === null) { if (!r.missing.includes(it.code)) errs.push(`חסר לא מסומן ${it.code}`); continue; }
    if (!(l.total > 0) || !(l.unit > 0)) errs.push(`מחיר לא תקין ${it.code}`);
    if (l.total > l.unit * it.qty + 0.005) errs.push(`מבצע מייקר ${it.code}`);
    if (!l.promo && Math.abs(l.total - Math.round(l.unit * it.qty * 100) / 100) > 0.005) errs.push(`מחיר שורה שגוי ${it.code}`);
    sum += l.total;
  }
  if (Math.abs(Math.round(sum * 100) / 100 - r.total) > 0.005) errs.push(`סכום ${r.total} ≠ ${Math.round(sum * 100) / 100}`);
  return errs;
}

/* ---------------- חיפוש מוצר ---------------- */

const norm = (s: string) => s.replace(/["'״׳]/g, "").replace(/\s+/g, " ").trim();

/** ציון התאמה לשאילתה: כל המילים חייבות להופיע; התאמה בתחילת השם עדיפה */
export function matchScore(name: string, q: string): number {
  const n = norm(name), words = norm(q).split(" ").filter(Boolean);
  if (!words.length) return 0;
  let score = 0;
  for (const w of words) {
    const i = n.indexOf(w);
    if (i < 0) return 0;
    score += i === 0 ? 3 : n[i - 1] === " " ? 2 : 1;
  }
  return score - n.length / 200;
}
