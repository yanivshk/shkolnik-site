import "server-only";

/**
 * "גשם גשם מטפטף" — מקורות ממשלתיים:
 *  - מכ״ם: השירות המטאורולוגי הישראלי (ims.gov.il) — פריים כל 5 דקות, תמונת PNG בגודל 940×940.
 *  - תחנות: השירות המטאורולוגי החקלאי של משרד החקלאות וביטחון המזון (meteo.moag.gov.il) — 10 דקות, כולל תחנות שמ״ט.
 */

const UA = "Mozilla/5.0 (compatible; ShkolnikHub/1.0; +https://www.shkolnik.co.il)";
const IMS = "https://ims.gov.il";
const OBS = "https://uny9pigfrl.execute-api.eu-north-1.amazonaws.com/Observation";

export type RadarFrame = { stamp: string; time: string; url: string };

/** "2026-12-06 22:15:00" (שעון ישראל) → "202612062215" */
const toStamp = (t: string) => t.replace(/\D/g, "").slice(0, 12);
export const STAMP = /^\d{12}$/;

/** רשימת פריימי המכ״ם (מהישן לחדש) */
export async function getRadarFrames(): Promise<RadarFrame[] | null> {
  try {
    // בלי מטמון נתונים בשרת: הוא החזיר רשימה ישנה ב-20 דק׳. המטמון של הנתיב עצמו (60 שנ׳) מספיק
    const r = await fetch(`${IMS}/he/radar_satellite/1`, { headers: { "User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const d = (await r.json()) as { data?: { types?: { IMSRadar?: { forecast_time: string; file_name: string }[] } } };
    const list = d.data?.types?.IMSRadar ?? [];
    const frames = list
      .filter((f) => /IMSRadar4GIS_\d{12}_0\.png$/.test(f.file_name))
      .map((f) => {
        const stamp = toStamp(f.forecast_time);
        // forecast_time בשעון ישראל
        const iso = new Date(`${f.forecast_time.replace(" ", "T")}${israelOffset(f.forecast_time)}`).toISOString();
        return { stamp, time: iso, url: `/api/rain/radar?img=${stamp}` };
      })
      .filter((f) => STAMP.test(f.stamp))
      .sort((a, b) => a.stamp.localeCompare(b.stamp));
    return frames.length ? frames : null;
  } catch {
    return null;
  }
}

/** היסט שעון ישראל לתאריך-שעה מקומיים ("+02:00" / "+03:00") */
function israelOffset(local: string): string {
  const guess = new Date(`${local.replace(" ", "T")}Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", timeZoneName: "shortOffset" }).formatToParts(guess);
  const off = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+2"; // "GMT+2"
  const h = Number(off.replace("GMT", "")) || 2;
  return `+${String(h).padStart(2, "0")}:00`;
}

/** תמונת פריים (PNG) */
export async function getRadarImage(stamp: string): Promise<ArrayBuffer | null> {
  if (!STAMP.test(stamp)) return null;
  try {
    const r = await fetch(`${IMS}/sites/default/files/ims_data/map_images/IMSRadar4GIS/IMSRadar4GIS_${stamp}_0.png`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10000) });
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("image")) return null;
    return await r.arrayBuffer();
  } catch {
    return null;
  }
}

export type Station = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  height: number | null;
  owner: string; // "משרד החקלאות" / "שמט"
  sum: number | null; // משקעים מצטברים מחצות (מ״מ)
  rain10: number | null; // משקעים ב-10 הדקות האחרונות (מ״מ)
  temp: number | null;
  rh: number | null;
  wind: number | null; // מ'/שנייה
  at: string; // זמן המדידה (ISO)
};

/** המקור כותב שעון ישראל עם "Z" ("2026-12-06T22:30:00.000Z" = 22:30 בישראל) — ממירים לזמן אמיתי */
function israelLocalToIso(v: string): string {
  const local = v.replace(/Z$/, "").replace(/\.\d+$/, "").replace("T", " ");
  return new Date(`${local.replace(" ", "T")}${israelOffset(local)}`).toISOString();
}

type Meta = { Enviro_tag: string; Heb_name: string; latitude: number; longitude: number; height: number };
type Obs = Record<string, { name: string; date: string; stationMetaData?: { owner?: string }; stationMonitorsData?: Record<string, { monitorValue?: number }> }>;

const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 10) / 10 : null);

/** תחנות המדידה עם הנתונים העדכניים (רק תחנות שדיווחו בשלוש השעות האחרונות) */
export async function getStations(): Promise<{ stations: Station[]; latest: string } | null> {
  try {
    const [m, o] = await Promise.all([
      fetch(`${OBS}/observations/stations_meta_data`, { headers: { "User-Agent": UA }, next: { revalidate: 86400 }, signal: AbortSignal.timeout(12000) }),
      fetch(`${OBS}/dynamic_tables/get-data`, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/json" },
        body: JSON.stringify({ type: "תחנות 10 דקתי" }),
        cache: "no-store",
        // המקור איטי (12–17 שניות לתשובה)
        signal: AbortSignal.timeout(25000),
      }),
    ]);
    if (!m.ok || !o.ok) return null;
    const meta = (await m.json()) as Meta[];
    const obs = ((await o.json()) as { success?: boolean; data?: Obs }).data ?? {};
    const byName = new Map(meta.map((x) => [x.Heb_name.trim(), x]));
    const now = Date.now();
    let latest = "";
    const stations: Station[] = [];
    for (const [key, v] of Object.entries(obs)) {
      const mt = byName.get((v.name ?? key).trim());
      if (!mt || !Number.isFinite(mt.latitude) || !Number.isFinite(mt.longitude) || typeof v.date !== "string") continue;
      const at = israelLocalToIso(v.date);
      const age = now - Date.parse(at);
      if (!(age < 3 * 3600_000 && age > -20 * 60_000)) continue; // תחנה שלא דיווחה לאחרונה (או זמן לא הגיוני)
      const s = v.stationMonitorsData ?? {};
      stations.push({
        id: mt.Enviro_tag,
        name: mt.Heb_name.trim(),
        lat: mt.latitude,
        lon: mt.longitude,
        height: Number.isFinite(mt.height) ? mt.height : null,
        owner: v.stationMetaData?.owner === "שמט" ? "השירות המטאורולוגי" : v.stationMetaData?.owner ?? "",
        sum: num(s.sumPrec?.monitorValue, 0, 1000),
        rain10: num(s.monPREC10?.monitorValue, 0, 100),
        temp: num(s.monT?.monitorValue, -20, 55),
        rh: num(s.monRH?.monitorValue, 0, 100),
        wind: num(s.monWS?.monitorValue, 0, 80),
        at,
      });
      if (at > latest) latest = at;
    }
    return stations.length ? { stations, latest } : null;
  } catch {
    return null;
  }
}
