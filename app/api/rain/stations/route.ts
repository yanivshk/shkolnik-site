import { getStations } from "@/lib/rain";

// המקור עונה לאט (עד ~20 שניות)
export const maxDuration = 30;

/** GET /api/rain/stations — תחנות המדידה (משרד החקלאות + השירות המטאורולוגי), מתעדכן כל 10 דקות */
export async function GET() {
  const d = await getStations();
  if (!d) return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json(d, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" } });
}
