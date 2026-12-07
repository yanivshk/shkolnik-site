import { chainInfo, CITIES, isStale, loadStores, storesFor, type City } from "@/lib/grocery";
import { priceBasket, verifyResult } from "@/lib/grocery-core";

export const maxDuration = 300;

/** חלב תנובה 3% קרטון 1 ל׳ — מחיר בפיקוח (מרבי) */
const MILK = "7290004131074";
/** סל לבדיקה: מוצרים נפוצים שנמכרים כמעט בכל רשת */
const SAMPLE = [{ code: MILK, qty: 2 }, { code: "7290000066295", qty: 6 }, { code: "7290000176420", qty: 1 }, { code: "w:עגבניה", qty: 1 }, { code: "w:מלפפון", qty: 1 }];

/**
 * GET /api/grocery/health?city=נס ציונה — בדיקת בריאות יומית להשוואת המחירים (בלי city: כל הערים):
 * סניפים שלא נטענו / לא עודכנו 48 שעות, סניף עם מעט מוצרים, חלב בפיקוח מעל המחיר הנפוץ (המרבי) או זול באופן חשוד, ותוצאה שנכשלת בבדיקה העצמית.
 */
export async function GET(req: Request) {
  const one = new URL(req.url).searchParams.get("city") as City | null;
  const cities = one && CITIES.includes(one) ? [one] : [...CITIES];
  const report = [];
  for (const city of cities) {
    const refs = storesFor(city, "store");
    const loaded = await loadStores(refs);
    const label = (i: number) => `${chainInfo(refs[i].chain)?.name ?? refs[i].chain} ${refs[i].name}`;
    const problems: string[] = [];
    const failed = refs.flatMap((_, i) => (loaded[i] ? [] : [label(i)]));
    const stale = loaded.flatMap((s, i) => (s && isStale(s) ? [label(i)] : []));
    const fresh = loaded.filter((s) => s && !isStale(s)) as NonNullable<(typeof loaded)[number]>[];
    if (failed.length) problems.push(`לא נטענו: ${failed.join(", ")}`);
    if (stale.length) problems.push(`לא עודכנו 48 שעות: ${stale.join(", ")}`);
    const chains = new Set(fresh.map((s) => s.ref.chain)), expected = new Set(refs.map((r) => r.chain));
    if (chains.size < Math.ceil(expected.size * 0.6)) problems.push(`רק ${chains.size} מתוך ${expected.size} רשתות זמינות`);
    for (const s of fresh) if (s.items.size < 300) problems.push(`מעט מוצרים (${s.items.size}): ${chainInfo(s.ref.chain)?.name} ${s.ref.name}`);
    // מחיר בפיקוח הוא מחיר מרבי: רשת יכולה למכור בפחות, אבל לא ביותר. המחיר הנפוץ = המחיר המרבי בפועל
    const milkAll = fresh.map((s) => s.items.get(MILK)).filter((v): v is number => v != null);
    const counts = new Map<number, number>();
    for (const v of milkAll) counts.set(v, (counts.get(v) ?? 0) + 1);
    const common = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0];
    const milk = [...counts.keys()].sort();
    if (common != null) for (const v of milk) {
      if (v > common + 0.005) problems.push(`חלב בפיקוח יקר מהמחיר הנפוץ (${common}): ${v}`);
      if (v < common * 0.8) problems.push(`חלב בפיקוח זול באופן חשוד (נפוץ ${common}): ${v}`);
    }
    for (const s of fresh) {
      const errs = verifyResult(priceBasket(s, SAMPLE), SAMPLE);
      if (errs.length) problems.push(`בדיקה עצמית נכשלה ב${chainInfo(s.ref.chain)?.name} ${s.ref.name}: ${errs.join("; ")}`);
    }
    const files = fresh.map((s) => s.fileAt!).sort();
    report.push({ city, ok: problems.length === 0, chains: chains.size, stores: fresh.length, of: refs.length, milk, oldestFile: files[0] ?? null, problems });
  }
  return Response.json({ ok: report.every((r) => r.ok), checkedAt: new Date().toISOString(), report }, { headers: { "Cache-Control": "no-store" } });
}
