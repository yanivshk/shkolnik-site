import { chainInfo, CITIES, isStale, loadStores, MAX_AGE_H, storesFor, type City, type Mode } from "@/lib/grocery";
import { priceBasket, rankChains, verifyResult, type BasketItem } from "@/lib/grocery-core";

// בפעם הראשונה בכל 6 שעות מורידים את קבצי כל הסניפים בעיר (עד ~27) — יכול לקחת יותר מדקה
export const maxDuration = 300;

/** POST /api/grocery/compare { city, mode, items: [{ code, qty }] } — מחיר הסל בכל רשת (הסניף הזול שלה בעיר), מהזול ליקר */
export async function POST(req: Request) {
  let body: { city?: string; mode?: string; items?: BasketItem[] };
  try { body = await req.json(); } catch { return Response.json({ error: "bad request" }, { status: 400 }); }
  const city = body.city as City;
  const mode: Mode = body.mode === "online" ? "online" : "store";
  const items = (Array.isArray(body.items) ? body.items : [])
    .filter((i) => i && typeof i.code === "string" && i.code.length <= 80)
    .map((i) => ({ code: i.code, qty: Math.min(99, Math.max(1, Math.round(Number(i.qty) || 1))) }))
    .slice(0, 100);
  if (!CITIES.includes(city) || !items.length) return Response.json({ error: "bad request" }, { status: 400 });
  const refs = storesFor(city, mode);
  const loaded = await loadStores(refs);
  const label = (i: number) => `${chainInfo(refs[i].chain)?.name ?? refs[i].chain} ${refs[i].name}`;
  // עדכניות: סניף שקובץ המחירים שלו ישן מ-48 שעות — לא נכלל
  const fresh = loaded.flatMap((s, i) => (s && !isStale(s) ? [{ s, i }] : []));
  const stale = loaded.flatMap((s, i) => (s && isStale(s) ? [label(i)] : []));
  if (!fresh.length) return Response.json({ error: "unavailable" }, { status: 503 });
  // בדיקה עצמית לכל סניף: תוצאה עם שגיאת חישוב — לא מוצגת
  const invalid: string[] = [];
  const priced = fresh.flatMap(({ s, i }) => {
    const r = priceBasket(s, items);
    const errs = verifyResult(r, items);
    if (errs.length) { console.error("grocery verify failed", label(i), errs.join("; ")); invalid.push(label(i)); return []; }
    return [{ r, fileAt: s.fileAt! }];
  });
  const fileAtOf = new Map(priced.map((p) => [`${p.r.ref.chain}:${p.r.ref.id}`, p.fileAt]));
  const ranked = rankChains(priced.map((p) => p.r));
  const files = ranked.map((r) => fileAtOf.get(`${r.ref.chain}:${r.ref.id}`)!).sort();
  return Response.json({
    city, mode, maxAgeH: MAX_AGE_H,
    oldest: files[0] ?? null, newest: files.at(-1) ?? null,
    failed: refs.flatMap((_, i) => (loaded[i] ? [] : [label(i)])),
    stale, invalid,
    results: ranked.map((r) => ({ chain: r.ref.chain, chainName: chainInfo(r.ref.chain)?.name ?? r.ref.chain, color: chainInfo(r.ref.chain)?.color ?? "#888", branch: r.ref.name, fileAt: fileAtOf.get(`${r.ref.chain}:${r.ref.id}`), total: r.total, missing: r.missing, lines: r.lines })),
  });
}
