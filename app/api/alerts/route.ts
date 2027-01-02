/**
 * GET /api/alerts — תמונת מצב של התרעות פיקוד העורף, לדף /alerts (שמתעדכן כל 5 שניות רק כשהוא פתוח).
 * התרעות פעילות + היסטוריה: API הפתוח של "צבע אדום", שמפיץ את התרעות פיקוד העורף (שרתי פיקוד העורף חוסמים גישה מחוץ לישראל).
 * מיקומי יישובים ואזורי התרעה: רשימת היישובים של "צבע אדום". דיווחים על נפילות/יירוטים: מבזקי ynet ומעריב.
 */
import { events, flatten, isRelevant, parseActive, parseRss, statusOf, type News } from "@/lib/alerts";

export const dynamic = "force-dynamic";

type CityRow = { id: number; area: number; countdown: number; lat: number; lng: number };
type CitiesFile = { cities: Record<string, CityRow>; areas: Record<string, { he: string }> };

const get = async (url: string, init: RequestInit & { next?: { revalidate: number } }) => {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Mozilla/5.0 (compatible; shkolnik-site)" } });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r;
};

export async function GET() {
  const now = Math.floor(Date.now() / 1000);
  const [act, hist, cities, ynet, maariv] = await Promise.allSettled([
    get("https://api.tzevaadom.co.il/notifications", { cache: "no-store" }).then((r) => r.json()),
    get("https://api.tzevaadom.co.il/alerts-history", { cache: "no-store" }).then((r) => r.json()),
    get("https://www.tzevaadom.co.il/static/cities.json", { next: { revalidate: 86400 } }).then((r) => r.json() as Promise<CitiesFile>),
    get("https://www.ynet.co.il/Integration/StoryRss1854.xml", { next: { revalidate: 20 } }).then((r) => r.text()),
    get("https://www.maariv.co.il/rss/rssfeedsmivzakichadashot", { next: { revalidate: 20 } }).then((r) => r.text()),
  ]);
  const ok = act.status === "fulfilled" && hist.status === "fulfilled";
  const active = act.status === "fulfilled" ? parseActive(act.value, now) : [];
  const alerts = hist.status === "fulfilled" ? flatten(hist.value, now, 7 * 86400).slice(0, 160) : [];
  const status = statusOf(active, alerts, now);

  // פרטי היישובים שמופיעים בתשובה בלבד: מזהה (לפוליגון), מיקום, אזור, זמן הגעה למרחב מוגן
  const cf = cities.status === "fulfilled" ? cities.value : null;
  const need = new Set<string>([...active.flatMap((a) => a.cities), ...alerts.flatMap((a) => a.cities)]);
  const info: Record<string, [number, number, number, string, number]> = {};
  if (cf) for (const n of need) { const c = cf.cities[n]; if (c) info[n] = [c.id, c.lat, c.lng, cf.areas[String(c.area)]?.he ?? "", c.countdown]; }

  const news: News[] = [
    ...(ynet.status === "fulfilled" ? parseRss(ynet.value, "ynet") : []),
    ...(maariv.status === "fulfilled" ? parseRss(maariv.value, "מעריב") : []),
  ].filter((n) => isRelevant(n.title) && now - n.time < 12 * 3600).sort((a, b) => b.time - a.time).slice(0, 14);

  return Response.json(
    { now, ok, status, active, alerts, events: events(alerts).slice(0, 20), cities: info, news, sources: { alerts: ok, news: ynet.status === "fulfilled" || maariv.status === "fulfilled" } },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=3, stale-while-revalidate=2" } },
  );
}
