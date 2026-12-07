import { CITIES, cityIndex, type City, type Mode } from "@/lib/grocery";
import { matchScore } from "@/lib/grocery-core";

// בפעם הראשונה בכל 6 שעות מורידים את קבצי כל הסניפים בעיר (עד ~27) — יכול לקחת יותר מדקה
export const maxDuration = 300;

/** GET /api/grocery/search?city=נס ציונה&mode=store&q=חלב — מוצרים שנמכרים בסניפי העיר, עם טווח מחירים ומספר הרשתות שמוכרות אותם */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const city = u.searchParams.get("city") as City;
  const mode: Mode = u.searchParams.get("mode") === "online" ? "online" : "store";
  const q = (u.searchParams.get("q") ?? "").trim().slice(0, 40);
  if (!CITIES.includes(city) || q.length < 2) return Response.json({ error: "bad request" }, { status: 400 });
  const { entries, chains } = await cityIndex(city, mode);
  if (!entries.length) return Response.json({ error: "unavailable" }, { status: 503 });
  const results = entries
    .map((e) => ({ e, score: Math.max(...e.names.map((n) => matchScore(n, q))) }))
    .filter((x) => x.score > 0)
    // מוצר שנמכר ביותר רשתות — עדיף להשוואה
    .sort((a, b) => b.score + b.e.chains.size * 1.5 - (a.score + a.e.chains.size * 1.5))
    .slice(0, 30)
    .map(({ e }) => ({ code: e.code, name: e.name, weighted: e.code.startsWith("w:"), chains: e.chains.size, min: Math.min(...e.prices), max: Math.max(...e.prices) }));
  return Response.json({ results, chains }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=21600" } });
}
