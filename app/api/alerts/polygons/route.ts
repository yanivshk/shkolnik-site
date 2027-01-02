/**
 * GET /api/alerts/polygons?ids=1,2,3 — אזורי ההתרעה (פוליגונים) של יישובים, מתוך רשימת "צבע אדום".
 * מפושטים ל-32 נקודות לכל היותר; נשמרים במטמון יום שלם (הגבולות כמעט לא משתנים).
 */
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 600);
  if (!ids.length) return Response.json({});
  try {
    const r = await fetch("https://www.tzevaadom.co.il/static/polygons.json", { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return Response.json({}, { status: 502 });
    const all = (await r.json()) as Record<string, [number, number][]>;
    const out: Record<number, [number, number][]> = {};
    for (const id of ids) {
      const p = all[String(id)]; if (!Array.isArray(p) || p.length < 3) continue;
      const k = Math.max(1, Math.ceil(p.length / 32));
      out[id] = p.filter((_, i) => i % k === 0).map(([a, b]) => [Math.round(a * 1e4) / 1e4, Math.round(b * 1e4) / 1e4]);
    }
    return Response.json(out, { headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } });
  } catch {
    return Response.json({}, { status: 502 });
  }
}
