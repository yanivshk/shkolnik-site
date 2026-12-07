import { chainInfo, CITIES, loadStores, storesFor, type City, type Mode } from "@/lib/grocery";
import { priceBasket, rankChains, type BasketItem } from "@/lib/grocery-core";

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
  const stores = loaded.filter((s) => s !== null);
  if (!stores.length) return Response.json({ error: "unavailable" }, { status: 503 });
  const ranked = rankChains(stores.map((s) => priceBasket(s, items)));
  const at = stores.map((s) => s.at).sort()[0];
  return Response.json({
    city, mode, at,
    failed: refs.filter((_, i) => !loaded[i]).map((r) => `${chainInfo(r.chain)?.name ?? r.chain} ${r.name}`),
    results: ranked.map((r) => ({ chain: r.ref.chain, chainName: chainInfo(r.ref.chain)?.name ?? r.ref.chain, color: chainInfo(r.ref.chain)?.color ?? "#888", branch: r.ref.name, total: r.total, missing: r.missing, lines: r.lines })),
  });
}
