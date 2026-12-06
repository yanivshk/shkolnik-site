import { getRadarFrames, getRadarImage, STAMP } from "@/lib/rain";

/** GET /api/rain/radar — רשימת הפריימים · GET /api/rain/radar?img=YYYYMMDDHHMM — תמונת פריים (דרכנו: לקריאת הפיקסלים בדפדפן) */
export async function GET(req: Request) {
  const img = new URL(req.url).searchParams.get("img");
  if (img != null) {
    if (!STAMP.test(img)) return new Response("bad request", { status: 400 });
    const png = await getRadarImage(img);
    if (!png) return new Response(null, { status: 502 });
    // פריים של רגע מסוים לא משתנה
    return new Response(png, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, s-maxage=86400, immutable" } });
  }
  const frames = await getRadarFrames();
  if (!frames) return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json({ frames, at: new Date().toISOString() }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" } });
}
