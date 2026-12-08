import "server-only";
import { unstable_cache } from "next/cache";
import { decodeFile, fileTime, parsePrices, parsePromos, type Promo, type StoreData, type StoreItems, type StoreRef } from "./grocery-core";

/** קובץ שהורד: התוכן + שם הקובץ (ממנו התאריך) */
type Got = { text: string; name: string };

/**
 * מחירי סופרמרקטים מקבצי השקיפות הרשמיים של הרשתות (חוק המזון).
 * שלושה סוגי אתרים: שופרסל, האתר המשותף publishedprices (רמי לוי, יוחננוף, אושר עד ועוד), ו-binaprojects (סופר ברקת, שוק העיר, זול ובגדול).
 * רשתות שחוסמות גישה מחוץ לישראל או גישה אוטומטית (ויקטורי, קרפור, חצי חינם, סופר-פארם) — לא נכללות.
 * כל סניף נשמר במטמון הנתונים של Next ל-6 שעות (הקבצים המלאים מתפרסמים פעם ביום בלילה).
 */

type Source = { kind: "shufersal" } | { kind: "cerberus"; user: string } | { kind: "bina"; host: string };
export type Chain = { key: string; name: string; color: string; source: Source };

export const CHAINS: Chain[] = [
  { key: "shufersal", name: "שופרסל", color: "#d6182a", source: { kind: "shufersal" } },
  { key: "ramilevy", name: "רמי לוי", color: "#e3001b", source: { kind: "cerberus", user: "RamiLevi" } },
  { key: "ramilevy-shchuna", name: "רמי לוי בשכונה", color: "#f0642d", source: { kind: "cerberus", user: "SuperCofixApp" } },
  { key: "yohananof", name: "יוחננוף", color: "#1a7f3c", source: { kind: "cerberus", user: "yohananof" } },
  { key: "osherad", name: "אושר עד", color: "#0d5fa8", source: { kind: "cerberus", user: "osherad" } },
  { key: "tivtaam", name: "טיב טעם", color: "#8a1538", source: { kind: "cerberus", user: "TivTaam" } },
  { key: "keshet", name: "קשת טעמים", color: "#c2185b", source: { kind: "cerberus", user: "Keshet" } },
  { key: "freshmarket", name: "פרש מרקט", color: "#2e9d47", source: { kind: "cerberus", user: "freshmarket" } },
  { key: "stopmarket", name: "סטופ מרקט", color: "#ef6c00", source: { kind: "cerberus", user: "Stop_Market" } },
  { key: "doralon", name: "דור אלון (AM:PM)", color: "#5b6b7f", source: { kind: "cerberus", user: "doralon" } },
  { key: "superbareket", name: "סופר ברקת", color: "#7a3fa0", source: { kind: "bina", host: "superbareket" } },
  { key: "shukhayir", name: "שוק העיר", color: "#b8860b", source: { kind: "bina", host: "shuk-hayir" } },
  { key: "zolvebegadol", name: "זול ובגדול", color: "#00838f", source: { kind: "bina", host: "zolvebegadol" } },
];
const CHAIN = new Map(CHAINS.map((c) => [c.key, c]));

export const CITIES = ["נס ציונה", "חולון", "אשדוד", "ראשון לציון", "כפר סבא"] as const;
export type City = (typeof CITIES)[number];
export type Mode = "store" | "online";

/**
 * הסניפים בכל עיר — נבדקו אחד-אחד מול קבצי הסניפים (Stores) של הרשתות, 07.12.2026.
 * בלי בתי מרקחת (Be, גוד פארם), בלי סיטונאות, ובלי סניף ששויך בטעות לעיר אחרת.
 */
type S = [chain: string, id: string, name: string];
const STORES: Record<City, S[]> = {
  "נס ציונה": [["shufersal", "106", "יוניברס · הפטיש"], ["shufersal", "325", "אקספרס ששת הימים"], ["yohananof", "025", "נס ציונה"], ["superbareket", "005", "החרש"], ["superbareket", "060", "סנונית"], ["doralon", "551", "AM:PM הדר"]],
  "חולון": [["shufersal", "247", "שלי · רבינוביץ"], ["shufersal", "123", "דיל · גולדה"], ["shufersal", "18", "דיל · קרן היסוד"], ["shufersal", "631", "וולפסון"], ["shufersal", "318", "אקספרס · וולפסון"], ["shufersal", "265", "אקספרס · זלמן ארן"], ["shufersal", "82", "אקספרס · שמריהו לוין"], ["ramilevy", "050", "תמנע"], ["ramilevy", "718", "שוויצריה · סוקולוב"], ["ramilevy-shchuna", "401", "שוויצריה הקטנה"], ["tivtaam", "020", "עזריאלי"], ["tivtaam", "079", "סיטי קוגל"], ["freshmarket", "023", "סופר דוש · וולפסון"], ["freshmarket", "039", "סופר דוש · שלתיאל"], ["freshmarket", "323", "סופר יודה · גאולים"], ["shukhayir", "014", "סיירים"], ["superbareket", "062", "חיים לנדאו"], ["yohananof", "073", "המרכבה"]],
  "אשדוד": [["shufersal", "168", "שלי · כינרת"], ["shufersal", "24", "שלי · הנביאים"], ["shufersal", "320", "דיל · האגס"], ["shufersal", "183", "דיל · הרצל"], ["shufersal", "92", "דיל · שבט לוי"], ["shufersal", "672", "אשדוד סיטי"], ["shufersal", "73", "יש חסד"], ["shufersal", "166", "יוניברס · הבושם"], ["ramilevy", "026", "היהלומים"], ["ramilevy", "709", "שבט לוי"], ["ramilevy-shchuna", "317", "שבט לוי"], ["tivtaam", "003", "סטאר סנטר"], ["freshmarket", "026", "מחסני להב"], ["freshmarket", "043", "מחסני מזון · סיטי"], ["freshmarket", "044", "מחסני מזון · טימול"], ["osherad", "009", "בעלי המלאכה"], ["shukhayir", "017", "אשדוד סיטי"], ["yohananof", "005", "סטאר סנטר"], ["zolvebegadol", "019", "הרי הגולן"], ["keshet", "022", "היהלומים"]],
  "ראשון לציון": [["shufersal", "371", "שלי · ברניצקי"], ["shufersal", "80", "שלי · נווה הדרים"], ["shufersal", "184", "דיל · ז׳בוטינסקי"], ["shufersal", "113", "דיל · גולדה מאיר"], ["shufersal", "777", "אקספרס · נרקיסים"], ["shufersal", "360", "אקספרס · מאירוביץ"], ["shufersal", "224", "אקספרס · נווה דקלים"], ["shufersal", "210", "יוניברס · שמוטקין"], ["ramilevy", "043", "סינמה"], ["ramilevy", "729", "קניון הבאר"], ["ramilevy", "730", "רוטשילד"], ["ramilevy-shchuna", "324", "קניון הבאר"], ["ramilevy-shchuna", "339", "רוטשילד"], ["tivtaam", "014", "ראשון מזרח"], ["tivtaam", "096", "פרוטיאה בים"], ["doralon", "597", "AM:PM נרקיסים"], ["freshmarket", "046", "סופר כרמים"], ["freshmarket", "051", "עין דור"], ["freshmarket", "328", "סופר יודה · אשלים"], ["freshmarket", "346", "סופר יודה · נוריות"], ["osherad", "025", "אצל"], ["stopmarket", "010", "ילדי טהרן"], ["superbareket", "007", "משה בקר"], ["superbareket", "008", "גנים"], ["yohananof", "028", "רמת אליהו"], ["keshet", "013", "ברשבסקי"], ["keshet", "024", "לח״י"]],
  "כפר סבא": [["shufersal", "230", "שלי · ויצמן"], ["shufersal", "36", "שלי · רוטשילד"], ["shufersal", "144", "דיל · רפפורט"], ["shufersal", "845", "אקספרס · נחשון"], ["shufersal", "752", "אקספרס · דוכיפת"], ["shufersal", "394", "אקספרס · הגליל 31"], ["shufersal", "375", "אקספרס · הגליל 58"], ["shufersal", "335", "אקספרס · בן גוריון"], ["shufersal", "171", "אקספרס · אוסטשינסקי"], ["shufersal", "140", "אקספרס · תל חי"], ["shufersal", "259", "יוניברס · ויצמן"], ["ramilevy", "033", "גלגלי הפלדה"], ["ramilevy", "719", "רוטשילד"], ["ramilevy-shchuna", "309", "רוטשילד"], ["ramilevy-shchuna", "327", "הרצפלד"], ["tivtaam", "093", "כפר סבא הירוקה"], ["doralon", "582", "טשרניחובסקי"], ["doralon", "958", "התע״ש"], ["osherad", "031", "דרך הים"], ["shukhayir", "011", "כפר סבא מזרח"], ["yohananof", "024", "כפר סבא"], ["keshet", "019", "שרונה"]],
};
/** אונליין: אתרי הרשתות (ארצי), ליקוט מקומי, וסניפי סופר ברקת שמשמשים גם לאונליין */
const ONLINE_ALL: S[] = [["shufersal", "413", "שופרסל ONLINE"], ["ramilevy", "039", "רמי לוי אונליין"]];
const ONLINE: Record<City, S[]> = {
  "נס ציונה": [["superbareket", "005", "החרש (אונליין)"], ["superbareket", "060", "סנונית (אונליין)"]],
  "חולון": [["superbareket", "062", "חיים לנדאו (אונליין)"]],
  "אשדוד": [["tivtaam", "503", "ליקוט אשדוד"]],
  "ראשון לציון": [["tivtaam", "514", "ליקוט ראשון מזרח"], ["superbareket", "007", "משה בקר (אונליין)"], ["superbareket", "008", "גנים (אונליין)"], ["keshet", "013", "ברשבסקי (אונליין)"]],
  "כפר סבא": [["shukhayir", "311", "אונליין כפר סבא"]],
};

export function storesFor(city: City, mode: Mode): StoreRef[] {
  const list = mode === "online" ? [...ONLINE_ALL, ...ONLINE[city]] : STORES[city];
  return list.map(([chain, id, name]) => ({ chain, id, name }));
}
export const chainInfo = (key: string) => CHAIN.get(key);

/* ---------------- הורדה ---------------- */

const UA = "Mozilla/5.0 (compatible; ShkolnikHub/1.0)";
const get = async (url: string, init: RequestInit = {}, ms = 30000) => {
  const r = await fetch(url, { ...init, cache: "no-store", headers: { "User-Agent": UA, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${r.status} ${url.slice(0, 80)}`);
  return r;
};
const bytes = async (r: Response) => new Uint8Array(await r.arrayBuffer());

/** שופרסל: דף הקבצים לפי קטגוריה וסניף → קישור לקובץ העדכני */
async function shufersalFile(cat: 2 | 4, store: string): Promise<Got> {
  const html = await (await get(`https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=${cat}&storeId=${store}`)).text();
  const m = html.match(/href="(https:\/\/pricesprodpublic[^"]+)"/);
  if (!m) throw new Error(`shufersal ${cat}/${store}: no file`);
  const url = m[1].replace(/&amp;/g, "&");
  return { text: decodeFile(await bytes(await get(url, {}, 60000))), name: url.split("?")[0].split("/").pop() ?? "" };
}

/** publishedprices: כניסה עם שם המשתמש הציבורי של הרשת (בלי סיסמה, כפי שהרשת מפרסמת), רשימת קבצים והורדה */
const CB = "https://url.publishedprices.co.il";
type CbSession = { cookie: string; files: string[] };
const cbSessions = new Map<string, Promise<CbSession>>();
function cookieOf(r: Response, prev = ""): string {
  const jar = new Map(prev.split("; ").filter(Boolean).map((c) => [c.split("=")[0], c]));
  for (const c of r.headers.getSetCookie()) { const kv = c.split(";")[0]; jar.set(kv.split("=")[0], kv); }
  return [...jar.values()].join("; ");
}
const csrf = (html: string) => html.match(/name="csrftoken" content="([^"]+)"/)?.[1] ?? "";
function cbSession(user: string): Promise<CbSession> {
  const hit = cbSessions.get(user);
  if (hit) return hit;
  const p = (async () => {
    let r = await get(`${CB}/login`);
    let cookie = cookieOf(r);
    const t1 = csrf(await r.text());
    r = await fetch(`${CB}/login/user`, { method: "POST", redirect: "manual", cache: "no-store", headers: { "User-Agent": UA, Cookie: cookie, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ username: user, password: "", csrftoken: t1 }), signal: AbortSignal.timeout(30000) });
    cookie = cookieOf(r, cookie);
    r = await get(`${CB}/file`, { headers: { Cookie: cookie } });
    cookie = cookieOf(r, cookie);
    const t2 = csrf(await r.text());
    r = await get(`${CB}/file/json/dir`, { method: "POST", headers: { Cookie: cookie, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ sEcho: "1", iDisplayStart: "0", iDisplayLength: "100000", sSearch: "Full", cd: "/", csrftoken: t2 }) }, 60000);
    const d = (await r.json()) as { aaData?: { fname: string }[] };
    return { cookie, files: (d.aaData ?? []).map((x) => x.fname) };
  })();
  cbSessions.set(user, p);
  p.catch(() => cbSessions.delete(user));
  setTimeout(() => cbSessions.delete(user), 10 * 60_000);
  return p;
}
async function cerberusFile(user: string, kind: "PriceFull" | "PromoFull", store: string): Promise<Got> {
  const s = await cbSession(user);
  const sid = store.padStart(3, "0");
  const f = s.files.filter((n) => n.startsWith(kind) && new RegExp(`-${sid}-\\d{8,12}`).test(n)).sort().at(-1);
  if (!f) throw new Error(`${user} ${kind} ${store}: no file`);
  return { text: decodeFile(await bytes(await get(`${CB}/file/d/${f}`, { headers: { Cookie: s.cookie } }, 60000))), name: f };
}

/** binaprojects: רשימת קבצים לפי סניף וסוג (4=PriceFull, 5=PromoFull) → קישור הורדה */
async function binaFile(host: string, type: 4 | 5, store: string): Promise<Got> {
  const B = `https://${host}.binaprojects.com`;
  const list = (await (await get(`${B}/MainIO_Hok.aspx`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `WStore=${Number(store)}&WDate=&WFileType=${type}` })).json()) as { FileNm: string }[];
  const f = list.map((x) => x.FileNm).filter((n) => n.startsWith(type === 4 ? "PriceFull" : "PromoFull")).sort().at(-1);
  if (!f) throw new Error(`${host} ${type} ${store}: no file`);
  const d = (await (await get(`${B}/Download.aspx?FileNm=${f}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "" })).json()) as { SPath: string }[];
  return { text: decodeFile(await bytes(await get(d[0].SPath, {}, 60000))), name: f };
}

async function fetchStore(chain: Chain, store: string): Promise<{ prices: Got; promos: Got | null }> {
  const s = chain.source;
  const pair = s.kind === "shufersal" ? [shufersalFile(2, store), shufersalFile(4, store)] : s.kind === "cerberus" ? [cerberusFile(s.user, "PriceFull", store), cerberusFile(s.user, "PromoFull", store)] : [binaFile(s.host, 4, store), binaFile(s.host, 5, store)];
  const [prices, promos] = await Promise.allSettled(pair);
  if (prices.status === "rejected") throw prices.reason;
  return { prices: prices.value, promos: promos.status === "fulfilled" ? promos.value : null };
}

/* ---------------- מטמון ---------------- */

/** fileAt: מועד קובץ המחירים לפי שמו (שעון ישראל, ISO) — לבדיקת עדכניות */
type Packed = { at: string; fileAt: string | null; items: StoreItems; promos: [string, Promo[]][] };

/** סניף אחד: מחירים + מבצעים, ארוז ונשמר במטמון 6 שעות. מבצע נשמר עם תאריך הסיום שלו ונבדק שוב בכל חישוב */
const packedStore = unstable_cache(
  async (chainKey: string, store: string): Promise<Packed> => {
    const chain = CHAIN.get(chainKey);
    if (!chain) throw new Error("unknown chain");
    const f = await fetchStore(chain, store);
    const items = parsePrices(f.prices.text);
    if (items.codes.length < 50) throw new Error(`${chainKey} ${store}: only ${items.codes.length} items`);
    const known = new Set(items.codes);
    const promos = f.promos ? [...parsePromos(f.promos.text)].filter(([c]) => known.has(c)) : [];
    return { at: new Date().toISOString(), fileAt: fileTime(f.prices.name), items, promos };
  },
  ["grocery-store-v2"],
  { revalidate: 6 * 3600 },
);

/** מטמון בזיכרון בתוך אותו שרת: לא לפרוס שוב את אותו סניף בכל בקשה */
export type LoadedStore = StoreData & { names: Map<string, string>; at: string; fileAt: string | null };
const memo = new Map<string, { t: number; v: Promise<LoadedStore | null> }>();

export function loadStore(ref: StoreRef) {
  const key = `${ref.chain}:${ref.id}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.t < 30 * 60_000) return hit.v;
  const v = packedStore(ref.chain, ref.id).then((p) => {
    const items = new Map<string, number>(), names = new Map<string, string>();
    p.items.codes.forEach((c, i) => { items.set(c, p.items.prices[i]); names.set(c, p.items.names[i]); });
    return { ref, items, names, promos: new Map(p.promos), at: p.at, fileAt: p.fileAt };
  }).catch((e) => { console.error("grocery store failed", key, String(e)); memo.delete(key); return null; });
  memo.set(key, { t: Date.now(), v });
  return v;
}

/** קובץ מחירים ישן מ-48 שעות (או בלי תאריך בשם) — הסניף לא נכלל בהשוואה */
export const MAX_AGE_H = 48;
export function isStale(s: { fileAt: string | null }, now = Date.now()): boolean {
  return !s.fileAt || now - Date.parse(s.fileAt) > MAX_AGE_H * 3600_000;
}

/** טעינת כמה סניפים במקביל (עד 10 בכל פעם — טעינה ראשונה של עיר גדולה צריכה להיגמר תוך דקה) */
export async function loadStores(refs: StoreRef[]) {
  const out: Awaited<ReturnType<typeof loadStore>>[] = new Array(refs.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(10, refs.length) }, async () => { while (i < refs.length) { const k = i++; out[k] = await loadStore(refs[k]); } }));
  return out;
}

/* ---------------- אינדקס חיפוש לעיר ---------------- */

export type IndexEntry = { code: string; name: string; names: string[]; prices: number[]; chains: Set<string> };
const indexes = new Map<string, { t: number; v: Promise<{ entries: IndexEntry[]; chains: number }> }>();

/** כל המוצרים בסניפי העיר: לכל קוד — כל השמות שלו ברשתות השונות (לחיפוש), שם לתצוגה (של שופרסל אם יש, כי הוא הכי מלא), מחירים ורשתות */
export function cityIndex(city: City, mode: Mode) {
  const key = `${city}:${mode}`;
  const hit = indexes.get(key);
  if (hit && Date.now() - hit.t < 30 * 60_000) return hit.v;
  const v = loadStores(storesFor(city, mode)).then((loaded) => {
    const stores = loaded.filter((s) => s !== null && !isStale(s)) as LoadedStore[];
    const map = new Map<string, IndexEntry & { pref?: string }>();
    for (const s of stores) for (const [code, name] of s.names) {
      let e = map.get(code);
      if (!e) { e = { code, name, names: [], prices: [], chains: new Set() }; map.set(code, e); }
      if (!e.names.includes(name)) e.names.push(name);
      e.prices.push(s.items.get(code)!);
      e.chains.add(s.ref.chain);
      if (s.ref.chain === "shufersal" && !e.pref) e.pref = name;
    }
    const entries = [...map.values()].map((e) => ({ ...e, name: e.pref ?? e.names.reduce((a, b) => (b.length > a.length ? b : a)) }));
    if (!entries.length) indexes.delete(key);
    return { entries, chains: new Set(stores.map((s) => s.ref.chain)).size };
  });
  indexes.set(key, { t: Date.now(), v });
  v.catch(() => indexes.delete(key));
  return v;
}
